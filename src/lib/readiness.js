import crypto from "node:crypto";
import { prisma } from "./db.js";
import { daysUntilDate } from "./expiry.js";
import { buildMatrixScopeKey } from "./master-constants.js";

export function generateAssignmentCode() {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}`;
  const rand = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `ASG-${ym}-${rand}`;
}

export async function resolveMatrixRules(db, { tenantId, principalId, vesselType, rankId }) {
  const scopes = [
    buildMatrixScopeKey(principalId, vesselType),
    buildMatrixScopeKey(null, vesselType),
    buildMatrixScopeKey(null, null)
  ];

  for (const scopeKey of scopes) {
    const rules = await db.documentMatrix.findMany({
      where: { tenantId, scopeKey, rankId },
      include: { documentType: true },
      orderBy: [{ isMandatory: "desc" }, { documentType: { name: "asc" } }]
    });
    if (rules.length > 0) {
      return { scopeKeyUsed: scopeKey, rules };
    }
  }

  return { scopeKeyUsed: null, rules: [] };
}

/**
 * Evaluate a Crew's active documents against the resolved DocumentMatrix at `plannedSignOnDate`.
 */
export async function evaluateAssignmentReadiness(db, assignmentId) {
  const assignment = await db.assignment.findUnique({
    where: { id: assignmentId },
    include: {
      vessel: { select: { principalId: true, vesselType: true } },
      crew: {
        include: {
          documents: {
            where: { isCurrent: true },
            include: { documentType: true }
          }
        }
      }
    }
  });

  if (!assignment) return null;

  const { scopeKeyUsed, rules } = await resolveMatrixRules(db, {
    tenantId: assignment.tenantId,
    principalId: assignment.vessel.principalId,
    vesselType: assignment.vessel.vesselType,
    rankId: assignment.rankId
  });

  const docByTypeId = new Map(assignment.crew.documents.map((d) => [d.documentTypeId, d]));
  const signOnDate = new Date(assignment.plannedSignOnDate);

  const snapshot = [];
  let mandatoryTotal = 0;
  let mandatoryValid = 0;
  let hasOptionalWarning = false;

  for (const rule of rules) {
    const crewDoc = docByTypeId.get(rule.documentTypeId) || null;
    const hasExpiry = rule.documentType.hasExpiry;
    let itemStatus = "VALID";
    let daysAtSignOn = null;

    if (!crewDoc) {
      itemStatus = "MISSING";
    } else if (["REJECTED", "SUSPECT_MISMATCH"].includes(crewDoc.authenticityStatus)) {
      itemStatus = "UNVERIFIED_REJECTED";
    } else if (hasExpiry) {
      if (!crewDoc.expiryDate) {
        itemStatus = "EXPIRED";
      } else {
        daysAtSignOn = daysUntilDate(crewDoc.expiryDate, signOnDate);
        if (daysAtSignOn <= 0) {
          itemStatus = "EXPIRED";
        } else if (daysAtSignOn < rule.minValidityDays) {
          itemStatus = "INSUFFICIENT_VALIDITY";
        }
      }
    }

    if (rule.isMandatory) {
      mandatoryTotal += 1;
      if (itemStatus === "VALID") mandatoryValid += 1;
    } else if (itemStatus !== "VALID") {
      hasOptionalWarning = true;
    }

    snapshot.push({
      documentTypeId: rule.documentTypeId,
      documentCode: rule.documentType.code,
      documentName: rule.documentType.name,
      isMandatory: rule.isMandatory,
      minValidityDays: hasExpiry ? rule.minValidityDays : 0,
      status: itemStatus,
      daysAtSignOn,
      crewDocumentId: crewDoc?.id || null,
      docNumber: crewDoc?.docNumber || null,
      expiryDate: crewDoc?.expiryDate ? crewDoc.expiryDate.toISOString() : null
    });
  }

  const scorePct =
    mandatoryTotal === 0 ? 100 : Math.round((mandatoryValid / mandatoryTotal) * 100);

  let nextReadinessStatus = "READY";
  if (mandatoryTotal > 0 && mandatoryValid < mandatoryTotal) {
    nextReadinessStatus =
      assignment.readinessStatus === "OVERRIDDEN" ? "OVERRIDDEN" : "INCOMPLETE";
  } else if (hasOptionalWarning) {
    nextReadinessStatus = "WARNING";
  }

  return db.assignment.update({
    where: { id: assignment.id },
    data: {
      readinessStatus: nextReadinessStatus,
      readinessScorePct: scorePct,
      readinessSnapshotJson: JSON.stringify(snapshot)
    }
  });
}

/**
 * Automatically re-evaluate planned assignments when a crew receives newly verified documents.
 */
export async function recheckPlannedAssignmentsForCrew(db = prisma, tenantId, crewId) {
  const assignments = await db.assignment.findMany({
    where: {
      tenantId,
      crewId,
      status: { in: ["PLANNED", "READY_TO_SIGN_ON"] }
    },
    select: { id: true }
  });

  for (const a of assignments) {
    await evaluateAssignmentReadiness(db, a.id);
  }
}

