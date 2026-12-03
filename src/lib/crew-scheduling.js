import { getTargetPrincipalIds } from "./partner-scope.js";
import { evaluateAssignmentReadiness, generateAssignmentCode } from "./readiness.js";

/** Scheduling is per Ship Owner workspace (active partner) to keep Ship Owners isolated. */
export function buildScheduleWhere(session) {
  const ids = getTargetPrincipalIds(session);
  return ids === null ? {} : { principalId: { in: ids } };
}

export const SCHEDULE_INCLUDE = {
  crew: { select: { id: true, crewCode: true, fullName: true, operationalStatus: true } },
  principal: { select: { id: true, name: true } },
  rank: { select: { id: true, name: true } },
  vessel: { select: { id: true, name: true } },
  candidate: { select: { id: true, candidateCode: true } },
  assignment: { select: { id: true, assignmentCode: true, status: true, readinessStatus: true, readinessScorePct: true } }
};

export class ScheduleError extends Error {
  constructor(message, status = 409) {
    super(message);
    this.status = status;
  }
}

function d(v) {
  if (!v) return null;
  const x = new Date(v);
  return Number.isNaN(x.getTime()) ? null : x;
}

function monthsBetween(a, b) {
  const m = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) + (b.getDate() >= a.getDate() ? 0 : -1);
  return Math.max(1, Math.min(24, m || 1));
}

/** Apply a scheduling action inside a transaction. Never marks the crew onboard. */
export async function applyScheduleAction(tx, { session, schedule, action, body }) {
  const locked = schedule.assignment && ["ONBOARD", "SIGNED_OFF"].includes(schedule.assignment.status);
  if (locked) throw new ScheduleError("The crew has already signed on; scheduling can no longer be changed here.");
  if (schedule.status === "CANCELLED" && action !== "SAVE") throw new ScheduleError("This schedule is cancelled.");

  const patch = {};
  if (body.vesselId !== undefined) {
    if (body.vesselId) {
      const v = await tx.vessel.findFirst({ where: { id: body.vesselId, tenantId: schedule.tenantId, isActive: true } });
      if (!v || v.principalId !== schedule.principalId) throw new ScheduleError("The vessel must belong to this Ship Owner.", 400);
    }
    patch.vesselId = body.vesselId || null;
  }
  if (body.rankId !== undefined) patch.rankId = body.rankId || null;
  for (const k of ["signOnPort", "signOffPort", "remarks"]) {
    if (body[k] !== undefined) patch[k] = body[k] ? String(body[k]).trim().slice(0, 500) : null;
  }
  if (body.signOnDate !== undefined) patch.signOnDate = d(body.signOnDate);
  if (body.signOffDate !== undefined) patch.signOffDate = d(body.signOffDate);
  if (body.employmentType && ["NEW_HIRE", "REHIRE"].includes(body.employmentType)) patch.employmentType = body.employmentType;

  const next = { ...schedule, ...patch };
  const requireComplete = () => {
    if (!next.vesselId || !next.rankId || !next.signOnDate || !next.signOffDate) {
      throw new ScheduleError("Vessel, position, sign-on date and sign-off date are required.", 400);
    }
    if (next.signOffDate <= next.signOnDate) throw new ScheduleError("Sign-off date must be after the sign-on date.", 400);
  };

  const syncAssignment = async () => {
    const data = {
      vesselId: next.vesselId,
      rankId: next.rankId,
      plannedSignOnDate: next.signOnDate,
      plannedSignOffDate: next.signOffDate,
      contractDurationMonths: monthsBetween(next.signOnDate, next.signOffDate),
      embarkationPort: next.signOnPort
    };
    let assignmentId = schedule.assignmentId;
    if (assignmentId) {
      await tx.assignment.update({ where: { id: assignmentId }, data: { ...data, status: "PLANNED" } });
    } else {
      const a = await tx.assignment.create({
        data: { ...data, tenantId: schedule.tenantId, assignmentCode: generateAssignmentCode(), crewId: schedule.crewId, status: "PLANNED" }
      });
      assignmentId = a.id;
    }
    await evaluateAssignmentReadiness(tx, assignmentId);
    return assignmentId;
  };

  switch (action) {
    case "SAVE": {
      if (["CONFIRMED", "READY_FOR_SIGN_ON"].includes(schedule.status) && (patch.vesselId !== undefined || patch.signOnDate !== undefined || patch.signOffDate !== undefined)) {
        throw new ScheduleError("Use Reschedule to change a confirmed schedule.");
      }
      if (["PENDING_SCHEDULING", "CANCELLED"].includes(schedule.status) && next.vesselId && next.signOnDate) patch.status = "SCHEDULED";
      break;
    }
    case "CONFIRM": {
      requireComplete();
      patch.assignmentId = await syncAssignment();
      patch.status = "CONFIRMED";
      break;
    }
    case "RESCHEDULE": {
      requireComplete();
      if (schedule.assignmentId) {
        await syncAssignment();
        await tx.crewProfile.update({ where: { id: schedule.crewId }, data: { operationalStatus: "STANDBY" } });
      }
      patch.status = "RESCHEDULED";
      break;
    }
    case "READY": {
      if (schedule.status !== "CONFIRMED" || !schedule.assignmentId) throw new ScheduleError("Confirm the schedule first.");
      const settings = await tx.tenantSetting.findUnique({ where: { tenantId: schedule.tenantId } });
      const evaluated = await evaluateAssignmentReadiness(tx, schedule.assignmentId);
      const strict = settings?.strictSignonGate ?? true;
      if (strict && !["READY", "WARNING", "OVERRIDDEN"].includes(evaluated?.readinessStatus)) {
        throw new ScheduleError("Sign-on gate: mandatory documents are missing or expiring. Resolve them in Crew Operations first.");
      }
      await tx.assignment.update({ where: { id: schedule.assignmentId }, data: { status: "READY_TO_SIGN_ON" } });
      await tx.crewProfile.update({ where: { id: schedule.crewId }, data: { operationalStatus: "ASSIGNED" } });
      patch.status = "READY_FOR_SIGN_ON";
      break;
    }
    case "CANCEL": {
      if (schedule.assignmentId) {
        await tx.assignment.update({ where: { id: schedule.assignmentId }, data: { status: "CANCELLED" } });
        await tx.crewProfile.update({ where: { id: schedule.crewId }, data: { operationalStatus: "STANDBY" } });
      }
      patch.status = "CANCELLED";
      patch.assignmentId = null;
      break;
    }
    default:
      throw new ScheduleError("Unknown scheduling action.", 400);
  }

  return tx.crewSchedule.update({ where: { id: schedule.id }, data: patch, include: SCHEDULE_INCLUDE });
}
