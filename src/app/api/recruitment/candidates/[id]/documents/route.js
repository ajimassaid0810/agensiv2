import { NextResponse } from "next/server";
import { calculateExpiryStatus } from "@/lib/expiry";
import { logAudit } from "@/lib/rbac";
import { StageError, evaluateCandidateDocuments } from "@/lib/recruitment";
import { generateReuploadToken, generateSubmissionCode } from "@/lib/submission-helpers";
import { errorResponse, findScopedCandidate, prisma, requireRecruitment } from "../../../_shared";

function isIndonesian(nationality) {
  return /^(indonesia|indonesian|wni|id)$/i.test(String(nationality || "").trim());
}

/** Professional request message; English by default, Indonesian for Indonesian nationals. */
function buildMessage({ name, docs, link, indonesian }) {
  const list = docs.map((d, i) => `${i + 1}. ${d}`).join("\n");
  if (indonesian) {
    return [
      `Yth. ${name},`,
      "",
      "Selamat, Anda telah berhasil melewati proses seleksi rekrutmen.",
      "",
      "Untuk melanjutkan proses onboarding, mohon lengkapi dokumen berikut:",
      "",
      list,
      "",
      "Silakan unggah dokumen melalui tautan berikut:",
      link,
      "",
      "Mohon kirimkan dokumen tersebut sesegera mungkin.",
      "",
      "Terima kasih.",
      "",
      "BringAs Recruitment Team"
    ].join("\n");
  }
  return [
    `Dear ${name},`,
    "",
    "Congratulations on successfully passing the recruitment selection process.",
    "",
    "To proceed with your onboarding, please submit the following outstanding documents:",
    "",
    list,
    "",
    "Please upload them using this secure link:",
    link,
    "",
    "Kindly send the required documents as soon as possible.",
    "",
    "Thank you.",
    "",
    "BringAs Recruitment Team"
  ].join("\n");
}

