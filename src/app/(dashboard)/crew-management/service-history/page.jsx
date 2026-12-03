import ServiceHistoryClient from "@/components/crew-management/ServiceHistoryClient";
import { getServiceHistory } from "@/lib/crew-management";
import { requireCrewManagement } from "@/lib/crew-management-guard";
import { hasPermission } from "@/lib/rbac";

export const dynamic = "force-dynamic";
export const metadata = { title: "Service History | Crewing Management System" };

export default async function ServiceHistoryPage({ searchParams }) {
  const session = await requireCrewManagement("crew:view");
  const sp = await searchParams;
  const rows = await getServiceHistory(session);
  const crewId = sp?.crewId ? String(sp.crewId) : "";

  return (
    <ServiceHistoryClient
      rows={rows}
      initialCrewId={crewId}
      canEditSignOff={hasPermission(session, "assignment:manage")}
      canExport={hasPermission(session, "report:export")}
      shipOwnerName={session.activePartner?.name || ""}
    />
  );
}
