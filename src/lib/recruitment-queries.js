import { prisma } from "./db.js";
import { SHIP_OWNER_STAGES } from "./recruitment-stages.js";
import {
  CANDIDATE_LIST_SELECT,
  allowedPrincipalIds,
  buildCandidateWhere,
  canUsePrincipal,
  evaluateCandidateDocuments
} from "./recruitment.js";

/** Ship Owners shown in the Recruitment navigation (dynamic from Ship Owner master data). */
export async function listRecruitmentShipOwners(session) {
  const ids = allowedPrincipalIds(session);
  return prisma.principal.findMany({
    where: { tenantId: session.tenantId, isActive: true, ...(ids === null ? {} : { id: { in: ids } }) },
    orderBy: { name: "asc" },
    select: { id: true, code: true, name: true }
  });
}

function dateRange(from, to) {
  const r = {};
  if (from) {
    const d = new Date(from);
    if (!Number.isNaN(d.getTime())) r.gte = d;
  }
  if (to) {
    const d = new Date(to);
    if (!Number.isNaN(d.getTime())) {
      d.setHours(23, 59, 59, 999);
      r.lte = d;
    }
  }
  return Object.keys(r).length ? r : null;
}

/** Shared filters: search (name / Candidate ID / phone), position, nationality, registration date. */
function commonFilters(f) {
  const and = [];
  const q = String(f.search || "").trim();
  if (q) {
    and.push({
      OR: [{ candidateCode: { contains: q } }, { fullName: { contains: q } }, { phone: { contains: q } }]
    });
  }
  if (f.rankId) and.push({ OR: [{ rankId: f.rankId }, { recommendedRankId: f.rankId }] });
  if (f.nationality) and.push({ nationality: f.nationality });
  const range = dateRange(f.from, f.to);
  if (range) and.push({ createdAt: range });
  return and;
}

/**
 * view: "database" (stage 1), "screened" (stage 2) or "shipowner" (stage 3+, needs principalId).
 */
export async function listCandidates(session, view, f = {}) {
  const and = [{ tenantId: session.tenantId }, buildCandidateWhere(session), ...commonFilters(f)];

  if (view === "database") {
    if (f.status === "REJECTED") and.push({ stage: "REJECTED", rejectedAtStage: "REGISTERED" });
    else if (f.status) and.push({ stage: "REGISTERED", applicationStatus: f.status });
    else and.push({ stage: "REGISTERED" });
  } else if (view === "screened") {
    and.push({ stage: "SCREENED" });
    if (f.status) and.push({ internalInterviewResult: f.status });
  } else if (view === "shipowner") {
    if (!f.principalId || !canUsePrincipal(session, f.principalId)) return [];
    if (f.status === "TRANSFERRED") and.push({ stage: "TRANSFERRED", confirmedPrincipalId: f.principalId });
    else if (f.status === "REJECTED") and.push({ stage: "REJECTED", rejectedAtStage: { in: SHIP_OWNER_STAGES }, proposedPrincipalId: f.principalId });
    else {
      and.push({ stage: { in: SHIP_OWNER_STAGES }, proposedPrincipalId: f.principalId });
      if (f.status) and.push({ shipOwnerInterviewResult: f.status });
    }
  } else {
    if (f.stage) and.push({ stage: f.stage });
    if (f.principalId) and.push({ OR: [{ proposedPrincipalId: f.principalId }, { confirmedPrincipalId: f.principalId }] });
  }

  const rows = await prisma.candidate.findMany({
    where: { AND: and },
    orderBy: { updatedAt: "desc" },
    take: 500,
    select: {
      ...CANDIDATE_LIST_SELECT,
      tenantId: true,
      confirmedPrincipalId: true,
      // Crew ID is only exposed after transfer.
      crew: view === "shipowner" && f.status === "TRANSFERRED" ? { select: { crewCode: true } } : false
    }
  });

  if (view === "shipowner") {
    // Live document progress for the Ship Owner table.
    for (const r of rows) {
      if (SHIP_OWNER_STAGES.includes(r.stage)) {
        const d = await evaluateCandidateDocuments(prisma, r);
        r.documentProgress = { verified: d.verifiedCount, required: d.requiredCount, done: d.verified };
      }
    }
  }
  return rows.map(({ tenantId, ...rest }) => rest);
}

/** Recruitment overview statistics (real counts, filterable). */
export async function recruitmentOverview(session, f = {}) {
  const and = [{ tenantId: session.tenantId }, buildCandidateWhere(session), ...commonFilters(f)];
  if (f.principalId) and.push({ OR: [{ proposedPrincipalId: f.principalId }, { confirmedPrincipalId: f.principalId }] });
  if (f.stage) and.push({ stage: f.stage });
  const where = { AND: and };
  const count = (extra) => prisma.candidate.count({ where: { AND: [...and, extra] } });

  const [total, pendingScreening, screened, internalPassed, submitted, soPassed, pendingDocs, ready, transferred, rejected, byStage, byOwner] =
    await Promise.all([
      prisma.candidate.count({ where }),
      count({ stage: "REGISTERED" }),
      count({ stage: "SCREENED" }),
      count({ internalInterviewResult: "PASSED" }),
      count({
        OR: [
          { shipOwnerInterviewResult: { in: ["SUBMITTED", "INTERVIEW_SCHEDULED", "PENDING_DECISION", "PASSED", "REJECTED", "ON_HOLD"] } },
          { stage: { in: ["DOCUMENT_VERIFICATION", "READY_FOR_TRANSFER", "TRANSFERRED"] } }
        ]
      }),
      count({ shipOwnerInterviewResult: "PASSED" }),
      count({ stage: "DOCUMENT_VERIFICATION" }),
      count({ stage: "READY_FOR_TRANSFER" }),
      count({ stage: "TRANSFERRED" }),
      count({ stage: "REJECTED" }),
      prisma.candidate.groupBy({ by: ["stage"], where, _count: { _all: true } }),
      prisma.candidate.groupBy({ by: ["proposedPrincipalId"], where, _count: { _all: true } })
    ]);

  return {
    stats: { total, pendingScreening, screened, internalPassed, submitted, soPassed, pendingDocs, ready, transferred, rejected },
    byStage: Object.fromEntries(byStage.map((r) => [r.stage, r._count._all])),
    byOwner: Object.fromEntries(byOwner.map((r) => [r.proposedPrincipalId || "UNASSIGNED", r._count._all]))
  };
}

/** Distinct nationalities for the filter dropdown. */
export async function candidateNationalities(session) {
  const rows = await prisma.candidate.findMany({
    where: { AND: [{ tenantId: session.tenantId }, buildCandidateWhere(session), { nationality: { not: null } }] },
    distinct: ["nationality"],
    select: { nationality: true },
    orderBy: { nationality: "asc" }
  });
  return rows.map((r) => r.nationality);
}
