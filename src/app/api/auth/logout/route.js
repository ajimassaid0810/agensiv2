import { NextResponse } from "next/server";
import { clearSessionCookie, getSession } from "@/lib/auth";
import { logAudit } from "@/lib/rbac";

export async function POST() {
  const session = await getSession();
  await clearSessionCookie();

  if (session) {
    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "LOGOUT",
      entityType: "User",
      entityId: session.user.id
    });
  }

  return NextResponse.json({ ok: true });
}

