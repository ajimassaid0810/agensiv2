import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { setSessionCookie, signSessionToken, verifyPassword } from "@/lib/auth";
import { ACTIVE_PARTNER_COOKIE } from "@/lib/partner-scope";
import { logAudit } from "@/lib/rbac";

export async function POST(request) {
  try {
    const body = await request.json();
    const email = String(body?.email || "").trim().toLowerCase();
    const password = String(body?.password || "");

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email dan password wajib diisi." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { email },
      include: { tenant: true, role: true }
    });

    if (!user) {
      return NextResponse.json(
        { error: "Email atau password salah." },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: "Email atau password salah." },
        { status: 401 }
      );
    }

    if (!user.isActive) {
      return NextResponse.json(
        { error: "Akun Anda sedang dinonaktifkan. Hubungi Administrator." },
        { status: 403 }
      );
    }

    if (user.tenant && !user.tenant.isActive && !user.isPlatformSuperadmin) {
      return NextResponse.json(
        { error: "Akses perusahaan sedang dinonaktifkan." },
        { status: 403 }
      );
    }

    const token = await signSessionToken({
      userId: user.id,
      tenantId: user.tenantId,
      roleId: user.roleId,
      isPlatformSuperadmin: user.isPlatformSuperadmin
    });

    await setSessionCookie(token);
    const cookieStore = await cookies();
    cookieStore.delete(ACTIVE_PARTNER_COOKIE);
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() }
    });

    await logAudit({
      tenantId: user.tenantId,
      actorUserId: user.id,
      action: "LOGIN",
      entityType: "User",
      entityId: user.id,
      metadata: { email: user.email }
    });

    return NextResponse.json({
      ok: true,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        isPlatformSuperadmin: user.isPlatformSuperadmin,
        roleName: user.isPlatformSuperadmin ? "Platform Superadmin" : user.role?.name || "-"
      }
    });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memproses login." },
      { status: 500 }
    );
  }
}

