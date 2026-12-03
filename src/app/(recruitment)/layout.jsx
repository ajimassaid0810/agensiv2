import { redirect } from "next/navigation";
import RecruitmentShell from "@/components/recruitment/RecruitmentShell";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { listRecruitmentShipOwners } from "@/lib/recruitment-queries";
import { getShipOwnerLogo, sortShipOwners } from "@/lib/ship-owner-images";
import { BRAND_VARS } from "@/lib/brand";

export const metadata = { title: "Recruitment Management System | BringAs" };

export default async function RecruitmentLayout({ children }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasPermission(session, "recruitment:view")) redirect("/partners");
  const shipOwners = session.tenantId ? sortShipOwners(await listRecruitmentShipOwners(session)) : [];

  return (
    <RecruitmentShell
      brandingVars={BRAND_VARS}
      shipOwners={shipOwners.map((p) => ({ id: p.id, name: p.name, logoUrl: getShipOwnerLogo(p.code) }))}
      user={{ fullName: session.user.fullName, email: session.user.email, roleName: session.user.roleName }}
    >
      {children}
    </RecruitmentShell>
  );
}
