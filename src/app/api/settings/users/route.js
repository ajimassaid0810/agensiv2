import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { logAudit, requirePermissionApi } from "@/lib/rbac";

export async function GET() {
  const { error, session } = await requirePermissionApi("settings:users_manage");
  if (error) return error;

  if (!session.tenantId) {
    return NextResponse.json({ users: [], roles: [], principals: [] });
  }

  const [users, roles, principals] = await Promise.all([
    prisma.user.findMany({
      where: { tenantId: session.tenantId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        fullName: true,
        email: true,
        isActive: true,
        roleId: true,
        partnerAccessMode: true,
        lastLoginAt: true,
        createdAt: true,
        role: { select: { id: true, name: true, code: true } },
        partnerAccesses: {
          select: {
            principalId: true,
            principal: { select: { id: true, name: true, code: true } }
          }
        }
      }
    }),
    prisma.role.findMany({
      where: { tenantId: session.tenantId, isActive: true },
      orderBy: [{ isSystem: "desc" }, { name: "asc" }],
      select: { id: true, name: true, code: true }
    }),
    prisma.principal.findMany({
      where: { tenantId: session.tenantId, isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true, country: true }
    })
  ]);

  return NextResponse.json({ users, roles, principals });
}

export async function POST(request) {
  const { error, session } = await requirePermissionApi("settings:users_manage");
  if (error) return error;

  if (!session.tenantId) {
    return NextResponse.json({ error: "Pilih tenant terlebih dahulu." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const fullName = String(body?.fullName || "").trim();
    const email = String(body?.email || "").trim().toLowerCase();
    const password = String(body?.password || "");
    const roleId = String(body?.roleId || "");
    const partnerAccessMode =
      body?.partnerAccessMode === "SELECTED_PARTNERS" ? "SELECTED_PARTNERS" : "ALL_PARTNERS";
    const rawPartnerIds = Array.isArray(body?.partnerIds) ? body.partnerIds : [];
    const uniquePartnerIds = Array.from(
      new Set(rawPartnerIds.map((pid) => String(pid || "").trim()).filter(Boolean))
    );

    if (!fullName || !email || password.length < 6 || !roleId) {
      return NextResponse.json(
        { error: "Nama lengkap, email, password (min 6 karakter), dan role wajib diisi." },
        { status: 400 }
      );
    }

    const role = await prisma.role.findFirst({
      where: { id: roleId, tenantId: session.tenantId, isActive: true }
    });
    if (!role) {
      return NextResponse.json({ error: "Role tidak valid untuk tenant ini." }, { status: 400 });
    }

    if (partnerAccessMode === "SELECTED_PARTNERS" && uniquePartnerIds.length > 0) {
      const validPrincipals = await prisma.principal.findMany({
        where: { tenantId: session.tenantId, id: { in: uniquePartnerIds } },
        select: { id: true }
      });
      if (validPrincipals.length !== uniquePartnerIds.length) {
        return NextResponse.json(
          { error: "Terdapat Business Partner yang tidak valid untuk perusahaan ini." },
          { status: 400 }
        );
      }
    }

    const exists = await prisma.user.findUnique({ where: { email } });
    if (exists) {
      return NextResponse.json({ error: "Email sudah terdaftar." }, { status: 409 });
    }

    const passwordHash = await hashPassword(password);
    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          tenantId: session.tenantId,
          roleId: role.id,
          fullName,
          email,
          passwordHash,
          partnerAccessMode,
          isPlatformSuperadmin: false,
          isActive: true
        }
      });

      if (partnerAccessMode === "SELECTED_PARTNERS" && uniquePartnerIds.length > 0) {
        await tx.userPartnerAccess.createMany({
          data: uniquePartnerIds.map((principalId) => ({
            userId: user.id,
            principalId
          }))
        });
      }

      return tx.user.findUnique({
        where: { id: user.id },
        select: {
          id: true,
          fullName: true,
          email: true,
          isActive: true,
          roleId: true,
          partnerAccessMode: true,
          createdAt: true,
          role: { select: { id: true, name: true, code: true } },
          partnerAccesses: {
            select: {
              principalId: true,
              principal: { select: { id: true, name: true, code: true } }
            }
          }
        }
      });
    });

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "USER_CREATED",
      entityType: "User",
      entityId: created.id,
      metadata: {
        email: created.email,
        roleCode: role.code,
        partnerAccessMode,
        partnerCount: partnerAccessMode === "SELECTED_PARTNERS" ? uniquePartnerIds.length : "ALL"
      }
    });

    return NextResponse.json({ user: created }, { status: 201 });
  } catch (err) {
    console.error("Create user error:", err);
    return NextResponse.json({ error: "Gagal menambahkan user." }, { status: 500 });
  }
}

