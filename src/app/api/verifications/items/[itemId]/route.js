import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { calculateExpiryStatus } from "@/lib/expiry";
import { logAudit, requirePermissionApi } from "@/lib/rbac";

function parseOptionalDate(val) {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function PATCH(request, context) {
  const { error, session } = await requirePermissionApi("verification:edit_ocr");
  if (error) return error;

  const { itemId } = await context.params;
  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  const existing = await prisma.submissionItem.findFirst({
    where: {
      id: itemId,
      submission: { tenantId: session.tenantId }
    },
    include: {
      documentType: true,
      submission: {
        include: { tenant: { include: { settings: true } } }
      }
    }
  });

  if (!existing) {
    return NextResponse.json({ error: "Item dokumen tidak ditemukan." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const documentTypeId = body?.documentTypeId
      ? String(body.documentTypeId)
      : existing.documentTypeId;

    const docType =
      documentTypeId === existing.documentTypeId
        ? existing.documentType
        : await prisma.documentType.findFirst({
            where: { id: documentTypeId, tenantId: session.tenantId }
          });

    if (!docType) {
      return NextResponse.json({ error: "Jenis dokumen tidak valid." }, { status: 400 });
    }

    const detectedDocNumber =
      body?.detectedDocNumber !== undefined
        ? body.detectedDocNumber
          ? String(body.detectedDocNumber).trim().toUpperCase()
          : null
        : existing.detectedDocNumber;

    const detectedHolderName =
      body?.detectedHolderName !== undefined
        ? body.detectedHolderName
          ? String(body.detectedHolderName).trim().toUpperCase()
          : null
        : existing.detectedHolderName;

    const detectedIssueDate =
      body?.detectedIssueDate !== undefined
        ? parseOptionalDate(body.detectedIssueDate)
        : existing.detectedIssueDate;

    const detectedExpiryDate =
      body?.detectedExpiryDate !== undefined
        ? parseOptionalDate(body.detectedExpiryDate)
        : existing.detectedExpiryDate;

    const authenticityStatus = body?.authenticityStatus
      ? String(body.authenticityStatus)
      : existing.authenticityStatus;

    const settings = existing.submission.tenant?.settings;
    const expiryCalc = calculateExpiryStatus(detectedExpiryDate, {
      hasExpiry: docType.hasExpiry,
      warningDays: settings?.expiryWarningDays ?? 90,
      criticalDays: settings?.expiryCriticalDays ?? 30
    });

    const updated = await prisma.$transaction(async (tx) => {
      const item = await tx.submissionItem.update({
        where: { id: existing.id },
        data: {
          documentTypeId: docType.id,
          detectedDocNumber,
          detectedHolderName,
          detectedIssueDate,
          detectedExpiryDate,
          expiryStatus: expiryCalc.status,
          authenticityStatus
        },
        include: {
          documentType: true,
          verifications: { orderBy: { checkedAt: "desc" }, take: 3 }
        }
      });

      if (
        body?.authenticityStatus &&
        body.authenticityStatus !== existing.authenticityStatus
      ) {
        await tx.documentVerification.create({
          data: {
            tenantId: session.tenantId,
            submissionItemId: existing.id,
            method: "MANUAL_PORTAL_CHECK",
            status: body.authenticityStatus,
            notes: body?.verificationNote
              ? String(body.verificationNote).trim()
              : "Dikonfirmasi oleh Verifikator",
            checkedByUserId: session.user.id
          }
        });
      }

      return item;
    });

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "SUBMISSION_ITEM_OCR_UPDATED",
      entityType: "SubmissionItem",
      entityId: updated.id,
      metadata: {
        docTypeCode: docType.code,
        detectedDocNumber,
        authenticityStatus
      }
    });

    return NextResponse.json({ item: updated });
  } catch (err) {
    console.error("Update submission item error:", err);
    return NextResponse.json({ error: "Gagal menyimpan koreksi OCR." }, { status: 500 });
  }
}

