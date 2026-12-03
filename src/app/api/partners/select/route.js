import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ACTIVE_PARTNER_COOKIE, canAccessPrincipal } from "@/lib/partner-scope";
import { hasPermission, logAudit, requireAuthApi } from "@/lib/rbac";

export async function POST(request) {
  const { error, session } = await requireAuthApi();
  if (error) return error;

  const body = await request.json().catch(() => ({}));
  const partnerId = String(body?.partnerId || "").trim();

  if (!partnerId) {
    return NextResponse.json({ error: "partnerId wajib diisi." }, { status: 400 });
  }

  const cookieStore = await cookies();

  if (partnerId === "ALL") {
    const canViewAllMode =
      session.allowedPrincipalIds === "ALL" ||
      (session.accessiblePartners.length > 1 && hasPermission(session, "partner:view_all"));

    if (!canViewAllMode) {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin untuk mode lintas seluruh Business Partner." },
        { status: 403 }
      );
    }

    cookieStore.set(ACTIVE_PARTNER_COOKIE, "ALL", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7
    });

    return NextResponse.json({ ok: true, activePartnerId: "ALL" });
  }

  const partner = await prisma.principal.findFirst({
    where: { id: partnerId, tenantId: session.tenantId, isActive: true }
  });
  if (!partner) {
    return NextResponse.json({ error: "Business Partner tidak ditemukan." }, { status: 404 });
  }

  if (!canAccessPrincipal(session, partner.id)) {
    return NextResponse.json(
      { error: `Akses ditolak: Anda tidak ditugaskan menangani ${partner.name}.` },
      { status: 403 }
    );
  }

  cookieStore.set(ACTIVE_PARTNER_COOKIE, partner.id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7
  });

  await logAudit({
    tenantId: session.tenantId,
    actorUserId: session.user.id,
    action: "PARTNER_CONTEXT_SWITCHED",
    entityType: "Principal",
    entityId: partner.id,
    metadata: { partnerName: partner.name }
  });

  return NextResponse.json({
    ok: true,
    activePartnerId: partner.id,
    partnerName: partner.name
  });
}

