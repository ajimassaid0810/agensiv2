import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { buildMatrixScopeKey, VESSEL_TYPES } from "@/lib/master-constants";
import { logAudit, requirePermissionApi } from "@/lib/rbac";

const VALID_VESSEL_TYPES = new Set(VESSEL_TYPES.map((v) => v.value));

export async function POST(request) {
  const { error, session } = await requirePermissionApi("matrix:manage");
  if (error) return error;

  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const sourceRankId = String(body?.sourceRankId || "");
    const sourcePrincipalId = body?.sourcePrincipalId ? String(body.sourcePrincipalId) : null;
    const sourceVesselType =
      body?.sourceVesselType && VALID_VESSEL_TYPES.has(body.sourceVesselType)
        ? body.sourceVesselType
        : null;

    const targetRankId = String(body?.targetRankId || "");
    const targetPrincipalId = body?.targetPrincipalId ? String(body.targetPrincipalId) : null;
    const targetVesselType =
      body?.targetVesselType && VALID_VESSEL_TYPES.has(body.targetVesselType)
        ? body.targetVesselType
        : null;

    if (!sourceRankId || !targetRankId) {
      return NextResponse.json(
        { error: "Rank sumber dan rank tujuan wajib dipilih." },
        { status: 400 }
      );
    }

    const sourceScopeKey = buildMatrixScopeKey(sourcePrincipalId, sourceVesselType);
    const targetScopeKey = buildMatrixScopeKey(targetPrincipalId, targetVesselType);

    if (sourceScopeKey === targetScopeKey && sourceRankId === targetRankId) {
      return NextResponse.json(
        { error: "Sumber dan tujuan copy tidak boleh sama persis." },
        { status: 400 }
      );
    }

    const sourceRows = await prisma.documentMatrix.findMany({
      where: {
        tenantId: session.tenantId,
        scopeKey: sourceScopeKey,
        rankId: sourceRankId
      }
    });

    if (sourceRows.length === 0) {
      return NextResponse.json(
        { error: "Matrix sumber masih kosong, tidak ada aturan yang bisa disalin." },
        { status: 400 }
      );
    }

    const copied = await prisma.$transaction(async (tx) => {
      await tx.documentMatrix.deleteMany({
        where: {
          tenantId: session.tenantId,
          scopeKey: targetScopeKey,
          rankId: targetRankId
        }
      });

      await tx.documentMatrix.createMany({
        data: sourceRows.map((row) => ({
          tenantId: session.tenantId,
          scopeKey: targetScopeKey,
          principalId: targetPrincipalId,
          vesselType: targetVesselType,
          rankId: targetRankId,
          documentTypeId: row.documentTypeId,
          isMandatory: row.isMandatory,
          minValidityDays: row.minValidityDays
        }))
      });

      return tx.documentMatrix.findMany({
        where: {
          tenantId: session.tenantId,
          scopeKey: targetScopeKey,
          rankId: targetRankId
        },
        include: { documentType: true }
      });
    });

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "DOCUMENT_MATRIX_COPIED",
      entityType: "DocumentMatrix",
      entityId: `${targetScopeKey}::${targetRankId}`,
      metadata: {
        from: `${sourceScopeKey}::${sourceRankId}`,
        to: `${targetScopeKey}::${targetRankId}`,
        count: copied.length
      }
    });

    return NextResponse.json({ items: copied });
  } catch (err) {
    console.error("Copy document matrix error:", err);
    return NextResponse.json({ error: "Gagal menyalin matrix." }, { status: 500 });
  }
}

