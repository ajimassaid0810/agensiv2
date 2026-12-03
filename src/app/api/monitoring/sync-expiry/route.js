import { NextResponse } from "next/server";
import { syncExpiryStatuses } from "@/lib/expiry-sync";
import { logAudit, requirePermissionApi } from "@/lib/rbac";

export async function POST(request) {
  const cronSecret = process.env.CRON_SECRET;
  const reqSecret = request.headers.get("x-cron-secret");

  // Allow scheduled daily cron trigger when CRON_SECRET is configured
  if (cronSecret && reqSecret === cronSecret) {
    const summary = await syncExpiryStatuses(null);
    return NextResponse.json({ ok: true, scope: "ALL_TENANTS", ...summary });
  }

  const { error, session } = await requirePermissionApi("expiry:acknowledge");
  if (error) return error;

  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  const summary = await syncExpiryStatuses(session.tenantId);

  await logAudit({
    tenantId: session.tenantId,
    actorUserId: session.user.id,
    action: "EXPIRY_SYNC_TRIGGERED",
    entityType: "Tenant",
    entityId: session.tenantId,
    metadata: summary
  });

  return NextResponse.json({ ok: true, scope: "TENANT", ...summary });
}

