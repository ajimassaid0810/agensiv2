import CrewProfileIndexClient from "@/components/crew-management/CrewProfileIndexClient";
import { getCrewDatabase } from "@/lib/crew-management";
import { requireCrewManagement } from "@/lib/crew-management-guard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Crew Profile | Crewing Management System" };

export default async function CrewProfileIndexPage() {
  const session = await requireCrewManagement("crew:view");
  const rows = await getCrewDatabase(session);
  return <CrewProfileIndexClient rows={rows} shipOwnerName={session.activePartner?.name || ""} />;
}
