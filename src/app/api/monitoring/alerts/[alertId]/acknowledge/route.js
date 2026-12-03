import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requirePermissionApi } from "@/lib/rbac";

export async function POST(_request, context) {
  const { error, session } = await requirePermissionApi("expiry:acknowledge");
  if (error) return error;

  const { alertId } = await context.params;
  const existing = await prisma.expiryAlert.findFirst({
    where: { id: alertId, tenantId: session.tenantId }
  });
  if (!existing) {
    return NextResponse.json({ error: "Alert tidak ditemukan." }, { status: 404 });
  }

  const updated = await prisma.expiryAlert.update({
    where: { id: existing.id },
    data: {
      isAcknowledged: true,
      acknowledgedByUserId: session.user.id,
      acknowledgedAt: new Date()
    }
  });

  return NextResponse.json({ ok: true, alert: updated });
}

