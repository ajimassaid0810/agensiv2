import { prisma } from "@/lib/db";
import { calculateExpiryStatus } from "@/lib/expiry";
import { canAccessPrincipal } from "@/lib/partner-scope";

const MS_PER_DAY = 1000 * 60 * 60 * 24;

// Business definitions — kept identical to the workspace dashboard and verification inbox.
const SIGN_ON_STATUSES = ["PLANNED", "READY_TO_SIGN_ON"];
const PENDING_VERIFICATION_STATUSES = ["PENDING_REVIEW", "PENDING_OCR"];
const CRITICAL_EXPIRY_STATUSES = new Set(["EXPIRED", "CRITICAL"]);

function addToSetMap(map, key, value) {
  if (!map.has(key)) map.set(key, new Set());
  map.get(key).add(value);
}

/**
 * Resolve ALL active Ship Owners (Principals) in the user's agency, marking
 * `hasAccess` per owner. Operational statistics are computed per owner and only
 * for owners the user can access (locked owners get `stats: null`).
 *
 * - vesselCount          : active vessels of the owner
 * - onboardCrewCount     : distinct crew with an ONBOARD assignment on the owner's vessels
 * - plannedSignOnCount   : distinct crew with a PLANNED / READY_TO_SIGN_ON assignment on the owner's vessels
 * - incompleteGateCount  : of those, assignments whose document gate is INCOMPLETE
 * - pendingVerifications : submissions targeted at the owner awaiting review (PENDING_REVIEW / PENDING_OCR)
 * - expiringAlertsCount  : current crew documents that are EXPIRED or CRITICAL (computed live from the
 *                          expiry date with the tenant's thresholds), for crew linked to the owner by
 *                          partner link OR by an assignment on the owner's vessels
 */
export async function getAgencyPartnersSummary(session) {
  if (!session?.tenantId) return [];
  const tenantId = session.tenantId;

  const allPartners = await prisma.principal.findMany({
    where: { tenantId, isActive: true },
    orderBy: { name: "asc" },
    include: {
      vessels: { where: { isActive: true }, select: { id: true, vesselType: true } }
    }
  });

  const accessibleIds = allPartners
    .filter((p) => canAccessPrincipal(session, p.id))
    .map((p) => p.id);
  const accessibleSet = new Set(accessibleIds);

  const warningDays = session.tenant?.settings?.expiryWarningDays ?? 90;
  const criticalDays = session.tenant?.settings?.expiryCriticalDays ?? 30;
  const now = new Date();
  // Pre-filter in the DB: anything expiring after this cannot be CRITICAL/EXPIRED
  const criticalHorizon = new Date(now.getTime() + (criticalDays + 1) * MS_PER_DAY);

  const [activeAssigns, pendingSubs, criticalDocs] =
    accessibleIds.length > 0
      ? await Promise.all([
          prisma.assignment.findMany({
            where: {
              tenantId,
              status: { in: ["ONBOARD", ...SIGN_ON_STATUSES] },
              vessel: { principalId: { in: accessibleIds } }
            },
            select: {
              crewId: true,
              status: true,
              readinessStatus: true,
              vessel: { select: { principalId: true } }
            }
          }),
          prisma.documentSubmission.groupBy({
            by: ["targetPrincipalId"],
            where: {
              tenantId,
              status: { in: PENDING_VERIFICATION_STATUSES },
              targetPrincipalId: { in: accessibleIds }
            },
            _count: { _all: true }
          }),
          prisma.crewDocument.findMany({
            where: {
              tenantId,
              isCurrent: true,
              expiryDate: { not: null, lte: criticalHorizon },
              documentType: { hasExpiry: true },
              crew: {
                OR: [
                  { partnerLinks: { some: { principalId: { in: accessibleIds } } } },
                  { assignments: { some: { vessel: { principalId: { in: accessibleIds } } } } }
                ]
              }
            },
            select: {
              id: true,
              expiryDate: true,
              crew: {
                select: {
                  partnerLinks: { select: { principalId: true } },
                  assignments: { select: { vessel: { select: { principalId: true } } } }
                }
              }
            }
          })
        ])
      : [[], [], []];

  // Onboard / Sign-On: distinct crew per owner
  const onboardCrew = new Map();
  const signOnCrew = new Map();
  const incompleteGate = new Map();
  for (const a of activeAssigns) {
    const pid = a.vessel.principalId;
    if (a.status === "ONBOARD") {
      addToSetMap(onboardCrew, pid, a.crewId);
    } else {
      addToSetMap(signOnCrew, pid, a.crewId);
      if (a.readinessStatus === "INCOMPLETE") {
        incompleteGate.set(pid, (incompleteGate.get(pid) || 0) + 1);
      }
    }
  }

  const pendingSubMap = new Map(pendingSubs.map((r) => [r.targetPrincipalId, r._count._all]));

  // Critical documents: each document counted once per owner it relates to
  const criticalDocsByOwner = new Map();
  for (const doc of criticalDocs) {
    const { status } = calculateExpiryStatus(doc.expiryDate, {
      warningDays,
      criticalDays,
      referenceDate: now
    });
    if (!CRITICAL_EXPIRY_STATUSES.has(status)) continue;

    const owners = new Set([
      ...doc.crew.partnerLinks.map((l) => l.principalId),
      ...doc.crew.assignments.map((a) => a.vessel.principalId)
    ]);
    for (const pid of owners) {
      if (accessibleSet.has(pid)) addToSetMap(criticalDocsByOwner, pid, doc.id);
    }
  }

  return allPartners.map((p) => {
    const base = {
      id: p.id,
      code: p.code,
      name: p.name,
      country: p.country,
      vesselCount: p.vessels.length,
      vesselTypes: [...new Set(p.vessels.map((v) => v.vesselType))]
    };

    if (!accessibleSet.has(p.id)) {
      return { ...base, hasAccess: false, picName: null, stats: null };
    }

    return {
      ...base,
      hasAccess: true,
      picName: p.picName,
      stats: {
        vesselCount: p.vessels.length,
        onboardCrewCount: onboardCrew.get(p.id)?.size || 0,
        plannedSignOnCount: signOnCrew.get(p.id)?.size || 0,
        incompleteGateCount: incompleteGate.get(p.id) || 0,
        pendingVerifications: pendingSubMap.get(p.id) || 0,
        expiringAlertsCount: criticalDocsByOwner.get(p.id)?.size || 0
      }
    };
  });
}
