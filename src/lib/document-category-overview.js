import { prisma } from "@/lib/db";
import { calculateExpiryStatus, daysUntilDate } from "@/lib/expiry";
import { buildCrewWhere, buildVesselWhere } from "@/lib/partner-scope";

const ACTIVE_ASSIGNMENT_STATUSES = ["PLANNED", "READY_TO_SIGN_ON", "ONBOARD"];

export const STATUS_ORDER = ["MISSING", "EXPIRED", "CRITICAL", "NOT_VALID_FOR_CONTRACT", "WARNING", "SAFE", "NO_EXPIRY"];

/**
 * Per-crew status of documents in one document category (e.g. VISA_TRAVEL, MEDICAL),
 * scoped to the active Ship Owner workspace with the same rules as the crew database.
 *
 * Status is computed live from the expiry date with the tenant's thresholds.
 * NOT_VALID_FOR_CONTRACT flags a document that is still valid today but expires before
 * the planned sign-off date of the crew's active assignment.
 */
export async function getDocumentCategoryOverview(session, category) {
  if (!session?.tenantId) return { rows: [], summary: {}, documentTypes: [] };
  const tenantId = session.tenantId;
  const warningDays = session.tenant?.settings?.expiryWarningDays ?? 90;
  const criticalDays = session.tenant?.settings?.expiryCriticalDays ?? 30;
  const now = new Date();

  const [documentTypes, crews] = await Promise.all([
    prisma.documentType.findMany({
      where: { tenantId, category, isActive: true },
      select: { id: true, code: true, name: true, hasExpiry: true },
      orderBy: { name: "asc" }
    }),
    prisma.crewProfile.findMany({
      where: { AND: [{ tenantId }, buildCrewWhere(session)] },
      orderBy: { fullName: "asc" },
      select: {
        id: true,
        crewCode: true,
        fullName: true,
        operationalStatus: true,
        currentRank: { select: { code: true, name: true } },
        documents: {
          where: { isCurrent: true, documentType: { category } },
          select: {
            id: true,
            docNumber: true,
            issueDate: true,
            expiryDate: true,
            documentType: { select: { code: true, name: true, hasExpiry: true } }
          }
        },
        assignments: {
          where: { status: { in: ACTIVE_ASSIGNMENT_STATUSES }, vessel: buildVesselWhere(session) },
          orderBy: { plannedSignOnDate: "asc" },
          take: 1,
          select: {
            status: true,
            plannedSignOnDate: true,
            plannedSignOffDate: true,
            vessel: { select: { name: true } }
          }
        }
      }
    })
  ]);

  const rows = [];
  for (const crew of crews) {
    const assignment = crew.assignments[0] || null;
    const base = {
      crewId: crew.id,
      crewCode: crew.crewCode,
      crewName: crew.fullName,
      rank: crew.currentRank?.code || "-",
      operationalStatus: crew.operationalStatus,
      vessel: assignment?.vessel?.name || null,
      assignmentStatus: assignment?.status || null,
      plannedSignOn: assignment?.plannedSignOnDate || null,
      plannedSignOff: assignment?.plannedSignOffDate || null
    };

    if (crew.documents.length === 0) {
      rows.push({ ...base, key: `${crew.id}-missing`, documentName: null, status: "MISSING" });
      continue;
    }

    for (const doc of crew.documents) {
      let { status } = calculateExpiryStatus(doc.expiryDate, {
        hasExpiry: doc.documentType.hasExpiry,
        warningDays,
        criticalDays,
        referenceDate: now
      });
      if (
        ["SAFE", "WARNING"].includes(status) &&
        doc.expiryDate &&
        assignment?.plannedSignOffDate &&
        assignment.status !== "ONBOARD" &&
        new Date(doc.expiryDate) < new Date(assignment.plannedSignOffDate)
      ) {
        status = "NOT_VALID_FOR_CONTRACT";
      }
      rows.push({
        ...base,
        key: doc.id,
        documentName: doc.documentType.name,
        docNumber: doc.docNumber,
        issueDate: doc.issueDate,
        expiryDate: doc.expiryDate,
        daysRemaining: doc.expiryDate ? daysUntilDate(doc.expiryDate, now) : null,
        status
      });
    }
  }

  rows.sort(
    (a, b) =>
      STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) ||
      (a.daysRemaining ?? 99999) - (b.daysRemaining ?? 99999) ||
      a.crewName.localeCompare(b.crewName)
  );

  const summary = Object.fromEntries(STATUS_ORDER.map((s) => [s, 0]));
  for (const r of rows) summary[r.status] += 1;

  return { rows, summary, documentTypes, criticalDays, warningDays };
}
