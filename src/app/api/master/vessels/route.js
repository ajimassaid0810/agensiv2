import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { VESSEL_TYPES } from "@/lib/master-constants";
import { buildVesselWhere, canAccessPrincipal } from "@/lib/partner-scope";
import { logAudit, requirePermissionApi } from "@/lib/rbac";

const VALID_VESSEL_TYPES = new Set(VESSEL_TYPES.map((v) => v.value));

export async function GET(request) {
  const { error, session } = await requirePermissionApi("master:view");
  if (error) return error;

  if (!session.tenantId) return NextResponse.json({ vessels: [] });

  const { searchParams } = new URL(request.url);
  const principalId = searchParams.get("principalId");

  const vessels = await prisma.vessel.findMany({
    where: {
      AND: [
        { tenantId: session.tenantId },
        buildVesselWhere(session),
        ...(principalId ? [{ principalId }] : [])
      ]
    },
    orderBy: { name: "asc" },
    include: { principal: { select: { id: true, name: true } } }
  });

  return NextResponse.json({ vessels });
}

export async function POST(request) {
  const { error, session } = await requirePermissionApi("master:manage");
  if (error) return error;

  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const principalId = String(body?.principalId || "");
    const name = String(body?.name || "").trim();
    const imoNumber = body?.imoNumber ? String(body.imoNumber).trim() : null;
    const vesselType = VALID_VESSEL_TYPES.has(body?.vesselType)
      ? body.vesselType
      : "BULK_CARRIER";
    const flag = String(body?.flag || "Indonesia").trim();

    if (!principalId || !name) {
      return NextResponse.json(
        { error: "Principal dan nama kapal wajib diisi." },
        { status: 400 }
      );
    }

    const principal = await prisma.principal.findFirst({
      where: { id: principalId, tenantId: session.tenantId }
    });
    if (!principal) {
      return NextResponse.json({ error: "Principal tidak valid." }, { status: 400 });
    }
    if (!canAccessPrincipal(session, principal.id)) {
      return NextResponse.json(
        { error: "Anda tidak memiliki akses ke Business Partner ini." },
        { status: 403 }
      );
    }

    const created = await prisma.vessel.create({
      data: {
        tenantId: session.tenantId,
        principalId: principal.id,
        name,
        imoNumber,
        vesselType,
        flag: flag || "Indonesia",
        isActive: true
      }
    });

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "VESSEL_CREATED",
      entityType: "Vessel",
      entityId: created.id,
      metadata: { name: created.name, vesselType: created.vesselType }
    });

    return NextResponse.json({ vessel: created }, { status: 201 });
  } catch (err) {
    console.error("Create vessel error:", err);
    return NextResponse.json({ error: "Gagal menambah kapal." }, { status: 500 });
  }
}

