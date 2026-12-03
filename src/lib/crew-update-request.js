import { prisma } from "./db.js";
import { logAudit } from "./rbac.js";
import { generateReuploadToken, generateSubmissionCode } from "./submission-helpers.js";
import { buildWhatsAppReuploadLink } from "./verifications.js";

/**
 * Create a targeted document-update submission linked to an existing CrewProfile
 * so the crew can upload missing/renewed docs via /reupload/[token] and route back into Verifier Inbox.
 */
export async function createCrewDocumentUpdateRequest({
  tenantId,
  crew,
  documentTypeIds,
  staffRequestNote,
  actorUserId,
  baseUrl
}) {
  const validDocTypes = await prisma.documentType.findMany({
    where: { tenantId, id: { in: documentTypeIds }, isActive: true }
  });

  if (validDocTypes.length === 0) {
    throw new Error("Pilih minimal 1 jenis dokumen yang diminta.");
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    include: { settings: true }
  });

  const token = generateReuploadToken();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const submissionCode = generateSubmissionCode();
  const note =
    staffRequestNote || "Mohon unggah pembaruan/kelengkapan dokumen Anda melalui tautan berikut.";

  const submission = await prisma.documentSubmission.create({
    data: {
      tenantId,
      submissionCode,
      applicantName: crew.fullName,
      phone: crew.phone,
      email: crew.email,
      rankId: crew.currentRankId,
      passportNoHint: crew.passportNo,
      seamanBookNoHint: crew.seamanBookNo,
      status: "NEED_REUPLOAD",
      matchedCrewId: crew.id,
      matchConfidence: 1.0,
      matchReason: `Permintaan update langsung untuk ${crew.fullName} (${crew.crewCode})`,
      reuploadToken: token,
      reuploadTokenExpiresAt: expiresAt,
      staffRequestNote: note,
      items: {
        create: validDocTypes.map((dt) => ({
          documentTypeId: dt.id,
          revisionRound: 1,
          itemStatus: "NEEDS_REUPLOAD",
          verifierNote: "Diminta pembaruan/kelengkapan oleh staff."
        }))
      }
    }
  });

  const cleanBase = String(baseUrl || process.env.APP_BASE_URL || "http://localhost:3000").replace(
    /\/$/,
    ""
  );
  const reuploadUrl = `${cleanBase}/reupload/${token}`;
  const whatsappUrl = buildWhatsAppReuploadLink({
    phone: crew.phone,
    applicantName: crew.fullName,
    tenantName: tenant?.settings?.appName || tenant?.name || "Crewing",
    submissionCode: submission.submissionCode,
    reuploadUrl,
    requestedDocNames: validDocTypes.map((d) => d.name),
    staffNote: note
  });

  await logAudit({
    tenantId,
    actorUserId,
    action: "CREW_DOC_UPDATE_REQUESTED",
    entityType: "CrewProfile",
    entityId: crew.id,
    metadata: {
      submissionCode: submission.submissionCode,
      requestedDocs: validDocTypes.map((d) => d.code)
    }
  });

  return {
    submissionId: submission.id,
    submissionCode: submission.submissionCode,
    reuploadUrl,
    whatsappUrl,
    expiresAt
  };
}

