import { calculateExpiryStatus } from "./expiry.js";

export async function generateNextCrewCode(tx, tenantId, customPrefix = null) {
  let prefix = customPrefix;
  if (!prefix) {
    const settings = await tx.tenantSetting.findUnique({
      where: { tenantId },
      select: { crewCodePrefix: true }
    });
    prefix = settings?.crewCodePrefix || "CRW";
  }
  const safePrefix =
    String(prefix)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 8) || "CRW";

  const count = await tx.crewProfile.count({ where: { tenantId } });
  let seq = count + 1;
  while (true) {
    const candidate = `${safePrefix}-${String(seq).padStart(4, "0")}`;
    const exists = await tx.crewProfile.findUnique({
      where: { tenantId_crewCode: { tenantId, crewCode: candidate } },
      select: { id: true }
    });
    if (!exists) return candidate;
    seq += 1;
  }
}

/**
 * Promote approved SubmissionItems into official CrewDocuments,
 * optionally archiving older active versions of the same documentTypeId.
 */
export async function promoteApprovedItemsToCrewDocs(
  tx,
  { tenantId, crewId, items, verifiedByUserId, tenantSettings, replaceExistingSameType = true }
) {
  const warningDays = tenantSettings?.expiryWarningDays ?? 90;
  const criticalDays = tenantSettings?.expiryCriticalDays ?? 30;

  let detectedPassportNo = null;
  let detectedSeamanBookNo = null;
  const createdDocs = [];

  for (const item of items) {
    if (!item.storageKey) continue;

    if (replaceExistingSameType) {
      await tx.crewDocument.updateMany({
        where: {
          tenantId,
          crewId,
          documentTypeId: item.documentTypeId,
          isCurrent: true
        },
        data: { isCurrent: false }
      });
    }

    const expiryCalc = calculateExpiryStatus(item.detectedExpiryDate, {
      hasExpiry: item.documentType?.hasExpiry ?? true,
      warningDays,
      criticalDays
    });

    const crewDoc = await tx.crewDocument.create({
      data: {
        tenantId,
        crewId,
        documentTypeId: item.documentTypeId,
        sourceSubmissionItemId: item.id,
        docNumber: item.detectedDocNumber || null,
        issueDate: item.detectedIssueDate || null,
        expiryDate: item.detectedExpiryDate || null,
        expiryStatus: expiryCalc.status,
        authenticityStatus: item.authenticityStatus || "VALID",
        storageKey: item.storageKey,
        isCurrent: true,
        verifiedByUserId,
        verifiedAt: new Date()
      }
    });

    await tx.submissionItem.update({
      where: { id: item.id },
      data: { itemStatus: "APPROVED" }
    });

    await tx.documentVerification.updateMany({
      where: { submissionItemId: item.id },
      data: { crewDocumentId: crewDoc.id }
    });

    if (item.documentType?.code === "PASSPORT" && item.detectedDocNumber) {
      detectedPassportNo = item.detectedDocNumber;
    }
    if (item.documentType?.code === "SEAMAN_BOOK" && item.detectedDocNumber) {
      detectedSeamanBookNo = item.detectedDocNumber;
    }

    createdDocs.push(crewDoc);
  }

  return { createdDocs, detectedPassportNo, detectedSeamanBookNo };
}

export function buildWhatsAppReuploadLink({
  phone,
  applicantName,
  tenantName,
  submissionCode,
  reuploadUrl,
  requestedDocNames = [],
  staffNote
}) {
  const cleanPhone = String(phone || "").replace(/[^0-9]/g, "");
  const docListText =
    requestedDocNames.length > 0
      ? requestedDocNames.map((n, idx) => `${idx + 1}. ${n}`).join("\n")
      : "- Dokumen sesuai catatan staff";

  const lines = [
    `Halo *${applicantName}*,`,
    `Kami dari tim Crewing *${tenantName}* (Ref: ${submissionCode}).`,
    "",
    "Mohon melengkapi / mengupload ulang dokumen berikut:",
    docListText
  ];

  if (staffNote) {
    lines.push("", `Catatan: ${staffNote}`);
  }

  lines.push("", "Silakan unggah langsung melalui tautan khusus berikut:", reuploadUrl);

  const text = encodeURIComponent(lines.join("\n"));
  return cleanPhone ? `https://wa.me/${cleanPhone}?text=${text}` : `https://wa.me/?text=${text}`;
}
