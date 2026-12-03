import RecruitmentOverviewClient from "@/components/recruitment/RecruitmentOverviewClient";
import { getRecruitmentContext } from "@/lib/recruitment-page-data";
import { recruitmentOverview } from "@/lib/recruitment-queries";

export default async function RecruitmentOverviewPage() {
  const ctx = await getRecruitmentContext();
  const initial = await recruitmentOverview(ctx.session, {});
  return <RecruitmentOverviewClient initial={initial} ranks={ctx.ranks} nationalities={ctx.nationalities} shipOwners={ctx.shipOwners} />;
}
