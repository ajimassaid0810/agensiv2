import { redirect } from "next/navigation";
import { getSession } from "./auth.js";
import { prisma } from "./db.js";
import { hasPermission } from "./rbac.js";
import { allowedPrincipalIds } from "./recruitment.js";
import { candidateNationalities, listRecruitmentShipOwners } from "./recruitment-queries.js";

/** Session + reference data shared by every Recruitment page. */
export async function getRecruitmentContext() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasPermission(session, "recruitment:view")) redirect("/partners");
  const ids = allowedPrincipalIds(session);
  const [ranks, shipOwners, vessels, nationalities] = await Promise.all([
    prisma.rank.findMany({
      where: { tenantId: session.tenantId, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true }
    }),
    listRecruitmentShipOwners(session),
    prisma.vessel.findMany({
      where: { tenantId: session.tenantId, isActive: true, ...(ids === null ? {} : { principalId: { in: ids } }) },
      orderBy: { name: "asc" },
      select: { id: true, name: true, principalId: true }
    }),
    candidateNationalities(session)
  ]);
  const can = (k) => hasPermission(session, k);
  return {
    session,
    ranks,
    shipOwners,
    vessels,
    nationalities,
    perms: {
      manage: can("recruitment:manage"),
      decide: can("recruitment:shipowner_decision"),
      verifyDocs: can("recruitment:verify_documents"),
      assignCrewId: can("recruitment:assign_crew_id"),
      transfer: can("recruitment:final_approve"),
      viewCrew: can("crew:view")
    }
  };
}

export const serialize = (v) => JSON.parse(JSON.stringify(v));
