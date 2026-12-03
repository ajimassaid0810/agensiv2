import { prisma } from "@/lib/db";
import { calculateExpiryStatus } from "@/lib/expiry";
import { getTargetPrincipalIds } from "@/lib/partner-scope";

/**
 * Data layer for the Ship Owner Crew Management module.
 *
 * Scope: crew "registered under" the active Ship Owner = crew linked to it (CrewPartnerLink)
 * or with an assignment on one of its vessels. Unlike the agency crew list, the shared
 * standby pool is NOT included, so other Ship Owners' crew never appear here.
 *
 * Service history = assignments on the Ship Owner's vessels. Assignments are never
 * re-pointed to another vessel; a vessel change is a new assignment, so history is kept.
 */

export { EMPLOYMENT_STATUS_LABEL, SERVICE_STATUS_LABEL, RELATIONSHIPS } from "@/lib/crew-management-filters";

/** Principal ids of the active workspace, or null for an unrestricted (all) scope. */
export function ownerIds(session) {
  return getTargetPrincipalIds(session);
}

export function buildOwnerCrewWhere(session) {
  const ids = ownerIds(session);
  if (ids === null) return {};
  return {
    OR: [
      { partnerLinks: { some: { principalId: { in: ids } } } },
      { assignments: { some: { vessel: { principalId: { in: ids } } } } }
    ]
  };
}

function vesselScope(session) {
  const ids = ownerIds(session);
  return ids === null ? {} : { principalId: { in: ids } };
}

const iso = (d) => (d ? new Date(d).toISOString() : null);

function splitName(crew) {
  if (crew.firstName || crew.lastName) return { first: crew.firstName || "", last: crew.lastName || "" };
  const parts = String(crew.fullName || "").trim().split(/\s+/);
  return { first: parts.length > 1 ? parts.slice(0, -1).join(" ") : parts[0] || "", last: parts.length > 1 ? parts.at(-1) : "" };
}

/* ------------------------------------------------------------------ Crew Database */

export async function getCrewDatabase(session) {
  if (!session?.tenantId) return [];
  const crews = await prisma.crewProfile.findMany({
    where: { AND: [{ tenantId: session.tenantId }, buildOwnerCrewWhere(session)] },
    orderBy: { crewCode: "asc" },
    select: {
      id: true,
      crewCode: true,
      fullName: true,
      firstName: true,
      lastName: true,
      nationality: true,
      birthDate: true,
      gender: true,
      passportNo: true,
      phone: true,
      email: true,
      operationalStatus: true,
      currentRank: { select: { id: true, code: true, name: true } },
      assignments: {
        where: { status: { in: ["ONBOARD", "READY_TO_SIGN_ON", "PLANNED"] }, vessel: vesselScope(session) },
        select: { status: true, plannedSignOnDate: true, vessel: { select: { id: true, name: true } } }
      }
    }
  });

  return crews.map((c) => {
    const onboard = c.assignments.find((a) => a.status === "ONBOARD");
    const { first, last } = splitName(c);
    return {
      id: c.id,
      crewCode: c.crewCode,
      firstName: first,
      lastName: last,
      fullName: c.fullName,
      rank: c.currentRank?.name || "",
      rankId: c.currentRank?.id || "",
      nationality: c.nationality || "",
      birthDate: iso(c.birthDate),
      gender: c.gender || "",
      passportNo: c.passportNo || "",
      phone: c.phone || "",
      email: c.email || "",
      employmentStatus: c.operationalStatus,
      currentVessel: onboard?.vessel?.name || ""
    };
  });
}

/* ------------------------------------------------------------------ Service History */

