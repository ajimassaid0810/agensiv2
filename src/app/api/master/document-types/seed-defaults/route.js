import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { seedDefaultMasterDataForTenant } from "@/lib/master-defaults";
import { logAudit, requirePermissionApi } from "@/lib/rbac";

export async function POST() {
  const { error, session } = await requirePermissionApi("master:manage");
  if (error) return error;

  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  const result = await prisma.$transaction((tx) =>
    seedDefaultMasterDataForTenant(tx, session.tenantId)
  );

  await logAudit({
    tenantId: session.tenantId,
    actorUserId: session.user.id,
    action: "MASTER_STCW_DEFAULTS_LOADED",
    entityType: "Tenant",
    entityId: session.tenantId,
    metadata: result
  });

  const documentTypes = await prisma.documentType.findMany({
    where: { tenantId: session.tenantId },
    orderBy: [{ category: "asc" }, { name: "asc" }],
    include: { _count: { select: { matrices: true } } }
  });

  return NextResponse.json({ ...result, documentTypes });
}

