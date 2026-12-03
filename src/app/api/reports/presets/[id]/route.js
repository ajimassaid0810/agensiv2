import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { logAudit, requirePermissionApi } from "@/lib/rbac";

export async function DELETE(_request, context) {
  const { error, session } = await requirePermissionApi("report:manage_presets");
  if (error) return error;

  const { id } = await context.params;
  const existing = await prisma.reportPreset.findFirst({
    where: { id, tenantId: session.tenantId }
  });
  if (!existing) {
    return NextResponse.json({ error: "Preset laporan tidak ditemukan." }, { status: 404 });
  }

  await prisma.reportPreset.delete({ where: { id: existing.id } });

  await logAudit({
    tenantId: session.tenantId,
    actorUserId: session.user.id,
    action: "REPORT_PRESET_DELETED",
    entityType: "ReportPreset",
    entityId: existing.id,
    metadata: { name: existing.name }
  });

  return NextResponse.json({ ok: true });
}

