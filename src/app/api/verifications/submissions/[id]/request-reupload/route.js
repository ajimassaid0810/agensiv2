import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { buildSubmissionWhere } from "@/lib/partner-scope";
import { logAudit, requirePermissionApi } from "@/lib/rbac";
import { generateReuploadToken } from "@/lib/submission-helpers";
import { buildWhatsAppReuploadLink } from "@/lib/verifications";

export async function POST(request, context) {
  const { error, session } = await requirePermissionApi("verification:request_reupload");
  if (error) return error;

  const { id } = await context.params;
  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const rejectedItems = Array.isArray(body?.rejectedItems) ? body.rejectedItems : [];
    const missingDocTypeIds = Array.isArray(body?.missingDocumentTypeIds)
      ? body.missingDocumentTypeIds.map(String)
      : [];
    const approvedItemIds = Array.isArray(body?.approvedItemIds)
      ? body.approvedItemIds.map(String)
      : [];
    const staffRequestNote = body?.staffRequestNote
      ? String(body.staffRequestNote).trim()
      : "";

    if (rejectedItems.length === 0 && missingDocTypeIds.length === 0) {
      return NextResponse.json(
        { error: "Tandai minimal 1 dokumen untuk diupload ulang atau pilih dokumen yang kurang." },
        { status: 400 }
      );
    }

    const token = generateReuploadToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    const result = await prisma.$transaction(async (tx) => {
      const submission = await tx.documentSubmission.findFirst({
        where: {
          AND: [{ id }, { tenantId: session.tenantId }, buildSubmissionWhere(session)]
        },
        include: {
          tenant: { include: { settings: true } },
          items: { include: { documentType: true } }
        }
      });

      if (!submission) {
        return { errorStatus: 404, errorMsg: "Submission tidak ditemukan." };
      }

      if (["LINKED_TO_CANDIDATE", "CONVERTED_TO_NEW_CREW", "ASSIGNED_TO_EXISTING_CREW"].includes(submission.status)) {
        return {
          errorStatus: 409,
          errorMsg: "Submission ini sudah selesai diproses ke profil Crew."
        };
      }

      const itemById = new Map(submission.items.map((it) => [it.id, it]));
      const requestedDocNames = [];

      // 1. Mark explicitly approved items so crew doesn't need to reupload them
      const rejectedIdSet = new Set(rejectedItems.map((r) => String(r.itemId)));
      const cleanApprovedIds = approvedItemIds.filter(
        (itemId) => !rejectedIdSet.has(itemId) && itemById.get(itemId)?.storageKey
      );
      if (cleanApprovedIds.length > 0) {
        await tx.submissionItem.updateMany({
          where: { id: { in: cleanApprovedIds }, submissionId: submission.id },
          data: { itemStatus: "APPROVED" }
        });
      }

      // 2. Mark rejected/blurry items as NEEDS_REUPLOAD with staff note
      for (const rej of rejectedItems) {
        const item = itemById.get(String(rej.itemId));
        if (!item) continue;
        await tx.submissionItem.update({
          where: { id: item.id },
          data: {
            itemStatus: "NEEDS_REUPLOAD",
            verifierNote: rej.verifierNote ? String(rej.verifierNote).trim() : "Mohon upload ulang dengan gambar yang jelas."
          }
        });
        requestedDocNames.push(
          `${item.documentType.name}${rej.verifierNote ? ` (${rej.verifierNote})` : ""}`
        );
      }

      // 3. Create placeholder SubmissionItems for missing documents requested by staff
      if (missingDocTypeIds.length > 0) {
        const validMissingDocs = await tx.documentType.findMany({
          where: { tenantId: session.tenantId, id: { in: missingDocTypeIds }, isActive: true }
        });

        for (const dt of validMissingDocs) {
          const alreadyPlaceholder = submission.items.find(
            (it) =>
              it.documentTypeId === dt.id &&
              it.itemStatus === "NEEDS_REUPLOAD" &&
              !it.storageKey
          );
          if (!alreadyPlaceholder) {
            await tx.submissionItem.create({
              data: {
                submissionId: submission.id,
                documentTypeId: dt.id,
                revisionRound: submission.currentRevisionRound,
                itemStatus: "NEEDS_REUPLOAD",
                verifierNote: "Dokumen belum diunggah. Mohon lengkapi."
              }
            });
          }
          requestedDocNames.push(`${dt.name} (Belum ada)`);
        }
      }

      const updatedSub = await tx.documentSubmission.update({
        where: { id: submission.id },
        data: {
          status: "NEED_REUPLOAD",
          reuploadToken: token,
          reuploadTokenExpiresAt: expiresAt,
          staffRequestNote: staffRequestNote || "Mohon melengkapi/mengupload ulang dokumen yang diminta."
        }
      });

      return {
        submission: updatedSub,
        tenantName: submission.tenant?.settings?.appName || submission.tenant?.name || "Crewing",
        requestedDocNames
      };
    });

    if (result.errorStatus) {
      return NextResponse.json({ error: result.errorMsg }, { status: result.errorStatus });
    }

    const baseUrl = process.env.APP_BASE_URL || new URL(request.url).origin;
    const reuploadUrl = `${baseUrl.replace(/\/$/, "")}/reupload/${token}`;
    const whatsappUrl = buildWhatsAppReuploadLink({
      phone: result.submission.phone,
      applicantName: result.submission.applicantName,
      tenantName: result.tenantName,
      submissionCode: result.submission.submissionCode,
      reuploadUrl,
      requestedDocNames: result.requestedDocNames,
      staffNote: staffRequestNote
    });

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "REUPLOAD_REQUESTED",
      entityType: "DocumentSubmission",
      entityId: id,
      metadata: {
        requestedDocNames: result.requestedDocNames,
        expiresAt
      }
    });

    return NextResponse.json({
      ok: true,
      reuploadUrl,
      whatsappUrl,
      expiresAt
    });
  } catch (err) {
    console.error("Request reupload error:", err);
    return NextResponse.json(
      { error: "Gagal membuat permintaan upload ulang." },
      { status: 500 }
    );
  }
}

