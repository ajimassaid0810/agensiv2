import ScreenedCandidatesClient from "@/components/recruitment/ScreenedCandidatesClient";
import { getRecruitmentContext, serialize } from "@/lib/recruitment-page-data";
import { listCandidates } from "@/lib/recruitment-queries";

export default async function ScreenedCandidatesPage() {
  const ctx = await getRecruitmentContext();
  const candidates = await listCandidates(ctx.session, "screened", {});
  return (
    <ScreenedCandidatesClient
      initial={serialize(candidates)}
      ranks={ctx.ranks}
      nationalities={ctx.nationalities}
      shipOwners={ctx.shipOwners}
      vessels={ctx.vessels}
      perms={ctx.perms}
    />
  );
}
