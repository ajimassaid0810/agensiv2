import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { DOCUMENT_CATEGORIES } from "@/lib/master-constants";
import { logAudit, requirePermissionApi } from "@/lib/rbac";

const VALID_CATEGORIES = new Set(DOCUMENT_CATEGORIES.map((c) => c.value));

export async function PATCH(request, context) {
  const { error, session } = await requirePermissionApi("master:manage");
  if (error) return error;

  const { id } = await context.params;
  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  const existing = await prisma.documentType.findFirst({
    where: { id, tenantId: session.tenantId }
  });
  if (!existing) {
    return NextResponse.json({ error: "Jenis dokumen tidak ditemukan." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const name = body?.name !== undefined ? String(body.name).trim() : existing.name;
    if (!name) {
      return NextResponse.json({ error: "Nama dokumen tidak boleh kosong." }, { status: 400 });
    }

    const updated = await prisma.documentType.update({
      where: { id: existing.id },
      data: {
        name,
        category: VALID_CATEGORIES.has(body?.category) ? body.category : existing.category,
        hasExpiry: body?.hasExpiry !== undefined ? Boolean(body.hasExpiry) : existing.hasExpiry,
        supportsAuthenticityCheck:
          body?.supportsAuthenticityCheck !== undefined
            ? Boolean(body.supportsAuthenticityCheck)
            : existing.supportsAuthenticityCheck,
        verificationPortalUrl:
          body?.verificationPortalUrl !== undefined
            ? body.verificationPortalUrl
              ? String(body.verificationPortalUrl).trim()
              : null
            : existing.verificationPortalUrl,
        isActive: body?.isActive !== undefined ? Boolean(body.isActive) : existing.isActive
      },
      include: { _count: { select: { matrices: true } } }
    });

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "DOCUMENT_TYPE_UPDATED",
      entityType: "DocumentType",
      entityId: updated.id,
      metadata: { code: updated.code, isActive: updated.isActive }
    });

    return NextResponse.json({ documentType: updated });
  } catch (err) {
    console.error("Update document type error:", err);
    return NextResponse.json({ error: "Gagal memperbarui jenis dokumen." }, { status: 500 });
  }
}

export async function DELETE(_request, context) {
  const { error, session } = await requirePermissionApi("master:manage");
  if (error) return error;

  const { id } = await context.params;
  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  const existing = await prisma.documentType.findFirst({
    where: { id, tenantId: session.tenantId },
    include: { _count: { select: { matrices: true } } }
  });
  if (!existing) {
    return NextResponse.json({ error: "Jenis dokumen tidak ditemukan." }, { status: 404 });
  }

  if (existing._count.matrices > 0) {
    const disabled = await prisma.documentType.update({
      where: { id: existing.id },
      data: { isActive: false },
      include: { _count: { select: { matrices: true } } }
    });
    return NextResponse.json({
      softDisabled: true,
      documentType: disabled,
      message: "Jenis dokumen sudah dipakai di Matrix, status diubah menjadi Nonaktif."
    });
  }

  await prisma.documentType.delete({ where: { id: existing.id } });
  return NextResponse.json({ ok: true });
}

