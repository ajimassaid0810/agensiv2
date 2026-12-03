import { redirect } from "next/navigation";
import DashboardShell from "@/components/DashboardShell";
import ShipOwnerWorkspaceShell from "@/components/workspace/ShipOwnerWorkspaceShell";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getShipOwnerLogo, sortShipOwners } from "@/lib/ship-owner-images";
import { getTenantBrandingVars } from "@/lib/tenant";
import { usesHorizontalNav } from "@/lib/workspace-nav";

export default async function DashboardLayout({ children }) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const brandingVars = getTenantBrandingVars(session.tenant?.settings);

  // Ship Owner workspaces that opted in get the horizontal (no sidebar) layout.
  if (usesHorizontalNav(session.activePartner)) {
    return (
      <ShipOwnerWorkspaceShell
        brandingVars={brandingVars}
        shipOwner={{
          id: session.activePartner.id,
          name: session.activePartner.name,
          logoUrl: getShipOwnerLogo(session.activePartner.code)
        }}
        partners={sortShipOwners(session.accessiblePartners || []).map((p) => ({
          id: p.id,
          name: p.name,
          logoUrl: getShipOwnerLogo(p.code)
        }))}
        user={{
          fullName: session.user.fullName,
          email: session.user.email,
          roleName: session.user.roleName
        }}
        permissions={session.permissions || []}
        isSuperadmin={Boolean(session.user.isPlatformSuperadmin)}
      >
        {children}
      </ShipOwnerWorkspaceShell>
    );
  }

  let allTenants = [];
  if (session.user.isPlatformSuperadmin) {
    allTenants = await prisma.tenant.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true }
    });
  }

  return (
    <DashboardShell
      session={session}
      allTenants={allTenants}
      brandingVars={brandingVars}
    >
      {children}
    </DashboardShell>
  );
}
