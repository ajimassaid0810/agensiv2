import FamilyContactsClient from "@/components/crew-management/FamilyContactsClient";
import { getCrewOptions, getFamilyContacts } from "@/lib/crew-management";
import { requireCrewManagement } from "@/lib/crew-management-guard";
import { hasPermission } from "@/lib/rbac";

export const dynamic = "force-dynamic";
export const metadata = { title: "Family & Emergency Contacts | Crewing Management System" };

export default async function FamilyContactsPage({ searchParams }) {
  // Family data is personal: only roles with crew:family_view may open it.
  const session = await requireCrewManagement("crew:family_view");
  const sp = await searchParams;
  const canManage = hasPermission(session, "crew:family_manage");
  const [rows, crews] = await Promise.all([getFamilyContacts(session), getCrewOptions(session)]);
  const crewId = crews.some((c) => c.id === sp?.crewId) ? sp.crewId : "";

  return (
    <FamilyContactsClient
      rows={rows}
      crews={crews}
      initialCrewId={crewId}
      canManage={canManage}
      shipOwnerName={session.activePartner?.name || ""}
    />
  );
}
