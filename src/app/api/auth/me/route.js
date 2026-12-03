import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({
    user: session.user,
    tenant: session.tenant
      ? {
          id: session.tenant.id,
          code: session.tenant.code,
          name: session.tenant.name,
          settings: session.tenant.settings
        }
      : null,
    permissions: session.permissions
  });
}

