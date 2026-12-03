import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { buildMatrixScopeKey, VESSEL_TYPES } from "@/lib/master-constants";
import { logAudit, requirePermissionApi } from "@/lib/rbac";

const VALID_VESSEL_TYPES = new Set(VESSEL_TYPES.map((v) => v.value));

export async function GET(request) {
  const { error, session } = await requirePermissionApi("master:view");
  if (error) return error;

  if (!session.tenantId) return NextResponse.json({ items: [] });

  const { searchParams } = new URL(request.url);
  const principalId = searchParams.get("principalId") || null;
  const vesselType = searchParams.get("vesselType") || null;
  const rankId = searchParams.get("rankId") || null;

  if (!rankId) {
    const allCounts = await prisma.documentMatrix.groupBy({
      by: ["rankId", "scopeKey"],
      where: { tenantId: session.tenantId },
      _count: { _all: true }
    });
    return NextResponse.json({ summary: allCounts });
  }

  const scopeKey = buildMatrixScopeKey(principalId, vesselType);
  const items = await prisma.documentMatrix.findMany({
    where: {
      tenantId: session.tenantId,
      scopeKey,
      rankId
    },
    include: {
      documentType: true
    }
  });

  return NextResponse.json({ scopeKey, items });
}

export async function PUT(request) {
  const { error, session } = await requirePermissionApi("matrix:manage");
  if (error) return error;

  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const principalId = body?.principalId ? String(body.principalId) : null;
    const vesselType = body?.vesselType && VALID_VESSEL_TYPES.has(body.vesselType)
      ? body.vesselType
      : null;
    const rankId = String(body?.rankId || "");
    const rules = Array.isArray(body?.rules) ? body.rules : [];

    if (!rankId) {
      return NextResponse.json({ error: "Rank wajib dipilih." }, { status: 400 });
    }

    const rank = await prisma.rank.findFirst({
      where: { id: rankId, tenantId: session.tenantId }
    });
    if (!rank) {
      return NextResponse.json({ error: "Rank tidak valid." }, { status: 400 });
    }

    if (principalId) {
      const principal = await prisma.principal.findFirst({
        where: { id: principalId, tenantId: session.tenantId }
      });
      if (!principal) {
        return NextResponse.json({ error: "Principal tidak valid." }, { status: 400 });
      }
    }

    const docIds = rules.map((r) => String(r.documentTypeId)).filter(Boolean);
    const validDocs = await prisma.documentType.findMany({
      where: { tenantId: session.tenantId, id: { in: docIds } },
      select: { id: true }
    });
    const validDocSet = new Set(validDocs.map((d) => d.id));

    const uniqueRulesMap = new Map();
    for (const r of rules) {
      const docId = String(r.documentTypeId || "");
      if (!validDocSet.has(docId)) continue;
      uniqueRulesMap.set(docId, {
        documentTypeId: docId,
        isMandatory: r.isMandatory !== undefined ? Boolean(r.isMandatory) : true,
        minValidityDays: Math.max(0, Number(r.minValidityDays ?? 180) || 0)
      });
    }

    const scopeKey = buildMatrixScopeKey(principalId, vesselType);
    const saved = await prisma.$transaction(async (tx) => {
      await tx.documentMatrix.deleteMany({
        where: {
          tenantId: session.tenantId,
          scopeKey,
          rankId
        }
      });

      const rows = Array.from(uniqueRulesMap.values()).map((r) => ({
        tenantId: session.tenantId,
        scopeKey,
        principalId,
        vesselType,
        rankId,
        documentTypeId: r.documentTypeId,
        isMandatory: r.isMandatory,
        minValidityDays: r.minValidityDays
      }));

      if (rows.length > 0) {
        await tx.documentMatrix.createMany({ data: rows });
      }

      return tx.documentMatrix.findMany({
        where: { tenantId: session.tenantId, scopeKey, rankId },
        include: { documentType: true }
      });
    });

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "DOCUMENT_MATRIX_UPDATED",
      entityType: "DocumentMatrix",
      entityId: `${scopeKey}::${rankId}`,
      metadata: {
        rankCode: rank.code,
        scopeKey,
        totalDocuments: saved.length
      }
    });

    return NextResponse.json({ scopeKey, items: saved });
  } catch (err) {
    console.error("Update document matrix error:", err);
    return NextResponse.json({ error: "Gagal menyimpan Document Matrix." }, { status: 500 });
  }
}

