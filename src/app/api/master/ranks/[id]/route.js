import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { RANK_DEPARTMENTS } from "@/lib/master-constants";
import { requirePermissionApi } from "@/lib/rbac";

const VALID_DEPARTMENTS = new Set(RANK_DEPARTMENTS.map((d) => d.value));

export async function PATCH(request, context) {
  const { error, session } = await requirePermissionApi("master:manage");
  if (error) return error;

  const { id } = await context.params;
  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  const existing = await prisma.rank.findFirst({
    where: { id, tenantId: session.tenantId }
  });
  if (!existing) {
    return NextResponse.json({ error: "Rank tidak ditemukan." }, { status: 404 });
  }

  const body = await request.json();
  const name = body?.name !== undefined ? String(body.name).trim() : existing.name;
  if (!name) {
    return NextResponse.json({ error: "Nama rank tidak boleh kosong." }, { status: 400 });
  }

  const updated = await prisma.rank.update({
    where: { id: existing.id },
    data: {
      name,
      department: VALID_DEPARTMENTS.has(body?.department) ? body.department : existing.department,
      sortOrder:
        body?.sortOrder !== undefined && Number.isFinite(Number(body.sortOrder))
          ? Number(body.sortOrder)
          : existing.sortOrder,
      isActive: body?.isActive !== undefined ? Boolean(body.isActive) : existing.isActive
    },
    include: { _count: { select: { matrices: true } } }
  });

  return NextResponse.json({ rank: updated });
}

export async function DELETE(_request, context) {
  const { error, session } = await requirePermissionApi("master:manage");
  if (error) return error;

  const { id } = await context.params;
  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  const existing = await prisma.rank.findFirst({
    where: { id, tenantId: session.tenantId },
    include: { _count: { select: { matrices: true } } }
  });
  if (!existing) {
    return NextResponse.json({ error: "Rank tidak ditemukan." }, { status: 404 });
  }

  if (existing._count.matrices > 0) {
    const disabled = await prisma.rank.update({
      where: { id: existing.id },
      data: { isActive: false },
      include: { _count: { select: { matrices: true } } }
    });
    return NextResponse.json({
      softDisabled: true,
      rank: disabled,
      message: "Rank sudah dipakai di Matrix, status diubah menjadi Nonaktif."
    });
  }

  await prisma.rank.delete({ where: { id: existing.id } });
  return NextResponse.json({ ok: true });
}