export async function POST(request, context) {
  const { error, session } = await requireRecruitment("recruitment:verify_documents");
  if (error) return error;
  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  const action = String(body.action || "").toUpperCase();
  const remarks = body.remarks ? String(body.remarks).trim().slice(0, 1000) : null;

  try {
    const candidate = await findScopedCandidate(prisma, session, id);
    if (!candidate) throw new StageError("Candidate not found.", 404);
    if (["TRANSFERRED", "REJECTED"].includes(candidate.stage)) throw new StageError("This application is closed.");

    if (action === "VERIFY" || action === "REJECT") {
      const item = await prisma.submissionItem.findFirst({
        where: { id: String(body.itemId || ""), submission: { candidateId: id, tenantId: session.tenantId } },
        include: { documentType: true }
      });
      if (!item || !item.storageKey) throw new StageError("Document not found.", 404);
      if (item.itemStatus === "REPLACED") throw new StageError("This document was replaced by a newer upload.");

      const patch = {};
      if (body.docNumber !== undefined) patch.detectedDocNumber = body.docNumber ? String(body.docNumber).trim().toUpperCase() : null;
      if (body.expiryDate !== undefined) {
        const d = body.expiryDate ? new Date(body.expiryDate) : null;
        patch.detectedExpiryDate = d && !Number.isNaN(d.getTime()) ? d : null;
      }
      if (action === "VERIFY") {
        const settings = await prisma.tenantSetting.findUnique({ where: { tenantId: session.tenantId } });
        const expiry = calculateExpiryStatus(patch.detectedExpiryDate !== undefined ? patch.detectedExpiryDate : item.detectedExpiryDate, {
          hasExpiry: item.documentType.hasExpiry,
          warningDays: settings?.expiryWarningDays ?? 90,
          criticalDays: settings?.expiryCriticalDays ?? 30
        });
        if (expiry.status === "EXPIRED") throw new StageError(`${item.documentType.name} is expired and cannot be verified. Request a re-upload.`);
        Object.assign(patch, { itemStatus: "APPROVED", authenticityStatus: "VALID", expiryStatus: expiry.status, verifierNote: remarks });
      } else {
        if (!remarks) throw new StageError("Remarks are required when rejecting a document.", 400);
        Object.assign(patch, { itemStatus: "REJECTED", verifierNote: remarks });
      }

      await prisma.$transaction([
        prisma.submissionItem.update({ where: { id: item.id }, data: patch }),
        prisma.documentVerification.create({
          data: {
            tenantId: session.tenantId,
            submissionItemId: item.id,
            method: "RECRUITMENT_VERIFICATION",
            status: action === "VERIFY" ? "VALID" : "REJECTED",
            notes: remarks,
            checkedByUserId: session.user.id
          }
        }),
        prisma.candidateRecord.create({
          data: {
            tenantId: session.tenantId,
            candidateId: id,
            recordType: "DOCUMENT_VERIFICATION",
            result: action === "VERIFY" ? "VERIFIED" : "REJECTED",
            notes: `${item.documentType.name}${remarks ? `: ${remarks}` : ""}`,
            fromStage: candidate.stage,
            toStage: candidate.stage,
            actorUserId: session.user.id
          }
        })
      ]);
      await logAudit({
        tenantId: session.tenantId,
        actorUserId: session.user.id,
        action: `CANDIDATE_DOCUMENT_${action === "VERIFY" ? "VERIFIED" : "REJECTED"}`,
        entityType: "SubmissionItem",
        entityId: item.id,
        metadata: { candidateCode: candidate.candidateCode, documentType: item.documentType.code }
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "REQUEST_MISSING") {
      // The message congratulates the candidate on passing selection, so it is only sent after the Ship Owner passed them.
      if (!["DOCUMENT_VERIFICATION", "READY_FOR_TRANSFER"].includes(candidate.stage)) {
        throw new StageError("Missing documents can be requested once the Ship Owner interview has passed.");
      }
      const docEval = await evaluateCandidateDocuments(prisma, candidate);
      // Specific documents (per-row "Request Re-upload"), or every missing required document.
      // Documents still waiting for our own verification are only requested when chosen explicitly.
      const only = Array.isArray(body.documentTypeIds) ? body.documentTypeIds.map(String) : null;
      const pool = only ? [...docEval.checklist, ...docEval.additional].filter((c) => only.includes(c.documentTypeId) && c.status !== "VERIFIED") : docEval.outstanding;
      const toRequest = only ? pool : pool.filter((c) => !["SUBMITTED", "UNDER_VERIFICATION"].includes(c.status));
      if (toRequest.length === 0) {
        throw new StageError(
          docEval.requiredCount === 0
            ? "No document checklist is configured for this position / Ship Owner yet."
            : "No missing documents to request. Outstanding documents are waiting for verification."
        );
      }
      const phone = (candidate.whatsapp || candidate.phone || "").replace(/[^0-9]/g, "");
      if (!phone) throw new StageError("The candidate has no WhatsApp number.", 400);

      const token = generateReuploadToken();
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      const docNames = toRequest.map((c) => c.documentType + (c.status === "EXPIRED" ? " (expired, please renew)" : ""));

      await prisma.$transaction(async (tx) => {
        let host = await tx.documentSubmission.findFirst({ where: { candidateId: id, tenantId: session.tenantId }, orderBy: { createdAt: "desc" } });
        if (!host) {
          host = await tx.documentSubmission.create({
            data: {
              tenantId: session.tenantId,
              submissionCode: generateSubmissionCode(),
              targetPrincipalId: candidate.proposedPrincipalId,
              applicantName: candidate.fullName,
              phone: candidate.whatsapp || candidate.phone,
              email: candidate.email,
              rankId: candidate.rankId,
              passportNoHint: candidate.passportNo,
              seamanBookNoHint: candidate.seamanBookNo,
              status: "NEED_REUPLOAD",
              candidateId: id
            }
          });
        }
        for (const c of toRequest) {
          if (c.item && c.item.submissionId === host.id && c.item.storageKey) {
            await tx.submissionItem.update({
              where: { id: c.item.id },
              data: { itemStatus: "NEEDS_REUPLOAD", verifierNote: remarks || "Please upload a valid, clear copy." }
            });
          } else if (!(c.item && c.item.submissionId === host.id && !c.item.storageKey)) {
            await tx.submissionItem.create({
              data: {
                submissionId: host.id,
                documentTypeId: c.documentTypeId,
                revisionRound: host.currentRevisionRound,
                itemStatus: "NEEDS_REUPLOAD",
                verifierNote: c.item ? remarks || "Please upload a valid, clear copy." : "Document not yet submitted."
              }
            });
          }
        }
        await tx.documentSubmission.update({
          where: { id: host.id },
          data: { status: "NEED_REUPLOAD", reuploadToken: token, reuploadTokenExpiresAt: expiresAt, staffRequestNote: remarks || "Please submit the outstanding onboarding documents." }
        });
        await tx.candidateRecord.create({
          data: {
            tenantId: session.tenantId,
            candidateId: id,
            recordType: "DOCUMENT_REQUEST",
            result: "INFO",
            notes: `Missing documents requested via WhatsApp: ${docNames.join(", ")}`,
            fromStage: candidate.stage,
            toStage: candidate.stage,
            actorUserId: session.user.id
          }
        });
      });

      const base = (process.env.APP_BASE_URL || new URL(request.url).origin).replace(/\/$/, "");
      const reuploadUrl = `${base}/reupload/${token}`;
      const message = buildMessage({ name: candidate.fullName, docs: docNames, link: reuploadUrl, indonesian: isIndonesian(candidate.nationality) });
      await logAudit({
        tenantId: session.tenantId,
        actorUserId: session.user.id,
        action: "CANDIDATE_DOCUMENTS_REQUESTED",
        entityType: "Candidate",
        entityId: id,
        metadata: { documents: docNames }
      });
      // The officer reviews and sends the message in WhatsApp; nothing is sent automatically.
      return NextResponse.json({
        ok: true,
        phone,
        message,
        reuploadUrl,
        documents: docNames,
        whatsappUrl: `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
      });
    }

    throw new StageError("Unknown document action.", 400);
  } catch (err) {
    return errorResponse(err, "Document action failed.");
  }
}
