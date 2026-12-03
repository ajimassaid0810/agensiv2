import { redirect } from "next/navigation";
import TenantsAdminClient from "@/components/TenantsAdminClient";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";

export default async function AdminTenantsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!session.user.isPlatformSuperadmin) {
    redirect("/");
  }

  const tenants = await prisma.tenant.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      settings: true,
      _count: { select: { users: true, roles: true } }
    }
  });

  return <TenantsAdminClient initialTenants={tenants} activeTenantId={session.tenantId} />;
}

