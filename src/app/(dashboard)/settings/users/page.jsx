import { redirect } from "next/navigation";
import UsersManagerClient from "@/components/UsersManagerClient";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasPermission } from "@/lib/rbac";

export default async function UsersSettingsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasPermission(session, "settings:users_manage")) {
    redirect("/");
  }

  const [users, roles, principals] = session.tenantId
    ? await Promise.all([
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
      ])
    : [[], [], []];

  return (
    <UsersManagerClient
      initialUsers={users}
      availableRoles={roles}
      availablePrincipals={principals}
    />
  );
}

