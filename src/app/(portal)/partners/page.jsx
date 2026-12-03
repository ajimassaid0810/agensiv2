import { redirect } from "next/navigation";
import PartnerHubClient from "@/components/partners/PartnerHubClient";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getAgencyPartnersSummary } from "@/lib/partner-summary";
import { hasPermission } from "@/lib/rbac";
import { sortShipOwners, withShipOwnerImages } from "@/lib/ship-owner-images";

// Statistics must always reflect the latest operational records.
export const dynamic = "force-dynamic";

export const metadata = {
  title: "Select Ship Owner | Crewing Management System"
};

const PENDING_STATUSES = ["PENDING_REVIEW", "PENDING_OCR"];

/**
 * Agency-level recruitment figures (not tied to a single Ship Owner), using the same
 * statuses as the verification inbox and crew pool.
 */
async function getRecruitmentSummary(tenantId) {
  const [newApplicants, crewPool, totalCrew, pendingVerification, needReupload] =
    await Promise.all([
      // General applications not yet allocated to a Ship Owner
      prisma.documentSubmission.count({
        where: { tenantId, targetPrincipalId: null, status: { in: PENDING_STATUSES } }
      }),
      // Standby crew available in the agency pool
      prisma.crewProfile.count({
        where: { tenantId, operationalStatus: "STANDBY", poolVisibility: "AGENCY_POOL" }
      }),
      prisma.crewProfile.count({ where: { tenantId } }),
      // All applications awaiting verification
      prisma.documentSubmission.count({
        where: { tenantId, status: { in: PENDING_STATUSES } }
      }),
      prisma.documentSubmission.count({ where: { tenantId, status: "NEED_REUPLOAD" } })
    ]);
  return { newApplicants, crewPool, totalCrew, pendingVerification, needReupload };
}

export default async function ShipOwnerSelectionPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const canRecruit =
    Boolean(session.tenantId) &&
    (session.user?.isPlatformSuperadmin ||
      hasPermission(session, "verification:view") ||
      hasPermission(session, "recruitment:view"));

  const [rawPartners, recruitment] = await Promise.all([
    getAgencyPartnersSummary(session),
    canRecruit
      ? getRecruitmentSummary(session.tenantId).then((r) => ({
          ...r,
          canViewCandidates: Boolean(session.user?.isPlatformSuperadmin || hasPermission(session, "recruitment:view"))
        }))
      : null
  ]);

  const canUseAllMode =
    session.allowedPrincipalIds === "ALL" ||
    (session.accessiblePartners.length > 1 && hasPermission(session, "partner:view_all"));

  return (
    <PartnerHubClient
      partners={withShipOwnerImages(sortShipOwners(rawPartners))}
      recruitment={recruitment}
      canUseAllMode={canUseAllMode}
      activePartnerId={session.activePartnerId}
      tenantCode={session.tenant?.code || null}
      isSuperadmin={Boolean(session.user?.isPlatformSuperadmin)}
    />
  );
}
