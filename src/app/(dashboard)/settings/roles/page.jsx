import { redirect } from "next/navigation";
import RolesManagerClient from "@/components/RolesManagerClient";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { groupPermissionsByModule } from "@/lib/permissions";
import { hasPermission } from "@/lib/rbac";

export default async function RolesSettingsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasPermission(session, "settings:roles_manage")) {
    redirect("/");
  }

  const [roles, allPermissions] = await Promise.all([
    session.tenantId
      ? prisma.role.findMany({
          where: { tenantId: session.tenantId },
          orderBy: [{ isSystem: "desc" }, { name: "asc" }],
          include: {
            permissions: { include: { permission: true } },
            _count: { select: { users: true } }
          }
        })
      : [],
    prisma.permission.findMany({ orderBy: { sortOrder: "asc" } })
  ]);

  const formattedRoles = roles.map((r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    description: r.description,
    isSystem: r.isSystem,
    isActive: r.isActive,
    userCount: r._count.users,
    permissionKeys: r.permissions.map((rp) => rp.permission.key)
  }));

  return (
    <RolesManagerClient
      initialRoles={formattedRoles}
      permissionModules={groupPermissionsByModule(allPermissions)}
    />
  );
}

