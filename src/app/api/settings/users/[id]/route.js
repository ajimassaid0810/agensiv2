import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { countRoleManagersInTenant, logAudit, requirePermissionApi } from "@/lib/rbac";

export async function PATCH(request, context) {
  const { error, session } = await requirePermissionApi("settings:users_manage");
  if (error) return error;

  const { id } = await context.params;
  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak ditemukan." }, { status: 400 });
  }

  const target = await prisma.user.findFirst({
    where: { id, tenantId: session.tenantId },
    include: {
      role: { include: { permissions: { include: { permission: true } } } }
    }
  });

  if (!target) {
    return NextResponse.json({ error: "User tidak ditemukan." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const fullName = body?.fullName !== undefined ? String(body.fullName).trim() : target.fullName;
    const isActive = body?.isActive !== undefined ? Boolean(body.isActive) : target.isActive;
    const roleId = body?.roleId !== undefined ? String(body.roleId) : target.roleId;
    const newPassword = body?.password ? String(body.password) : null;
    const partnerAccessMode =
      body?.partnerAccessMode !== undefined
        ? body.partnerAccessMode === "SELECTED_PARTNERS"
          ? "SELECTED_PARTNERS"
          : "ALL_PARTNERS"
        : target.partnerAccessMode || "ALL_PARTNERS";
    const hasPartnerIdsField = body?.partnerIds !== undefined;
    const uniquePartnerIds = hasPartnerIdsField
      ? Array.from(
          new Set(
            (Array.isArray(body.partnerIds) ? body.partnerIds : [])
              .map((pid) => String(pid || "").trim())
              .filter(Boolean)
          )
        )
      : null;

    if (!fullName) {
      return NextResponse.json({ error: "Nama lengkap wajib diisi." }, { status: 400 });
    }

    if (
      partnerAccessMode === "SELECTED_PARTNERS" &&
      uniquePartnerIds &&
      uniquePartnerIds.length > 0
    ) {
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

    const nextRole = await prisma.role.findFirst({
      where: { id: roleId, tenantId: session.tenantId, isActive: true },
      include: { permissions: { include: { permission: true } } }
    });

    if (!nextRole) {
      return NextResponse.json({ error: "Role tujuan tidak ditemukan atau nonaktif." }, { status: 400 });
    }

    const targetWasRoleManager =
      target.isActive &&
      target.role?.permissions?.some((rp) => rp.permission.key === "settings:roles_manage");
    const targetStaysRoleManager =
      isActive &&
      nextRole.permissions.some((rp) => rp.permission.key === "settings:roles_manage");

    if (targetWasRoleManager && !targetStaysRoleManager) {
      const remaining = await countRoleManagersInTenant(session.tenantId, {
        excludeUserId: target.id
      });
      if (remaining === 0) {
        return NextResponse.json(
          {
            error:
              "Tidak dapat menonaktifkan atau menurunkan role admin pengelola RBAC terakhir di perusahaan."
          },
          { status: 400 }
        );
      }
    }

    const updateData = {
      fullName,
      isActive,
      roleId: nextRole.id,
      partnerAccessMode
    };

    if (newPassword) {
      if (newPassword.length < 6) {
        return NextResponse.json(
          { error: "Password baru minimal 6 karakter." },
          { status: 400 }
        );
      }
      updateData.passwordHash = await hashPassword(newPassword);
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: target.id },
        data: updateData
      });

      if (partnerAccessMode === "ALL_PARTNERS") {
        await tx.userPartnerAccess.deleteMany({ where: { userId: target.id } });
      } else if (hasPartnerIdsField) {
        await tx.userPartnerAccess.deleteMany({ where: { userId: target.id } });
        if (uniquePartnerIds.length > 0) {
          await tx.userPartnerAccess.createMany({
            data: uniquePartnerIds.map((principalId) => ({
              userId: target.id,
              principalId
            }))
          });
        }
      }

      return tx.user.findUnique({
        where: { id: target.id },
        select: {
          id: true,
          fullName: true,
          email: true,
          isActive: true,
          roleId: true,
          partnerAccessMode: true,
          lastLoginAt: true,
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
      action: "USER_UPDATED",
      entityType: "User",
      entityId: updated.id,
      metadata: {
        previousRoleId: target.roleId,
        newRoleId: nextRole.id,
        isActive,
        partnerAccessMode,
        partnerCount:
          partnerAccessMode === "ALL_PARTNERS"
            ? "ALL"
            : updated.partnerAccesses?.length || 0
      }
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    console.error("Update user error:", err);
    return NextResponse.json({ error: "Gagal memperbarui user." }, { status: 500 });
  }
}