export async function getServiceHistory(session, { crewId } = {}) {
  if (!session?.tenantId) return [];
  const rows = await prisma.assignment.findMany({
    where: {
      tenantId: session.tenantId,
      vessel: vesselScope(session),
      ...(crewId ? { crewId } : {})
    },
    orderBy: [{ plannedSignOnDate: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      assignmentCode: true,
      status: true,
      plannedSignOnDate: true,
      actualSignOnDate: true,
      plannedSignOffDate: true,
      actualSignOffDate: true,
      embarkationPort: true,
      signOffPort: true,
      signOffReason: true,
      contractDurationMonths: true,
      crew: { select: { id: true, crewCode: true, fullName: true } },
      rank: { select: { name: true } },
      vessel: { select: { id: true, name: true, principal: { select: { name: true } } } }
    }
  });

  return rows
    .map((a) => {
      const signOn = a.actualSignOnDate || a.plannedSignOnDate;
      const signOff = a.actualSignOffDate || (a.status === "CANCELLED" ? null : a.plannedSignOffDate);
      return {
        id: a.id,
        assignmentCode: a.assignmentCode,
        crewId: a.crew.id,
        crewCode: a.crew.crewCode,
        crewName: a.crew.fullName,
        vessel: a.vessel.name,
        vesselId: a.vessel.id,
        shipOwner: a.vessel.principal.name,
        position: a.rank?.name || "",
        signOnDate: iso(signOn),
        signOnIsPlanned: !a.actualSignOnDate,
        signOffDate: iso(signOff),
        signOffIsPlanned: !a.actualSignOffDate,
        signOnPort: a.embarkationPort || "",
        signOffPort: a.signOffPort || "",
        contractPeriod: a.contractDurationMonths ? `${a.contractDurationMonths} months` : "",
        signOffReason: a.signOffReason || "",
        status: a.status
      };
    })
    .sort((x, y) => (y.signOnDate || "").localeCompare(x.signOnDate || ""));
}

/* ------------------------------------------------------------------ Family */

export async function getFamilyContacts(session, { crewId } = {}) {
  if (!session?.tenantId) return [];
  const rows = await prisma.crewFamilyContact.findMany({
    where: {
      tenantId: session.tenantId,
      ...(crewId ? { crewId } : {}),
      crew: buildOwnerCrewWhere(session)
    },
    orderBy: [{ crew: { crewCode: "asc" } }, { isNextOfKin: "desc" }, { fullName: "asc" }],
    include: { crew: { select: { id: true, crewCode: true, fullName: true } } }
  });
  return rows.map((f) => ({
    id: f.id,
    crewId: f.crew.id,
    crewCode: f.crew.crewCode,
    crewName: f.crew.fullName,
    fullName: f.fullName,
    relationship: f.relationship,
    phone: f.phone || "",
    email: f.email || "",
    address: f.address || "",
    isEmergencyContact: f.isEmergencyContact,
    isNextOfKin: f.isNextOfKin
  }));
}

/** Crew options (id, code, name) in scope, for pickers. */
export async function getCrewOptions(session) {
  if (!session?.tenantId) return [];
  return prisma.crewProfile.findMany({
    where: { AND: [{ tenantId: session.tenantId }, buildOwnerCrewWhere(session)] },
    orderBy: { fullName: "asc" },
    select: { id: true, crewCode: true, fullName: true }
  });
}

/** True when the crew belongs to the active Ship Owner scope. */
export async function crewInScope(session, crewId) {
  if (!crewId || !session?.tenantId) return null;
  return prisma.crewProfile.findFirst({
    where: { AND: [{ id: crewId }, { tenantId: session.tenantId }, buildOwnerCrewWhere(session)] },
    select: { id: true, crewCode: true, fullName: true }
  });
}

/* ------------------------------------------------------------------ Profile */

const DOC_GROUPS = [
  { key: "passport", label: "Passport", where: (d) => d.documentType.code === "PASSPORT" },
  { key: "seamanBook", label: "Seaman Book", where: (d) => d.documentType.code === "SEAMAN_BOOK" },
  { key: "visa", label: "Visa", where: (d) => d.documentType.category === "VISA_TRAVEL" },
  { key: "medical", label: "Medical Certificate", where: (d) => d.documentType.category === "MEDICAL" },
  { key: "training", label: "Training Certificates", where: (d) => ["CERTIFICATE_COP", "CERTIFICATE_COC"].includes(d.documentType.category) }
];
const SEVERITY = ["EXPIRED", "CRITICAL", "WARNING", "SAFE", "NO_EXPIRY"];

export async function getCrewProfile(session, crewId) {
  if (!session?.tenantId || !crewId) return null;
  const crew = await prisma.crewProfile.findFirst({
    where: { AND: [{ id: crewId }, { tenantId: session.tenantId }, buildOwnerCrewWhere(session)] },
    include: {
      currentRank: { select: { id: true, code: true, name: true, department: true } },
      documents: {
        where: { isCurrent: true },
        select: {
          id: true,
          docNumber: true,
          issueDate: true,
          expiryDate: true,
          documentType: { select: { code: true, name: true, category: true, hasExpiry: true } }
        }
      },
      assignments: {
        where: { vessel: vesselScope(session), status: { not: "CANCELLED" } },
        orderBy: { plannedSignOnDate: "desc" },
        select: {
          status: true,
          actualSignOnDate: true,
          plannedSignOnDate: true,
          embarkationPort: true,
          vessel: { select: { name: true } }
        }
      },
      _count: { select: { familyContacts: true } }
    }
  });
  if (!crew) return null;

  const opts = {
    warningDays: session.tenant?.settings?.expiryWarningDays ?? 90,
    criticalDays: session.tenant?.settings?.expiryCriticalDays ?? 30
  };
  const withStatus = crew.documents.map((d) => ({
    ...d,
    status: calculateExpiryStatus(d.expiryDate, { ...opts, hasExpiry: d.documentType.hasExpiry }).status
  }));
  const documentSummary = DOC_GROUPS.map((g) => {
    const docs = withStatus.filter(g.where);
    const worst = docs.reduce((w, d) => (w === null || SEVERITY.indexOf(d.status) < SEVERITY.indexOf(w) ? d.status : w), null);
    const nearest = docs.filter((d) => d.expiryDate).sort((a, b) => new Date(a.expiryDate) - new Date(b.expiryDate))[0];
    return {
      key: g.key,
      label: g.label,
      count: docs.length,
      status: worst || "NOT_AVAILABLE",
      docNumber: docs.length === 1 ? docs[0].docNumber : null,
      nearestExpiry: iso(nearest?.expiryDate)
    };
  });

  const passport = withStatus.find((d) => d.documentType.code === "PASSPORT");
  const seamanBook = withStatus.find((d) => d.documentType.code === "SEAMAN_BOOK");
  const current = crew.assignments.find((a) => a.status === "ONBOARD");
  const firstService = [...crew.assignments].reverse().find((a) => a.actualSignOnDate);
  const { first, last } = splitName(crew);

  return {
    id: crew.id,
    crewCode: crew.crewCode,
    photoStorageKey: crew.photoStorageKey,
    firstName: crew.firstName || "",
    lastName: crew.lastName || "",
    displayFirstName: first,
    displayLastName: last,
    fullName: crew.fullName,
    birthDate: iso(crew.birthDate),
    birthPlace: crew.birthPlace || "",
    gender: crew.gender || "",
    nationality: crew.nationality || "",
    maritalStatus: crew.maritalStatus || "",
    passportNo: crew.passportNo || passport?.docNumber || "",
    passportIssueDate: iso(passport?.issueDate),
    passportExpiryDate: iso(passport?.expiryDate),
    seamanBookNo: crew.seamanBookNo || seamanBook?.docNumber || "",
    seamanBookExpiryDate: iso(seamanBook?.expiryDate),
    nationalIdNo: crew.nationalIdNo || "",
    phone: crew.phone || "",
    email: crew.email || "",
    address: crew.address || "",
    city: crew.city || "",
    country: crew.country || "",
    employeeId: crew.employeeId || "",
    rankId: crew.currentRank?.id || "",
    rank: crew.currentRank?.name || "",
    department: crew.currentRank?.department || "",
    employmentStatus: crew.operationalStatus,
    // Joining date: explicit value, otherwise the first actual sign-on with this Ship Owner
    joiningDate: iso(crew.joiningDate),
    firstSignOnDate: iso(firstService?.actualSignOnDate),
    currentVessel: current?.vessel?.name || "",
    currentSignOnDate: iso(current?.actualSignOnDate),
    currentSignOnPort: current?.embarkationPort || "",
    serviceCount: crew.assignments.length,
    familyCount: crew._count.familyContacts,
    documentSummary
  };
}
