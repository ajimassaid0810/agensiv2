import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requirePermissionApi } from "@/lib/rbac";

export async function PATCH(request, context) {
  const { error, session } = await requirePermissionApi("master:manage");
  if (error) return error;

  const { id } = await context.params;
  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  const existing = await prisma.principal.findFirst({
    where: { id, tenantId: session.tenantId }
  });
  if (!existing) {
    return NextResponse.json({ error: "Principal tidak ditemukan." }, { status: 404 });
  }

  const body = await request.json();
  const name = body?.name !== undefined ? String(body.name).trim() : existing.name;
  if (!name) {
    return NextResponse.json({ error: "Nama principal tidak boleh kosong." }, { status: 400 });
  }

  const updated = await prisma.principal.update({
    where: { id: existing.id },
    data: {
      name,
      country: body?.country !== undefined ? String(body.country).trim() : existing.country,
      picName: body?.picName !== undefined ? (body.picName ? String(body.picName).trim() : null) : existing.picName,
      picEmail: body?.picEmail !== undefined ? (body.picEmail ? String(body.picEmail).trim() : null) : existing.picEmail,
      picPhone: body?.picPhone !== undefined ? (body.picPhone ? String(body.picPhone).trim() : null) : existing.picPhone,
      isActive: body?.isActive !== undefined ? Boolean(body.isActive) : existing.isActive
    },
    include: { vessels: { orderBy: { name: "asc" } } }
  });

  return NextResponse.json({ principal: updated });
}

export async function DELETE(_request, context) {
  const { error, session } = await requirePermissionApi("master:manage");
  if (error) return error;

  const { id } = await context.params;
  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  const existing = await prisma.principal.findFirst({
    where: { id, tenantId: session.tenantId },
    include: { _count: { select: { vessels: true, matrices: true } } }
  });
  if (!existing) {
    return NextResponse.json({ error: "Principal tidak ditemukan." }, { status: 404 });
  }

  if (existing._count.vessels > 0 || existing._count.matrices > 0) {
    const disabled = await prisma.principal.update({
      where: { id: existing.id },
      data: { isActive: false },
      include: { vessels: { orderBy: { name: "asc" } } }
    });
    return NextResponse.json({
      softDisabled: true,
      principal: disabled,
      message: "Principal memiliki kapal/matrix terkait, status diubah menjadi Nonaktif."
    });
  }

  await prisma.principal.delete({ where: { id: existing.id } });
  return NextResponse.json({ ok: true });
}

