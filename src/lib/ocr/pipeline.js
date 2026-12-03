import { prisma } from "../db";
import { findMatchingCrewForSubmission } from "../crew-matcher";
import { calculateExpiryStatus } from "../expiry";
import { readStoredFile } from "../storage";
import {
  extractPdfDigitalText,
  preprocessImageForOcr,
  runLocalTesseractOcr,
  runVisionAiOcr,
  scanQrFromRgba
} from "./adapters";
import { evaluateAuthenticity } from "./authenticity";
import { parseMaritimeDocumentText } from "./parser";

function parseSafeIsoDate(isoString) {
  if (!isoString || !/^\d{4}-\d{2}-\d{2}$/.test(isoString)) return null;
  const d = new Date(`${isoString}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

async function extractItemWithCache(item) {
  if (!item.storageKey) return null;

  if (item.fileSha256) {
    const cached = await prisma.ocrCache.findUnique({
      where: { fileSha256: item.fileSha256 }
    });
    if (cached) {
      try {
        return {
          engineUsed: `${cached.engineUsed}_CACHE`,
          ...JSON.parse(cached.extractedJson),
          confidence: cached.confidenceScore
        };
      } catch {
        // Fall through to fresh extraction if cache entry is corrupt
      }
    }
  }

  const buffer = await readStoredFile(item.storageKey);
  const docTypeCode = item.documentType?.code;
  const hasExpiry = item.documentType?.hasExpiry ?? true;

  let engineUsed = "TESSERACT_MRZ";
  let rawText = "";
  let qrPayload = null;
  let structured = null;

  if (item.mimeType === "application/pdf") {
    const pdfRes = await extractPdfDigitalText(buffer);
    if (pdfRes.isDigitalText) {
      engineUsed = "PDF_TEXT";
      rawText = pdfRes.text;
      structured = parseMaritimeDocumentText(rawText, { docTypeCode, hasExpiry });
    } else {
      // Scanned PDF without text layer: try Vision AI if key exists, else flag for visual check
      const vision = await runVisionAiOcr(buffer, "application/pdf", item.documentType?.name);
      if (vision) {
        engineUsed = vision.engine;
        rawText = vision.rawText || "";
        structured = {
          holderName: vision.holderName || null,
          docNumber: vision.docNumber || null,
          issueDate: vision.issueDate || null,
          expiryDate: hasExpiry ? vision.expiryDate || null : null,
          confidence: vision.confidence ?? 0.85,
          mrzValid: null
        };
      } else {
        engineUsed = "PDF_SCANNED_MANUAL";
        structured = {
          holderName: null,
          docNumber: null,
          issueDate: null,
          expiryDate: null,
          confidence: 0.35,
          mrzValid: null
        };
      }
    }
  } else {
    const prep = await preprocessImageForOcr(buffer);
    qrPayload = scanQrFromRgba(prep.qrRgba, prep.qrWidth, prep.qrHeight);

    const vision = await runVisionAiOcr(prep.normalizedBuffer, "image/jpeg", item.documentType?.name);
    if (vision) {
      engineUsed = vision.engine;
      rawText = vision.rawText || "";
      const regexAugment = parseMaritimeDocumentText(rawText, { docTypeCode, hasExpiry });
      structured = {
        holderName: vision.holderName || regexAugment.holderName,
        docNumber: vision.docNumber || regexAugment.docNumber,
        issueDate: vision.issueDate || regexAugment.issueDate,
        expiryDate: hasExpiry ? vision.expiryDate || regexAugment.expiryDate : null,
        mrzValid: regexAugment.mrzValid,
        confidence: Math.max(vision.confidence ?? 0.85, regexAugment.confidence)
      };
    } else {
      const tess = await runLocalTesseractOcr(prep.enhancedForTesseract);
      engineUsed = tess.engine;
      rawText = tess.rawText;
      const parsed = parseMaritimeDocumentText(rawText, { docTypeCode, hasExpiry });
      structured = {
        ...parsed,
        confidence: Math.max(parsed.confidence, Math.min(0.85, tess.confidence || 0))
      };
    }
  }

  const finalPayload = {
    ...structured,
    qrPayload,
    rawTextSnippet: rawText.slice(0, 1500),
    qualityWarning:
      (structured?.confidence ?? 0) < 0.45
        ? "Gambar kurang jelas atau teks minim. Pertimbangkan cek manual / minta upload ulang."
        : null
  };

  if (item.fileSha256) {
    await prisma.ocrCache.upsert({
      where: { fileSha256: item.fileSha256 },
      update: {
        engineUsed,
        extractedJson: JSON.stringify(finalPayload),
        confidenceScore: finalPayload.confidence ?? 0.5
      },
      create: {
        fileSha256: item.fileSha256,
        engineUsed,
        extractedJson: JSON.stringify(finalPayload),
        confidenceScore: finalPayload.confidence ?? 0.5
      }
    });
  }

  return { engineUsed, ...finalPayload };
}

/**
 * Full Step 4 pipeline for a DocumentSubmission:
 * OCR extraction -> Expiry calculation -> Authenticity log -> Auto-Match Crew -> PENDING_REVIEW.
 */
export async function processSubmissionOcr(submissionId) {
  const submission = await prisma.documentSubmission.findUnique({
    where: { id: submissionId },
    include: {
      tenant: { include: { settings: true } },
      items: {
        include: { documentType: true }
      }
    }
  });

  if (!submission) return null;

  const warningDays = submission.tenant?.settings?.expiryWarningDays ?? 90;
  const criticalDays = submission.tenant?.settings?.expiryCriticalDays ?? 30;

  const passportHints = [submission.passportNoHint];
  const seamanBookHints = [submission.seamanBookNoHint];

  for (const item of submission.items) {
    if (!item.storageKey || item.itemStatus === "REPLACED" || item.itemStatus === "APPROVED") {
      continue;
    }

    const extracted = await extractItemWithCache(item);
    if (!extracted) continue;

    if (item.documentType?.code === "PASSPORT" && extracted.docNumber) {
      passportHints.push(extracted.docNumber);
    }
    if (item.documentType?.code === "SEAMAN_BOOK" && extracted.docNumber) {
      seamanBookHints.push(extracted.docNumber);
    }

    const expiryCalc = calculateExpiryStatus(extracted.expiryDate, {
      hasExpiry: item.documentType?.hasExpiry ?? true,
      warningDays,
      criticalDays
    });

    const authEval = evaluateAuthenticity({
      docType: item.documentType,
      extracted,
      applicantName: submission.applicantName,
      qrPayload: extracted.qrPayload,
      expiryStatus: expiryCalc.status
    });

    await prisma.$transaction(async (tx) => {
      await tx.submissionItem.update({
        where: { id: item.id },
        data: {
          itemStatus: "OCR_DONE",
          ocrResultJson: JSON.stringify(extracted),
          authenticityStatus: authEval.status,
          expiryStatus: expiryCalc.status,
          detectedDocNumber: extracted.docNumber || null,
          detectedIssueDate: parseSafeIsoDate(extracted.issueDate),
          detectedExpiryDate: parseSafeIsoDate(extracted.expiryDate),
          detectedHolderName: extracted.holderName || null,
          qrPayload: extracted.qrPayload || null
        }
      });

      await tx.documentVerification.create({
        data: {
          tenantId: submission.tenantId,
          submissionItemId: item.id,
          method: authEval.method,
          status: authEval.status,
          qrPayload: extracted.qrPayload || null,
          notes: authEval.notes
        }
      });
    });
  }

  const match = await findMatchingCrewForSubmission({
    tenantId: submission.tenantId,
    applicantName: submission.applicantName,
    phone: submission.phone,
    email: submission.email,
    passportNoHints: passportHints,
    seamanBookNoHints: seamanBookHints
  });

  return prisma.documentSubmission.update({
    where: { id: submission.id },
    data: {
      status: "PENDING_REVIEW",
      matchedCrewId: match.matchedCrewId,
      matchConfidence: match.matchConfidence,
      matchReason: match.matchReason
    }
  });
}

