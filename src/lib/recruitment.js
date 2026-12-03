/**
 * BringAs Recruitment pipeline (server side).
 *
 * One Candidate row per application moves through the stages; it is never duplicated.
 * Identity rules:
 *  - Candidate ID (candidateCode) is generated at registration and never changes.
 *  - A Crew ID is reserved only at the Crew ID assignment step (after the Ship Owner interview
 *    passed and every required document is verified), checked against the whole Crew
 *    Database so it is never duplicated. Returning crew keep their existing Crew ID.
 *  - The CrewProfile is created/linked only by transferCandidateToShipOwner(), in one
 *    transaction, which also opens a Crew Scheduling record for the Ship Owner.
 */
import { calculateExpiryStatus } from "./expiry.js";
import { hasPermission } from "./rbac.js";
import { resolveMatrixRules } from "./readiness.js";
import { normalizeIndonesianPhone } from "./submission-helpers.js";
import { promoteApprovedItemsToCrewDocs } from "./verifications.js";
import { TERMINAL_STAGES } from "./recruitment-stages.js";

export class StageError extends Error {
  constructor(message, status = 409) {
    super(message);
    this.status = status;
  }
}

/* ------------------------------------------------------------------ */
/* Identifiers                                                         */
/* ------------------------------------------------------------------ */

/** Candidate ID: CAN-YYYY-00001, sequential per tenant per year. */
export async function generateCandidateCode(tx, tenantId, now = new Date()) {
  const prefix = `CAN-${now.getFullYear()}-`;
  const last = await tx.candidate.findFirst({
    where: { tenantId, candidateCode: { startsWith: prefix } },
    orderBy: { candidateCode: "desc" },
    select: { candidateCode: true }
  });
  let seq = last ? Number(last.candidateCode.slice(prefix.length)) + 1 : 1;
  if (!Number.isFinite(seq) || seq < 1) seq = 1;
  while (true) {
    const code = `${prefix}${String(seq).padStart(5, "0")}`;
    const exists = await tx.candidate.findUnique({
      where: { tenantId_candidateCode: { tenantId, candidateCode: code } },
      select: { id: true }
    });
    if (!exists) return code;
    seq += 1;
  }
}

/** Is this Crew ID free in the Crew Database and not reserved by another candidate? */
export async function isCrewCodeAvailable(tx, tenantId, crewCode, exceptCandidateId = null) {
  const [crew, reserved] = await Promise.all([
    tx.crewProfile.findUnique({ where: { tenantId_crewCode: { tenantId, crewCode } }, select: { id: true } }),
    tx.candidate.findFirst({
      where: { tenantId, reservedCrewCode: crewCode, ...(exceptCandidateId ? { id: { not: exceptCandidateId } } : {}) },
      select: { candidateCode: true }
    })
  ]);
  if (crew) return { ok: false, reason: `Crew ID ${crewCode} already exists in the Crew Database.` };
  if (reserved) return { ok: false, reason: `Crew ID ${crewCode} is already reserved for candidate ${reserved.candidateCode}.` };
  return { ok: true };
}

/** Next free Crew ID using the tenant's prefix, skipping existing and reserved codes. */
export async function suggestNextCrewCode(tx, tenantId) {
  const settings = await tx.tenantSetting.findUnique({ where: { tenantId }, select: { crewCodePrefix: true } });
  const prefix =
    String(settings?.crewCodePrefix || "CRW")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 8) || "CRW";
  let seq = (await tx.crewProfile.count({ where: { tenantId } })) + 1;
  while (true) {
    const code = `${prefix}-${String(seq).padStart(4, "0")}`;
    if ((await isCrewCodeAvailable(tx, tenantId, code)).ok) return code;
    seq += 1;
  }
}

