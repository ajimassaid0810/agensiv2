import CandidateDatabaseClient from "@/components/recruitment/CandidateDatabaseClient";
import { getRecruitmentContext, serialize } from "@/lib/recruitment-page-data";
import { listCandidates } from "@/lib/recruitment-queries";

export default async function CandidateDatabasePage() {
  const ctx = await getRecruitmentContext();
  const candidates = await listCandidates(ctx.session, "database", {});
  return (
    <CandidateDatabaseClient
      initial={serialize(candidates)}
      ranks={ctx.ranks}
      nationalities={ctx.nationalities}
      shipOwners={ctx.shipOwners}
      perms={ctx.perms}
    />
  );
}
