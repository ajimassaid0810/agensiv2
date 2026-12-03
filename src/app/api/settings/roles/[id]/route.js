import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { countRoleManagersInTenant, logAudit, requirePermissionApi } from "@/lib/rbac";

export async function PATCH(request, context) {
  const { error, session } = await requirePermissionApi("settings:roles_manage");
  if (error) return error;

  const { id } = await context.params;
  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak ditemukan." }, { status: 400 });
  }

  try {
    const existing = await prisma.role.findFirst({
      where: { id, tenantId: session.tenantId },
      include: {
        permissions: { include: { permission: true } }
      }
    });

    if (!existing) {
      return NextResponse.json({ error: "Role tidak ditemukan." }, { status: 404 });
    }

    const body = await request.json();
    const name = body?.name !== undefined ? String(body.name).trim() : existing.name;
    const description =
      body?.description !== undefined
        ? body.description
          ? String(body.description).trim()
          : null
        : existing.description;
    const isActive = body?.isActive !== undefined ? Boolean(body.isActive) : existing.isActive;
    const prevKeys = existing.permissions.map((rp) => rp.permission.key);
    const nextKeys = Array.isArray(body?.permissionKeys) ? body.permissionKeys : prevKeys;

    if (!name) {
      return NextResponse.json({ error: "Nama role tidak boleh kosong." }, { status: 400 });
    }

    if (existing.isSystem && !isActive) {
      return NextResponse.json(
        { error: "Role sistem bawaan tidak boleh dinonaktifkan." },
        { status: 400 }
      );
    }

    // Anti-lockout: ensure at least 1 active user in tenant still retains `settings:roles_manage`
    if (!isActive || !nextKeys.includes("settings:roles_manage")) {
      const remainingManagers = await countRoleManagersInTenant(session.tenantId, {
        overrideRoleId: existing.id,
        overridePermissionKeys: isActive ? nextKeys : []
      });
      if (remainingManagers === 0) {
        return NextResponse.json(
          {
            error:
              "Tidak dapat mencabut izin 'Kelola Role & Hak Akses' karena ini adalah role admin aktif terakhir di perusahaan."
          },
          { status: 400 }
        );
      }
    }

    const validPerms = await prisma.permission.findMany({
      where: { key: { in: nextKeys } }
    });

    const updated = await prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: existing.id } });
      if (validPerms.length > 0) {
        await tx.rolePermission.createMany({
          data: validPerms.map((p) => ({
            roleId: existing.id,
            permissionId: p.id
          }))
        });
      }

      return tx.role.update({
        where: { id: existing.id },
        data: { name, description, isActive },
        include: {
          permissions: { include: { permission: true } },
          _count: { select: { users: true } }
        }
      });
    });

    const finalKeys = updated.permissions.map((rp) => rp.permission.key);
    const added = finalKeys.filter((k) => !prevKeys.includes(k));
    const removed = prevKeys.filter((k) => !finalKeys.includes(k));

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "ROLE_PERMISSIONS_UPDATED",
      entityType: "Role",
      entityId: updated.id,
      metadata: {
        roleName: updated.name,
        addedPermissions: added,
        removedPermissions: removed
      }
    });

    return NextResponse.json({
      role: {
        id: updated.id,
        code: updated.code,
        name: updated.name,
        description: updated.description,
        isSystem: updated.isSystem,
        isActive: updated.isActive,
        userCount: updated._count.users,
        permissionKeys: finalKeys
      }
    });
  } catch (err) {
    console.error("Update role error:", err);
    return NextResponse.json({ error: "Gagal memperbarui role." }, { status: 500 });
  }
}

export async function DELETE(_request, context) {
  const { error, session } = await requirePermissionApi("settings:roles_manage");
  if (error) return error;

  const { id } = await context.params;
  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak ditemukan." }, { status: 400 });
  }

  const existing = await prisma.role.findFirst({
    where: { id, tenantId: session.tenantId },
    include: { _count: { select: { users: true } } }
  });

  if (!existing) {
    return NextResponse.json({ error: "Role tidak ditemukan." }, { status: 404 });
  }
  if (existing.isSystem) {
    return NextResponse.json(
      { error: "Role sistem bawaan tidak dapat dihapus." },
      { status: 400 }
    );
  }
  if (existing._count.users > 0) {
    return NextResponse.json(
      { error: "Role masih digunakan oleh user aktif. Pindahkan user ke role lain dulu." },
      { status: 400 }
    );
  }

  await prisma.role.delete({ where: { id: existing.id } });
  await logAudit({
    tenantId: session.tenantId,
    actorUserId: session.user.id,
    action: "ROLE_DELETED",
    entityType: "Role",
    entityId: existing.id,
    metadata: { code: existing.code, name: existing.name }
  });

  return NextResponse.json({ ok: true });
}

