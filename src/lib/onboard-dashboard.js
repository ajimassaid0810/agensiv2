import { prisma } from "@/lib/db";
import { calculateExpiryStatus } from "@/lib/expiry";
import { buildAssignmentWhere } from "@/lib/partner-scope";

/**
 * Data for the Ship Owner onboard dashboard, scoped to the active workspace with the
 * same rules as Crew Operations (assignments on the Ship Owner's vessels).
 *
 * Definitions (existing assignment lifecycle: PLANNED → READY_TO_SIGN_ON → ONBOARD → SIGNED_OFF / CANCELLED):
 * - Currently onboard   : distinct crew with an assignment in status ONBOARD (signed-off crew are excluded).
 * - Onboarded this month: distinct crew whose actualSignOnDate (set when an assignment moves to ONBOARD)
 *                         falls in the current calendar month, excluding cancelled assignments.
 * - Medical / Visa status: worst live expiry status of the crew's current documents in that category
 *                         (MEDICAL / VISA_TRAVEL), using the tenant thresholds; NOT_AVAILABLE when none.
 *                         A pending document submission for that category is reported alongside.
 */

const PENDING_SUBMISSION = ["PENDING_REVIEW", "PENDING_OCR"];
const SEVERITY = ["EXPIRED", "CRITICAL", "WARNING", "SAFE", "NO_EXPIRY"];

function worstStatus(docs, opts) {
  if (docs.length === 0) return "NOT_AVAILABLE";
  let worst = null;
  for (const d of docs) {
    const { status } = calculateExpiryStatus(d.expiryDate, { ...opts, hasExpiry: d.documentType.hasExpiry });
    if (worst === null || SEVERITY.indexOf(status) < SEVERITY.indexOf(worst)) worst = status;
  }
  return worst;
}

export async function getOnboardDashboard(session) {
  const empty = { onboardCount: 0, onboardedThisMonth: 0, rows: [] };
  if (!session?.tenantId) return empty;
  const tenantId = session.tenantId;
  const scope = buildAssignmentWhere(session);

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const nextMonthStart = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const expiryOpts = {
    warningDays: session.tenant?.settings?.expiryWarningDays ?? 90,
    criticalDays: session.tenant?.settings?.expiryCriticalDays ?? 30,
    referenceDate: now
  };

  const [onboard, monthSignOns] = await Promise.all([
    prisma.assignment.findMany({
      where: { AND: [{ tenantId }, scope, { status: "ONBOARD" }] },
      orderBy: [{ actualSignOnDate: "desc" }, { plannedSignOnDate: "desc" }],
      select: {
        id: true,
        crewId: true,
        actualSignOnDate: true,
        plannedSignOnDate: true,
        embarkationPort: true,
        rank: { select: { code: true, name: true } },
        vessel: { select: { name: true } },
        crew: {
          select: {
            id: true,
            crewCode: true,
            fullName: true,
            documents: {
              where: { isCurrent: true, documentType: { category: { in: ["MEDICAL", "VISA_TRAVEL"] } } },
              select: { expiryDate: true, documentType: { select: { category: true, hasExpiry: true } } }
            }
          }
        }
      }
    }),
    prisma.assignment.findMany({
      where: {
        AND: [
          { tenantId },
          scope,
          { status: { not: "CANCELLED" } },
          { actualSignOnDate: { gte: monthStart, lt: nextMonthStart } }
        ]
      },
      select: { crewId: true }
    })
  ]);

  // Pending document submissions (existing verification statuses) for these crew
  const crewIds = [...new Set(onboard.map((a) => a.crewId))];
  const pending = crewIds.length
    ? await prisma.documentSubmission.findMany({
        where: { tenantId, matchedCrewId: { in: crewIds }, status: { in: PENDING_SUBMISSION } },
        select: {
          matchedCrewId: true,
          items: {
            where: { itemStatus: { not: "REPLACED" } },
            select: { documentType: { select: { category: true } } }
          }
        }
      })
    : [];
  const pendingByCrew = new Map();
  for (const s of pending) {
    const set = pendingByCrew.get(s.matchedCrewId) || new Set();
    for (const it of s.items) set.add(it.documentType.category);
    pendingByCrew.set(s.matchedCrewId, set);
  }

  // One row per onboard crew (if a crew has several ONBOARD assignments, keep the latest)
  const seen = new Set();
  const rows = [];
  for (const a of onboard) {
    if (seen.has(a.crewId)) continue;
    seen.add(a.crewId);
    const docs = a.crew.documents;
    const pendingCats = pendingByCrew.get(a.crewId) || new Set();
    rows.push({
      id: a.id,
      crewId: a.crew.id,
      crewCode: a.crew.crewCode,
      crewName: a.crew.fullName,
      signOnDate: a.actualSignOnDate ? a.actualSignOnDate.toISOString() : null,
      position: a.rank?.name || a.rank?.code || "",
      port: a.embarkationPort || "",
      vessel: a.vessel?.name || "",
      medicalStatus: worstStatus(docs.filter((d) => d.documentType.category === "MEDICAL"), expiryOpts),
      medicalPending: pendingCats.has("MEDICAL"),
      visaStatus: worstStatus(docs.filter((d) => d.documentType.category === "VISA_TRAVEL"), expiryOpts),
      visaPending: pendingCats.has("VISA_TRAVEL")
    });
  }

  return {
    onboardCount: rows.length,
    onboardedThisMonth: new Set(monthSignOns.map((a) => a.crewId)).size,
    monthLabel: now.toLocaleDateString("en-GB", { month: "long", year: "numeric" }),
    rows
  };
}
