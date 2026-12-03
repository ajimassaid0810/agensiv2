import { NextResponse } from "next/server";
import { getSession } from "./auth";
import { prisma } from "./db";

export function hasPermission(session, permissionKey) {
  if (!session) return false;
  if (session.user?.isPlatformSuperadmin) return true;
  return Array.isArray(session.permissions) && session.permissions.includes(permissionKey);
}

export function hasAnyPermission(session, keys) {
  if (!session) return false;
  if (session.user?.isPlatformSuperadmin) return true;
  return keys.some((k) => hasPermission(session, k));
}

export async function requireAuthApi() {
  const session = await getSession();
  if (!session) {
    return {
      error: NextResponse.json({ error: "Sesi tidak valid atau sudah berakhir." }, { status: 401 }),
      session: null
    };
  }
  return { error: null, session };
}

export async function requirePermissionApi(permissionKey) {
  const { error, session } = await requireAuthApi();
  if (error) return { error, session: null };

  if (!hasPermission(session, permissionKey)) {
    return {
      error: NextResponse.json(
        { error: `Akses ditolak. Diperlukan izin: ${permissionKey}` },
        { status: 403 }
      ),
      session: null
    };
  }

  return { error: null, session };
}

export async function requireSuperadminApi() {
  const { error, session } = await requireAuthApi();
  if (error) return { error, session: null };

  if (!session.user.isPlatformSuperadmin) {
    return {
      error: NextResponse.json(
        { error: "Akses khusus Platform Superadmin." },
        { status: 403 }
      ),
      session: null
    };
  }

  return { error: null, session };
}

/**
 * Ensure a tenant always retains at least one active user with `settings:roles_manage`
 * so admins cannot accidentally lock themselves out of RBAC administration.
 */
export async function countRoleManagersInTenant(tenantId, { excludeUserId, overrideRoleId, overridePermissionKeys } = {}) {
  const users = await prisma.user.findMany({
    where: {
      tenantId,
      isActive: true,
      ...(excludeUserId ? { id: { not: excludeUserId } } : {})
    },
    include: {
      role: {
        include: {
          permissions: { include: { permission: true } }
        }
      }
    }
  });

  let count = 0;
  for (const u of users) {
    if (!u.role || !u.role.isActive) continue;

    if (overrideRoleId && u.roleId === overrideRoleId && Array.isArray(overridePermissionKeys)) {
      if (overridePermissionKeys.includes("settings:roles_manage")) {
        count += 1;
      }
      continue;
    }

    const hasManagePerm = u.role.permissions.some(
      (rp) => rp.permission.key === "settings:roles_manage"
    );
    if (hasManagePerm) {
      count += 1;
    }
  }

  return count;
}

export async function logAudit({ tenantId, actorUserId, action, entityType, entityId, metadata = {} }) {
  try {
    await prisma.auditLog.create({
      data: {
        tenantId: tenantId || null,
        actorUserId: actorUserId || null,
        action,
        entityType,
        entityId: entityId || null,
        metadataJson: JSON.stringify(metadata)
      }
    });
  } catch (err) {
    console.error("Audit log error:", err);
  }
}

