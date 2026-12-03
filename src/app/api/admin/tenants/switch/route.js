import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireSuperadminApi } from "@/lib/rbac";

export async function POST(request) {
  const { error } = await requireSuperadminApi();
  if (error) return error;

  const body = await request.json();
  const tenantId = String(body?.tenantId || "");

  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
  if (!tenant) {
    return NextResponse.json({ error: "Tenant tidak ditemukan." }, { status: 404 });
  }

  const cookieStore = await cookies();
  cookieStore.set("superadmin_tenant_id", tenant.id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7
  });

  return NextResponse.json({ ok: true, tenantId: tenant.id });
}

