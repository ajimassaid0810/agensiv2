import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { buildAssignmentWhere } from "@/lib/partner-scope";
import { logAudit, requirePermissionApi } from "@/lib/rbac";
import {
  createSignedPreviewToken,
  detectAndValidateFileType,
  saveUploadedFile
} from "@/lib/storage";

export async function POST(request, context) {
  const { error, session } = await requirePermissionApi("contract:upload_signed");
  if (error) return error;

  const { contractId } = await context.params;
  const assignmentWhere = buildAssignmentWhere(session);
  const existing = await prisma.generatedContract.findFirst({
    where: {
      AND: [
        { id: contractId },
        { tenantId: session.tenantId },
        ...(Object.keys(assignmentWhere).length > 0 ? [{ assignment: assignmentWhere }] : [])
      ]
    }
  });
  if (!existing) {
    return NextResponse.json({ error: "Kontrak tidak ditemukan." }, { status: 404 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!file || typeof file.arrayBuffer !== "function") {
      return NextResponse.json({ error: "File scan kontrak wajib diunggah." }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const check = detectAndValidateFileType(buffer);
    if (!check.valid) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }

    const signedKey = await saveUploadedFile({
      buffer,
      tenantId: session.tenantId,
      submissionId: `contracts-signed-${existing.assignmentId}`,
      ext: check.ext
    });

    const updated = await prisma.generatedContract.update({
      where: { id: existing.id },
      data: {
        signedPdfStorageKey: signedKey,
        status: existing.status === "SUPERSEDED" ? "SUPERSEDED" : "SIGNED_UPLOADED"
      }
    });

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "SIGNED_CONTRACT_UPLOADED",
      entityType: "GeneratedContract",
      entityId: updated.id,
      metadata: { contractNumber: updated.contractNumber }
    });

    return NextResponse.json({
      ok: true,
      signedPdfUrl: `/api/files/preview?token=${encodeURIComponent(
        createSignedPreviewToken(signedKey)
      )}`,
      status: updated.status
    });
  } catch (err) {
    console.error("Upload signed contract error:", err);
    return NextResponse.json(
      { error: "Gagal mengunggah kontrak bertanda tangan." },
      { status: 500 }
    );
  }
}