function cleanDocNo(v) {
  const s = v ? String(v).trim().toUpperCase() : "";
  return s || null;
}
function cleanStr(v, max = 300) {
  const s = v === undefined || v === null ? "" : String(v).trim();
  return s ? s.slice(0, max) : null;
}
function parseDate(v) {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Normalise registration / edit input into Candidate columns. */
export function candidateDataFromInput(body, { partial = false } = {}) {
  const data = {};
  const has = (k) => body[k] !== undefined;
  const set = (k, v) => {
    if (!partial || has(k)) data[k] = v;
  };
  set("firstName", cleanStr(body.firstName, 80));
  set("lastName", cleanStr(body.lastName, 80));
  if (!partial || has("fullName") || has("firstName") || has("lastName")) {
    const full =
      cleanStr(body.fullName, 160) || [cleanStr(body.firstName), cleanStr(body.lastName)].filter(Boolean).join(" ");
    if (full) data.fullName = full;
  }
  set("birthDate", parseDate(body.birthDate));
  set("gender", ["MALE", "FEMALE"].includes(body.gender) ? body.gender : null);
  set("nationality", cleanStr(body.nationality, 60));
  if (!partial || has("phone")) data.phone = normalizeIndonesianPhone(body.phone);
  if (!partial || has("whatsapp")) data.whatsapp = body.whatsapp ? normalizeIndonesianPhone(body.whatsapp) : null;
  set("email", cleanStr(body.email, 160)?.toLowerCase() || null);
  set("rankId", cleanStr(body.rankId, 40));
  set("previousVesselExperience", cleanStr(body.previousVesselExperience, 1000));
  set("seaServiceExperience", cleanStr(body.seaServiceExperience, 1000));
  if (!partial || has("seaServiceMonths")) {
    const n = Number(body.seaServiceMonths);
    data.seaServiceMonths =
      body.seaServiceMonths === "" || body.seaServiceMonths == null || !Number.isFinite(n) ? null : Math.max(0, Math.round(n));
  }
  set("passportNo", cleanDocNo(body.passportNo));
  set("seamanBookNo", cleanDocNo(body.seamanBookNo));
  if (has("applicationSource") || !partial) {
    const src = cleanStr(body.applicationSource, 40);
    if (src) data.applicationSource = src.toUpperCase();
  }
  return data;
}

/**
 * Register (or re-use) the candidate for an application. A person with an application in
 * progress keeps the same Candidate ID; a new application after a closed one gets a new
 * Candidate ID and is linked to the existing Crew ID at Crew ID assignment if they return.
 */
export async function registerCandidate(tx, { tenantId, input, proposedPrincipalId, actorUserId, source }) {
  const data = candidateDataFromInput(input);
  if (!data.fullName || !data.phone) throw new StageError("Full name and phone number are required.", 400);

  const identity = [{ phone: data.phone }];
  if (data.passportNo) identity.push({ passportNo: data.passportNo });
  if (data.seamanBookNo) identity.push({ seamanBookNo: data.seamanBookNo });

  const open = await tx.candidate.findFirst({
    where: { tenantId, stage: { notIn: TERMINAL_STAGES }, OR: identity },
    orderBy: { createdAt: "desc" }
  });
  if (open) {
    const patch = {};
    for (const [k, v] of Object.entries(data)) {
      if (v !== null && v !== undefined && (open[k] === null || open[k] === undefined)) patch[k] = v;
    }
    if (!open.proposedPrincipalId && proposedPrincipalId) patch.proposedPrincipalId = proposedPrincipalId;
    const candidate = Object.keys(patch).length ? await tx.candidate.update({ where: { id: open.id }, data: patch }) : open;
    return { candidate, created: false };
  }

  const candidateCode = await generateCandidateCode(tx, tenantId);
  const candidate = await tx.candidate.create({
    data: {
      ...data,
      tenantId,
      candidateCode,
      proposedPrincipalId: proposedPrincipalId || null,
      stage: "REGISTERED",
      applicationStatus: "NEW_APPLICATION"
    }
  });
  await tx.candidateRecord.create({
    data: {
      tenantId,
      candidateId: candidate.id,
      recordType: "REGISTRATION",
      result: "INFO",
      notes: `Candidate registered via ${source || "manual entry"}. Candidate ID ${candidateCode} generated.`,
      toStage: "REGISTERED",
      actorUserId: actorUserId || null
    }
  });
  return { candidate, created: true };
}

/* ------------------------------------------------------------------ */
/* Scope (central recruitment: not tied to the active workspace)       */
/* ------------------------------------------------------------------ */

/** null = every Ship Owner; otherwise the Ship Owner ids this user may work with. */
export function allowedPrincipalIds(session) {
  if (session?.user?.isPlatformSuperadmin || session?.allowedPrincipalIds === "ALL") return null;
  return Array.isArray(session?.allowedPrincipalIds) ? session.allowedPrincipalIds : [];
}

export function buildCandidateWhere(session) {
  const ids = allowedPrincipalIds(session);
  if (ids === null) return {};
  const conditions = [{ proposedPrincipalId: { in: ids } }, { confirmedPrincipalId: { in: ids } }];
  // Unassigned candidates (no Ship Owner yet) belong to the central recruitment team.
  if (hasPermission(session, "recruitment:manage") || hasPermission(session, "verification:view_unassigned")) {
    conditions.push({ proposedPrincipalId: null });
  }
  return { OR: conditions };
}

export function canUsePrincipal(session, principalId) {
  const ids = allowedPrincipalIds(session);
  return ids === null || ids.includes(principalId);
}

export const CANDIDATE_LIST_SELECT = {
  id: true,
  candidateCode: true,
  fullName: true,
  firstName: true,
  lastName: true,
  phone: true,
  whatsapp: true,
  email: true,
  nationality: true,
  gender: true,
  birthDate: true,
  passportNo: true,
  seamanBookNo: true,
  applicationSource: true,
  previousVesselExperience: true,
  seaServiceExperience: true,
  seaServiceMonths: true,
  stage: true,
  applicationStatus: true,
  screeningResult: true,
  screeningDate: true,
  internalInterviewResult: true,
  internalInterviewDate: true,
  shipOwnerInterviewResult: true,
  shipOwnerInterviewDate: true,
  documentsStatus: true,
  finalApprovalStatus: true,
  rejectedReason: true,
  createdAt: true,
  updatedAt: true,
  rankId: true,
  proposedPrincipalId: true,
  proposedVesselId: true,
  recommendedRankId: true,
  rank: { select: { id: true, code: true, name: true } },
  recommendedRank: { select: { id: true, name: true } },
  proposedPrincipal: { select: { id: true, name: true } },
  proposedVessel: { select: { id: true, name: true } }
};

/* ------------------------------------------------------------------ */
/* Documents: checklist per position + Ship Owner (Document Matrix)    */
/* ------------------------------------------------------------------ */

function itemDocStatus(item, expiryStatus) {
  if (!item) return "NOT_SUBMITTED";
  if (item.itemStatus === "NEEDS_REUPLOAD" || !item.storageKey) return "RE_UPLOAD_REQUIRED";
  if (item.itemStatus === "REJECTED") return "INCOMPLETE";
  if (expiryStatus === "EXPIRED") return "EXPIRED";
  if (item.itemStatus === "APPROVED") return "VERIFIED";
  if (item.submission?.status === "PENDING_OCR") return "SUBMITTED";
  return "UNDER_VERIFICATION";
}

export async function evaluateCandidateDocuments(db, candidate) {
  const principalId = candidate.confirmedPrincipalId || candidate.proposedPrincipalId || null;
  const rankId = candidate.recommendedRankId || candidate.rankId || null;
  const [settings, vessel] = await Promise.all([
    db.tenantSetting.findUnique({ where: { tenantId: candidate.tenantId } }),
    candidate.proposedVesselId
      ? db.vessel.findUnique({ where: { id: candidate.proposedVesselId }, select: { vesselType: true } })
      : null
  ]);

  // Newest first; REPLACED items are superseded uploads and are ignored.
  const items = await db.submissionItem.findMany({
    where: { submission: { candidateId: candidate.id, tenantId: candidate.tenantId }, itemStatus: { not: "REPLACED" } },
    include: { documentType: true, submission: { select: { id: true, submissionCode: true, status: true } } },
    orderBy: { createdAt: "desc" }
  });
  const latestByType = new Map();
  for (const it of items) if (!latestByType.has(it.documentTypeId)) latestByType.set(it.documentTypeId, it);

  const { rules, scopeKeyUsed } = rankId
    ? await resolveMatrixRules(db, {
        tenantId: candidate.tenantId,
        principalId,
        vesselType: vessel?.vesselType || null,
        rankId
      })
    : { rules: [], scopeKeyUsed: null };

  const expiryOf = (it) =>
    it?.storageKey
      ? calculateExpiryStatus(it.detectedExpiryDate, {
          hasExpiry: it.documentType?.hasExpiry ?? true,
          warningDays: settings?.expiryWarningDays ?? 90,
          criticalDays: settings?.expiryCriticalDays ?? 30
        }).status
      : null;

  const row = (documentType, isMandatory, it) => {
    const expiry = expiryOf(it);
    return {
      documentTypeId: documentType.id,
      documentType: documentType.name,
      category: documentType.category,
      isMandatory,
      status: itemDocStatus(it, expiry),
      item: it || null,
      expiryStatus: expiry
    };
  };

  const checklist = rules.map((r) => row(r.documentType, r.isMandatory, latestByType.get(r.documentTypeId)));
  const inChecklist = new Set(rules.map((r) => r.documentTypeId));
  const additional = [...latestByType.values()]
    .filter((it) => !inChecklist.has(it.documentTypeId))
    .map((it) => row(it.documentType, rules.length === 0, it));

  // Without a configured checklist every uploaded document counts as required.
  const required = rules.length > 0 ? checklist.filter((c) => c.isMandatory) : additional;
  const verifiedCount = required.filter((c) => c.status === "VERIFIED").length;
  const outstanding = required.filter((c) => c.status !== "VERIFIED");

  return {
    items,
    checklist,
    additional,
    matrixFound: rules.length > 0,
    scopeKeyUsed,
    requiredCount: required.length,
    verifiedCount,
    outstanding,
    verified: required.length > 0 && outstanding.length === 0,
    approvedItems: [...checklist, ...additional].filter((c) => c.status === "VERIFIED").map((c) => c.item)
  };
}

/* ------------------------------------------------------------------ */
/* Returning crew / duplicate detection                                */
/* ------------------------------------------------------------------ */

export async function findExistingCrewForCandidate(db, candidate) {
  const passport = cleanDocNo(candidate.passportNo);
  const seamanBook = cleanDocNo(candidate.seamanBookNo);
  const phone = normalizeIndonesianPhone(candidate.phone);
  const email = candidate.email ? candidate.email.toLowerCase() : null;
  const or = [];
  if (passport) or.push({ passportNo: passport });
  if (seamanBook) or.push({ seamanBookNo: seamanBook });
  if (phone) or.push({ phone });
  if (email) or.push({ email });
  if (or.length === 0) return { exact: [], possible: [] };

  const crews = await db.crewProfile.findMany({
    where: { tenantId: candidate.tenantId, OR: or },
    select: {
      id: true,
      crewCode: true,
      fullName: true,
      phone: true,
      email: true,
      passportNo: true,
      seamanBookNo: true,
      partnerLinks: { select: { principal: { select: { name: true } } } }
    }
  });
  const exact = [];
  const possible = [];
  for (const c of crews) {
    const reasons = [];
    const samePassport = Boolean(passport) && cleanDocNo(c.passportNo) === passport;
    const sameBook = Boolean(seamanBook) && cleanDocNo(c.seamanBookNo) === seamanBook;
    if (samePassport) reasons.push("Same passport no.");
    if (sameBook) reasons.push("Same seaman book no.");
    if (phone && normalizeIndonesianPhone(c.phone) === phone) reasons.push("Same phone");
    if (email && c.email && c.email.toLowerCase() === email) reasons.push("Same email");
    const entry = {
      id: c.id,
      crewCode: c.crewCode,
      fullName: c.fullName,
      reasons,
      shipOwners: c.partnerLinks.map((l) => l.principal?.name).filter(Boolean)
    };
    (samePassport || sameBook ? exact : possible).push(entry);
  }
  return { exact, possible };
}

/* ------------------------------------------------------------------ */
/* Stage actions                                                       */
/* ------------------------------------------------------------------ */

export const ACTION_PERMISSIONS = {
  APPLICATION_STATUS: ["recruitment:manage"],
  SCREEN: ["recruitment:manage"],
  INTERNAL_INTERVIEW: ["recruitment:manage"],
  SET_SHIP_OWNER: ["recruitment:manage"],
  MOVE_TO_SHIP_OWNER: ["recruitment:manage"],
  SHIP_OWNER_STATUS: ["recruitment:manage", "recruitment:shipowner_decision"],
  SHIP_OWNER_DECISION: ["recruitment:shipowner_decision"],
  REJECT: ["recruitment:manage"]
};

const ACTIVE_BEFORE_TRANSFER = ["REGISTERED", "SCREENED", "SHIP_OWNER_POOL", "DOCUMENT_VERIFICATION", "READY_FOR_TRANSFER"];

/**
 * Validate one recruitment action and return { patch, record }. Pure: the caller validates
 * Ship Owner / vessel / rank ids against the database before calling.
 */
export function planStageAction(candidate, action, p) {
  const at = candidate.stage;
  if (TERMINAL_STAGES.includes(at)) {
    throw new StageError(`Candidate is already ${at.toLowerCase()}; no further recruitment steps are possible.`);
  }
  const need = (stages, what) => {
    if (!stages.includes(at)) {
      throw new StageError(`${what} is not possible while the candidate is in stage ${at.replace(/_/g, " ").toLowerCase()}.`);
    }
  };
  const notes = cleanStr(p.notes, 2000);
  const base = { recordType: action, notes, fromStage: at };
  const dateTime = (d, t) => parseDate(d && t ? `${d}T${t}` : d);

  switch (action) {
    case "APPLICATION_STATUS": {
      need(["REGISTERED"], "Changing the application status");
      if (!["NEW_APPLICATION", "PENDING_REVIEW", "UNDER_SCREENING"].includes(p.applicationStatus)) {
        throw new StageError("Invalid application status.", 400);
      }
      return {
        patch: { applicationStatus: p.applicationStatus },
        record: { ...base, result: p.applicationStatus, toStage: at }
      };
    }

    case "SCREEN": {
      need(["REGISTERED"], "Screening");
      if (p.result === "FAILED") {
        const reason = cleanStr(p.reason) || notes || "Did not pass initial screening";
        return {
          patch: {
            stage: "REJECTED",
            applicationStatus: "REJECTED",
            screeningResult: "FAILED",
            screeningDate: new Date(),
            rejectedReason: reason,
            rejectedAtStage: at
          },
          record: { ...base, recordType: "SCREENING", result: "FAILED", notes: reason, toStage: "REJECTED" }
        };
      }
      if (p.result !== "PASSED") throw new StageError("Screening result must be PASSED or FAILED.", 400);
      return {
        patch: {
          stage: "SCREENED",
          applicationStatus: "SHORTLISTED",
          screeningResult: "PASSED",
          screeningDate: new Date(),
          internalInterviewResult: "PENDING_INTERVIEW"
        },
        record: { ...base, recordType: "SCREENING", result: "PASSED", toStage: "SCREENED" }
      };
    }

    case "INTERNAL_INTERVIEW": {
      need(["SCREENED"], "Recording the internal interview");
      const status = p.result;
      if (!["PENDING_INTERVIEW", "INTERVIEW_SCHEDULED", "PASSED", "FAILED", "ON_HOLD"].includes(status)) {
        throw new StageError("Invalid interview result.", 400);
      }
      const when = dateTime(p.interviewDate, p.interviewTime);
      const details = {
        interviewType: cleanStr(p.interviewType, 40),
        technicalAssessment: cleanStr(p.technicalAssessment, 40),
        englishAssessment: cleanStr(p.englishAssessment, 40),
        experienceAssessment: cleanStr(p.experienceAssessment, 40),
        recommendedRankId: cleanStr(p.recommendedRankId, 40),
        remarks: cleanStr(p.remarks, 2000)
      };
      const patch = { internalInterviewResult: status };
      if (when) patch.internalInterviewDate = when;
      if (details.recommendedRankId) patch.recommendedRankId = details.recommendedRankId;
      if (p.proposedPrincipalId) patch.proposedPrincipalId = p.proposedPrincipalId;
      return {
        patch,
        record: {
          ...base,
          result: status,
          scheduledAt: when,
          interviewer: cleanStr(p.interviewerName, 120),
          principalId: patch.proposedPrincipalId ?? candidate.proposedPrincipalId ?? null,
          detailsJson: JSON.stringify(details),
          toStage: at
        }
      };
    }

    case "SET_SHIP_OWNER": {
      need(["SCREENED", "SHIP_OWNER_POOL", "DOCUMENT_VERIFICATION", "READY_FOR_TRANSFER"], "Changing the proposed Ship Owner");
      const principalId = p.proposedPrincipalId || null;
      if (!principalId) throw new StageError("Select a Ship Owner.", 400);
      const changed = principalId !== candidate.proposedPrincipalId;
      const patch = { proposedPrincipalId: principalId, proposedVesselId: p.proposedVesselId || null };
      let toStage = at;
      if (changed && at !== "SCREENED") {
        // Reassignment before transfer: the new Ship Owner reviews the candidate from the start.
        Object.assign(patch, {
          stage: "SHIP_OWNER_POOL",
          shipOwnerInterviewResult: "PENDING_SUBMISSION",
          shipOwnerInterviewDate: null,
          documentsStatus: "PENDING",
          finalApprovalStatus: "PENDING",
          confirmedPrincipalId: null,
          reservedCrewCode: null,
          reservedExistingCrewId: null,
          crewIdAssignedAt: null
        });
        toStage = "SHIP_OWNER_POOL";
      }
      return {
        patch,
        record: {
          ...base,
          recordType: "SHIP_OWNER_ASSIGNMENT",
          result: changed ? "REASSIGNED" : "INFO",
          principalId,
          detailsJson: JSON.stringify({ previousPrincipalId: candidate.proposedPrincipalId, proposedVesselId: patch.proposedVesselId }),
          toStage
        }
      };
    }

    case "MOVE_TO_SHIP_OWNER": {
      need(["SCREENED"], "Moving to the Ship Owner Candidate Database");
      if (candidate.internalInterviewResult !== "PASSED") throw new StageError("The internal interview must be passed first.");
      const principalId = p.proposedPrincipalId || candidate.proposedPrincipalId;
      if (!principalId) throw new StageError("Select the proposed Ship Owner first.", 400);
      return {
        patch: { stage: "SHIP_OWNER_POOL", proposedPrincipalId: principalId, shipOwnerInterviewResult: "PENDING_SUBMISSION" },
        record: { ...base, recordType: "STAGE_CHANGE", result: "PASSED", principalId, toStage: "SHIP_OWNER_POOL" }
      };
    }

    case "SHIP_OWNER_STATUS": {
      need(["SHIP_OWNER_POOL"], "Updating the Ship Owner interview status");
      if (!["PENDING_SUBMISSION", "SUBMITTED", "INTERVIEW_SCHEDULED", "ON_HOLD", "PENDING_DECISION"].includes(p.result)) {
        throw new StageError("Invalid Ship Owner interview status.", 400);
      }
      const when = dateTime(p.interviewDate, p.interviewTime);
      const patch = { shipOwnerInterviewResult: p.result };
      if (when) patch.shipOwnerInterviewDate = when;
      return {
        patch,
        record: {
          ...base,
          recordType: "SHIP_OWNER_INTERVIEW",
          result: p.result,
          scheduledAt: when,
          interviewer: cleanStr(p.interviewerName, 120),
          principalId: candidate.proposedPrincipalId,
          toStage: at
        }
      };
    }

    case "SHIP_OWNER_DECISION": {
      need(["SHIP_OWNER_POOL"], "Recording the Ship Owner decision");
      if (!candidate.proposedPrincipalId) throw new StageError("No Ship Owner assigned.", 400);
      if (candidate.internalInterviewResult !== "PASSED") throw new StageError("The internal interview must be passed first.");
      const r = p.result;
      if (!["PASSED", "REJECTED", "ON_HOLD", "PENDING_DECISION"].includes(r)) throw new StageError("Invalid decision.", 400);
      const rec = {
        ...base,
        recordType: "SHIP_OWNER_DECISION",
        result: r,
        principalId: candidate.proposedPrincipalId,
        interviewer: cleanStr(p.interviewerName, 120)
      };
      if (r === "REJECTED") {
        const reason = cleanStr(p.reason, 1000);
        if (!reason) throw new StageError("A rejection reason is required.", 400);
        return {
          patch: { stage: "REJECTED", shipOwnerInterviewResult: "REJECTED", rejectedReason: reason, rejectedAtStage: at },
          record: { ...rec, notes: [reason, notes].filter(Boolean).join(" | "), toStage: "REJECTED" }
        };
      }
      if (r === "PASSED") {
        return {
          patch: { stage: "DOCUMENT_VERIFICATION", shipOwnerInterviewResult: "PASSED" },
          record: { ...rec, toStage: "DOCUMENT_VERIFICATION" }
        };
      }
      return { patch: { shipOwnerInterviewResult: r }, record: { ...rec, toStage: at } };
    }

    case "REJECT": {
      need(ACTIVE_BEFORE_TRANSFER, "Rejecting");
      const reason = cleanStr(p.reason, 1000) || notes;
      if (!reason) throw new StageError("A rejection reason is required.", 400);
      return {
        patch: {
          stage: "REJECTED",
          rejectedReason: reason,
          rejectedAtStage: at,
          reservedCrewCode: null,
          reservedExistingCrewId: null,
          ...(at === "REGISTERED" ? { applicationStatus: "REJECTED" } : {})
        },
        record: { ...base, recordType: "REJECTION", result: "REJECTED", notes: reason, toStage: "REJECTED" }
      };
    }

    default:
      throw new StageError(`Unknown action '${action}'.`, 400);
  }
}

/* ------------------------------------------------------------------ */
/* Crew ID assignment                                                  */
/* ------------------------------------------------------------------ */

export function transferConditions(candidate, docEval) {
  return [
    { key: "internal", label: "Internal interview passed", ok: candidate.internalInterviewResult === "PASSED" },
    { key: "shipOwner", label: "Ship Owner interview passed", ok: candidate.shipOwnerInterviewResult === "PASSED" },
    {
      key: "documents",
      label: "Required documents verified",
      ok: docEval ? docEval.verified : candidate.documentsStatus === "VERIFIED"
    },
    {
      key: "crewId",
      label: "Crew ID assigned or confirmed",
      ok: Boolean(candidate.reservedCrewCode || candidate.reservedExistingCrewId)
    },
    { key: "target", label: "Target Ship Owner confirmed", ok: Boolean(candidate.confirmedPrincipalId) }
  ];
}

/**
 * Assign or confirm the Crew ID. Returning crew (same passport / seaman book) must use their
 * existing Crew ID; otherwise a new unique Crew ID is reserved (suggested or typed).
 */
export async function assignCrewId(tx, { candidate, crewCode, existingCrewId, actorUserId }) {
  if (!["DOCUMENT_VERIFICATION", "READY_FOR_TRANSFER"].includes(candidate.stage)) {
    throw new StageError("A Crew ID can only be assigned after the Ship Owner interview has passed.");
  }
  if (candidate.internalInterviewResult !== "PASSED" || candidate.shipOwnerInterviewResult !== "PASSED") {
    throw new StageError("Both the internal and the Ship Owner interview must be passed.");
  }
  if (!candidate.proposedPrincipalId) throw new StageError("No Ship Owner assigned.", 400);
  const docEval = await evaluateCandidateDocuments(tx, candidate);
  if (!docEval.verified) {
    throw new StageError(
      `All required documents must be verified first (${docEval.verifiedCount}/${docEval.requiredCount} verified).`
    );
  }

  const matches = await findExistingCrewForCandidate(tx, candidate);
  let code;
  let linkId = null;
  if (existingCrewId) {
    const match = [...matches.exact, ...matches.possible].find((m) => m.id === existingCrewId);
    if (!match) throw new StageError("Select one of the matching existing crew records.", 400);
    code = match.crewCode;
    linkId = match.id;
    const other = await tx.candidate.findFirst({
      where: {
        tenantId: candidate.tenantId,
        reservedExistingCrewId: linkId,
        stage: "READY_FOR_TRANSFER",
        id: { not: candidate.id }
      },
      select: { candidateCode: true }
    });
    if (other) throw new StageError(`Crew ID ${code} is already being transferred by candidate ${other.candidateCode}.`);
  } else {
    if (matches.exact.length > 0) {
      const m = matches.exact[0];
      throw new StageError(
        `This person already has a crew record: ${m.fullName} (${m.crewCode}). Confirm that existing Crew ID instead of creating a new one.`
      );
    }
    code = String(crewCode || "").trim().toUpperCase() || (await suggestNextCrewCode(tx, candidate.tenantId));
    if (!/^[A-Z0-9][A-Z0-9-]{2,29}$/.test(code)) {
      throw new StageError("Crew ID may contain letters, digits and '-' only (3-30 characters).", 400);
    }
    const avail = await isCrewCodeAvailable(tx, candidate.tenantId, code, candidate.id);
    if (!avail.ok) throw new StageError(avail.reason);
  }

  // New IDs go to reservedCrewCode (unique index guards duplicates); returning crew are
  // referenced by reservedExistingCrewId and keep their existing Crew ID.
  const updated = await tx.candidate.update({
    where: { id: candidate.id },
    data: {
      stage: "READY_FOR_TRANSFER",
      reservedCrewCode: linkId ? null : code,
      reservedExistingCrewId: linkId,
      crewIdAssignedAt: new Date(),
      crewIdAssignedById: actorUserId,
      documentsStatus: "VERIFIED",
      documentsVerifiedAt: candidate.documentsVerifiedAt || new Date(),
      finalApprovalStatus: "APPROVED",
      finalApprovedAt: new Date(),
      finalApprovedById: actorUserId,
      confirmedPrincipalId: candidate.proposedPrincipalId
    }
  });
  await tx.candidateRecord.create({
    data: {
      tenantId: candidate.tenantId,
      candidateId: candidate.id,
      recordType: "CREW_ID_ASSIGNMENT",
      result: "APPROVED",
      principalId: candidate.proposedPrincipalId,
      fromStage: candidate.stage,
      toStage: "READY_FOR_TRANSFER",
      actorUserId,
      notes: linkId ? `Returning crew: existing Crew ID ${code} confirmed.` : `Crew ID ${code} assigned.`,
      detailsJson: JSON.stringify({ crewCode: code, existingCrewId: linkId })
    }
  });
  return { candidate: updated, crewCode: code, linked: Boolean(linkId) };
}

/** Crew ID reserved for a candidate at Crew ID assignment (new or existing). */
export async function resolveCandidateCrewCode(db, candidate) {
  if (candidate.reservedCrewCode) return candidate.reservedCrewCode;
  if (candidate.reservedExistingCrewId) {
    const c = await db.crewProfile.findUnique({
      where: { id: candidate.reservedExistingCrewId },
      select: { crewCode: true }
    });
    return c?.crewCode || null;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Employment type (New Hire vs Rehire for THIS Ship Owner)            */
/* ------------------------------------------------------------------ */

export async function determineEmploymentType(db, { tenantId, crewId, principal }) {
  const [assignments, seaServices] = await Promise.all([
    db.assignment.count({
      where: {
        tenantId,
        crewId,
        vessel: { principalId: principal.id },
        OR: [{ status: { in: ["ONBOARD", "SIGNED_OFF"] } }, { actualSignOnDate: { not: null } }]
      }
    }),
    db.crewSeaService.findMany({ where: { tenantId, crewId }, select: { companyName: true } })
  ]);
  const name = principal.name.trim().toLowerCase();
  const servedBefore = seaServices.some((s) => (s.companyName || "").trim().toLowerCase() === name);
  return assignments > 0 || servedBefore ? "REHIRE" : "NEW_HIRE";
}

/* ------------------------------------------------------------------ */
/* Transfer to Ship Owner                                              */
/* ------------------------------------------------------------------ */

export async function transferCandidateToShipOwner(tx, { candidateId, tenantId, actorUserId }) {
  const candidate = await tx.candidate.findFirst({ where: { id: candidateId, tenantId } });
  if (!candidate) throw new StageError("Candidate not found.", 404);
  if (candidate.crewId || candidate.stage === "TRANSFERRED") throw new StageError("This candidate has already been transferred.");
  if (candidate.stage !== "READY_FOR_TRANSFER") throw new StageError("Assign or confirm the Crew ID before transferring.");

  const docEval = await evaluateCandidateDocuments(tx, candidate);
  const failing = transferConditions(candidate, docEval).filter((c) => !c.ok);
  if (failing.length) throw new StageError(`Transfer blocked: ${failing.map((c) => c.label).join("; ")}.`);

  const principal = await tx.principal.findFirst({
    where: { id: candidate.confirmedPrincipalId, tenantId, isActive: true },
    select: { id: true, name: true }
  });
  if (!principal) throw new StageError("The confirmed Ship Owner is not active.", 400);

  let crew;
  let linked = false;
  const rankId = candidate.recommendedRankId || candidate.rankId;
  if (candidate.reservedExistingCrewId) {
    crew = await tx.crewProfile.findFirst({ where: { id: candidate.reservedExistingCrewId, tenantId } });
    if (!crew) throw new StageError("The confirmed existing crew record no longer exists.", 409);
    linked = true;
    const patch = {};
    for (const k of ["passportNo", "seamanBookNo", "email", "gender", "nationality", "birthDate", "firstName", "lastName"]) {
      if (!crew[k] && candidate[k]) patch[k] = candidate[k];
    }
    if (rankId) patch.currentRankId = rankId;
    if (Object.keys(patch).length) crew = await tx.crewProfile.update({ where: { id: crew.id }, data: patch });
  } else {
    const avail = await isCrewCodeAvailable(tx, tenantId, candidate.reservedCrewCode, candidate.id);
    if (!avail.ok) throw new StageError(`${avail.reason} Re-assign the Crew ID.`);
    const matches = await findExistingCrewForCandidate(tx, candidate);
    if (matches.exact.length) {
      throw new StageError(
        `A crew record with the same passport/seaman book exists (${matches.exact[0].crewCode}). Confirm that Crew ID instead.`
      );
    }
    crew = await tx.crewProfile.create({
      data: {
        tenantId,
        crewCode: candidate.reservedCrewCode,
        fullName: candidate.fullName,
        firstName: candidate.firstName,
        lastName: candidate.lastName,
        gender: candidate.gender,
        nationality: candidate.nationality,
        birthDate: candidate.birthDate,
        phone: candidate.whatsapp || candidate.phone,
        email: candidate.email,
        currentRankId: rankId,
        passportNo: candidate.passportNo,
        seamanBookNo: candidate.seamanBookNo,
        joiningDate: new Date(),
        operationalStatus: "STANDBY",
        poolVisibility: "PARTNER_DEDICATED"
      }
    });
  }

  // Employment type is decided from service history before this transfer adds anything.
  const employmentType = await determineEmploymentType(tx, { tenantId, crewId: crew.id, principal });

  await tx.crewPartnerLink.upsert({
    where: { crewId_principalId: { crewId: crew.id, principalId: principal.id } },
    update: {},
    create: { tenantId, crewId: crew.id, principalId: principal.id, relationshipType: "PRIMARY" }
  });

  const settings = await tx.tenantSetting.findUnique({ where: { tenantId } });
  const promoted = await promoteApprovedItemsToCrewDocs(tx, {
    tenantId,
    crewId: crew.id,
    items: docEval.approvedItems,
    verifiedByUserId: actorUserId,
    tenantSettings: settings,
    replaceExistingSameType: true
  });
  await tx.documentSubmission.updateMany({
    where: { tenantId, candidateId: candidate.id },
    data: { resolvedCrewId: crew.id }
  });

  const schedule = await tx.crewSchedule.create({
    data: {
      tenantId,
      crewId: crew.id,
      principalId: principal.id,
      candidateId: candidate.id,
      rankId,
      vesselId: candidate.proposedVesselId,
      employmentType,
      status: "PENDING_SCHEDULING",
      remarks: `Transferred from recruitment (${candidate.candidateCode}).`
    }
  });

  const updated = await tx.candidate.update({
    where: { id: candidate.id },
    data: {
      crewId: crew.id,
      linkedToExistingCrew: linked,
      stage: "TRANSFERRED",
      transferredAt: new Date(),
      transferredById: actorUserId
    }
  });
  await tx.candidateRecord.create({
    data: {
      tenantId,
      candidateId: candidate.id,
      recordType: "TRANSFER",
      result: "APPROVED",
      principalId: principal.id,
      fromStage: "READY_FOR_TRANSFER",
      toStage: "TRANSFERRED",
      actorUserId,
      notes: `${candidate.candidateCode} transferred to ${principal.name} as Crew ID ${crew.crewCode} (${
        linked ? "existing crew record" : "new crew record"
      }, ${employmentType === "REHIRE" ? "Rehire" : "New Hire"}).`
    }
  });

  return { candidate: updated, crew, linked, principal, schedule, docsCount: promoted.createdDocs.length };
}
