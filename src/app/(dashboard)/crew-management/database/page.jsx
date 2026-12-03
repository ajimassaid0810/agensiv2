import CrewDatabaseClient from "@/components/crew-management/CrewDatabaseClient";
import { prisma } from "@/lib/db";
import { getCrewDatabase } from "@/lib/crew-management";
import { requireCrewManagement } from "@/lib/crew-management-guard";
import { hasPermission } from "@/lib/rbac";

export const dynamic = "force-dynamic";
export const metadata = { title: "Crew Database | Crewing Management System" };

export default async function CrewDatabasePage() {
  const session = await requireCrewManagement("crew:view");
  const [rows, ranks] = await Promise.all([
    getCrewDatabase(session),
    prisma.rank.findMany({
      where: { tenantId: session.tenantId, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true }
    })
  ]);

  return (
    <CrewDatabaseClient
      rows={rows}
      ranks={ranks}
      shipOwnerId={session.activePartnerId}
      shipOwnerName={session.activePartner?.name || ""}
      canCreate={hasPermission(session, "crew:create")}
      canEdit={hasPermission(session, "crew:edit")}
      canExport={hasPermission(session, "report:export")}
    />
  );
}
