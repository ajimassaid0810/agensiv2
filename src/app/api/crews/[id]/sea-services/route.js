import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { VESSEL_TYPES } from "@/lib/master-constants";
import { buildCrewWhere } from "@/lib/partner-scope";
import { requirePermissionApi } from "@/lib/rbac";

const VALID_VESSEL_TYPES = new Set(VESSEL_TYPES.map((v) => v.value));

export async function POST(request, context) {
  const { error, session } = await requirePermissionApi("crew:edit");
  if (error) return error;

  const { id } = await context.params;
  const crew = await prisma.crewProfile.findFirst({
    where: {
      AND: [{ id }, { tenantId: session.tenantId }, buildCrewWhere(session)]
    }
  });
  if (!crew) {
    return NextResponse.json({ error: "Crew tidak ditemukan." }, { status: 404 });
  }

  const body = await request.json();
  const vesselName = String(body?.vesselName || "").trim();
  const rankName = String(body?.rankName || "").trim();
  const signOnDate = body?.signOnDate ? new Date(body.signOnDate) : null;
  const signOffDate = body?.signOffDate ? new Date(body.signOffDate) : null;

  if (!vesselName || !rankName || !signOnDate || Number.isNaN(signOnDate.getTime())) {
    return NextResponse.json(
      { error: "Nama kapal, rank, dan tanggal sign-on wajib diisi." },
      { status: 400 }
    );
  }

  const created = await prisma.crewSeaService.create({
    data: {
      tenantId: session.tenantId,
      crewId: crew.id,
      vesselName,
      vesselType: VALID_VESSEL_TYPES.has(body?.vesselType) ? body.vesselType : "BULK_CARRIER",
      flag: body?.flag ? String(body.flag).trim() : null,
      rankName,
      companyName: body?.companyName ? String(body.companyName).trim() : null,
      signOnDate,
      signOffDate: signOffDate && !Number.isNaN(signOffDate.getTime()) ? signOffDate : null
    }
  });

  return NextResponse.json({ seaService: created }, { status: 201 });
}

export async function DELETE(request, context) {
  const { error, session } = await requirePermissionApi("crew:edit");
  if (error) return error;

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const serviceId = searchParams.get("serviceId");

  if (!serviceId) {
    return NextResponse.json({ error: "serviceId wajib diisi." }, { status: 400 });
  }

  const existing = await prisma.crewSeaService.findFirst({
    where: { id: serviceId, crewId: id, tenantId: session.tenantId }
  });
  if (!existing) {
    return NextResponse.json({ error: "Riwayat tidak ditemukan." }, { status: 404 });
  }

  await prisma.crewSeaService.delete({ where: { id: existing.id } });
  return NextResponse.json({ ok: true });
}

