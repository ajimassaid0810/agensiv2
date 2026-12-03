import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { VESSEL_TYPES } from "@/lib/master-constants";
import { requirePermissionApi } from "@/lib/rbac";

const VALID_VESSEL_TYPES = new Set(VESSEL_TYPES.map((v) => v.value));

export async function PATCH(request, context) {
  const { error, session } = await requirePermissionApi("master:manage");
  if (error) return error;

  const { id } = await context.params;
  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  const existing = await prisma.vessel.findFirst({
    where: { id, tenantId: session.tenantId }
  });
  if (!existing) {
    return NextResponse.json({ error: "Kapal tidak ditemukan." }, { status: 404 });
  }

  const body = await request.json();
  const name = body?.name !== undefined ? String(body.name).trim() : existing.name;
  if (!name) {
    return NextResponse.json({ error: "Nama kapal tidak boleh kosong." }, { status: 400 });
  }

  const updated = await prisma.vessel.update({
    where: { id: existing.id },
    data: {
      name,
      imoNumber:
        body?.imoNumber !== undefined
          ? body.imoNumber
            ? String(body.imoNumber).trim()
            : null
          : existing.imoNumber,
      vesselType: VALID_VESSEL_TYPES.has(body?.vesselType) ? body.vesselType : existing.vesselType,
      flag: body?.flag !== undefined ? String(body.flag).trim() : existing.flag,
      isActive: body?.isActive !== undefined ? Boolean(body.isActive) : existing.isActive
    }
  });

  return NextResponse.json({ vessel: updated });
}

export async function DELETE(_request, context) {
  const { error, session } = await requirePermissionApi("master:manage");
  if (error) return error;

  const { id } = await context.params;
  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  const existing = await prisma.vessel.findFirst({
    where: { id, tenantId: session.tenantId }
  });
  if (!existing) {
    return NextResponse.json({ error: "Kapal tidak ditemukan." }, { status: 404 });
  }

  await prisma.vessel.delete({ where: { id: existing.id } });
  return NextResponse.json({ ok: true });
}

