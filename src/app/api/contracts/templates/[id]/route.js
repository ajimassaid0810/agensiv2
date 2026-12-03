import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requirePermissionApi } from "@/lib/rbac";

export async function PATCH(request, context) {
  const { error, session } = await requirePermissionApi("contract_template:manage");
  if (error) return error;

  const { id } = await context.params;
  const existing = await prisma.contractTemplate.findFirst({
    where: { id, tenantId: session.tenantId }
  });
  if (!existing) {
    return NextResponse.json({ error: "Template tidak ditemukan." }, { status: 404 });
  }

  const body = await request.json();
  const name = body?.name !== undefined ? String(body.name).trim() : existing.name;
  if (!name) {
    return NextResponse.json({ error: "Nama template tidak boleh kosong." }, { status: 400 });
  }

  const isDefault = body?.isDefault !== undefined ? Boolean(body.isDefault) : existing.isDefault;

  const updated = await prisma.$transaction(async (tx) => {
    if (isDefault) {
      await tx.contractTemplate.updateMany({
        where: { tenantId: session.tenantId, id: { not: existing.id }, isDefault: true },
        data: { isDefault: false }
      });
    }

    return tx.contractTemplate.update({
      where: { id: existing.id },
      data: {
        name,
        principalId:
          body?.principalId !== undefined
            ? body.principalId
              ? String(body.principalId)
              : null
            : existing.principalId,
        htmlContent:
          body?.htmlContent !== undefined ? String(body.htmlContent) : existing.htmlContent,
        paperSize:
          body?.paperSize === "LETTER" || body?.paperSize === "A4"
            ? body.paperSize
            : existing.paperSize,
        isDefault,
        isActive: body?.isActive !== undefined ? Boolean(body.isActive) : existing.isActive
      },
      include: {
        principal: { select: { id: true, name: true } },
        _count: { select: { contracts: true } }
      }
    });
  });

  return NextResponse.json({ template: updated });
}

export async function DELETE(_request, context) {
  const { error, session } = await requirePermissionApi("contract_template:manage");
  if (error) return error;

  const { id } = await context.params;
  const existing = await prisma.contractTemplate.findFirst({
    where: { id, tenantId: session.tenantId },
    include: { _count: { select: { contracts: true } } }
  });
  if (!existing) {
    return NextResponse.json({ error: "Template tidak ditemukan." }, { status: 404 });
  }

  if (existing._count.contracts > 0) {
    const disabled = await prisma.contractTemplate.update({
      where: { id: existing.id },
      data: { isActive: false, isDefault: false }
    });
    return NextResponse.json({
      softDisabled: true,
      template: disabled,
      message: "Template sudah digunakan pada kontrak terbit, status diubah menjadi Nonaktif."
    });
  }

  await prisma.contractTemplate.delete({ where: { id: existing.id } });
  return NextResponse.json({ ok: true });
}

