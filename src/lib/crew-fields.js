/**
 * Extended crew profile fields (added for the Crew Management module).
 * Shared by POST /api/crews and PATCH /api/crews/[id] so both accept the same input.
 */

export const GENDERS = ["MALE", "FEMALE"];
export const MARITAL_STATUSES = ["SINGLE", "MARRIED", "DIVORCED", "WIDOWED"];

function optText(val, { upper = false, max = 200 } = {}) {
  if (val === undefined) return undefined; // not provided -> keep existing
  if (val === null) return null;
  const s = String(val).trim().slice(0, max);
  if (!s) return null;
  return upper ? s.toUpperCase() : s;
}

function optEnum(val, allowed) {
  if (val === undefined) return undefined;
  const s = String(val || "").trim().toUpperCase();
  return allowed.includes(s) ? s : null;
}

function optDate(val) {
  if (val === undefined) return undefined;
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Returns only the extended fields present in `body` (undefined keys are dropped). */
export function parseExtendedCrewFields(body = {}) {
  const fields = {
    firstName: optText(body.firstName, { max: 100 }),
    lastName: optText(body.lastName, { max: 100 }),
    gender: optEnum(body.gender, GENDERS),
    nationality: optText(body.nationality, { max: 80 }),
    maritalStatus: optEnum(body.maritalStatus, MARITAL_STATUSES),
    nationalIdNo: optText(body.nationalIdNo, { upper: true, max: 60 }),
    city: optText(body.city, { max: 100 }),
    country: optText(body.country, { max: 80 }),
    employeeId: optText(body.employeeId, { upper: true, max: 60 }),
    joiningDate: optDate(body.joiningDate)
  };
  return Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined));
}

/** Full name from explicit value, else composed from first + last name. */
export function resolveFullName(body = {}, fallback = "") {
  const explicit = body.fullName !== undefined ? String(body.fullName || "").trim() : null;
  if (explicit) return explicit;
  const composed = [body.firstName, body.lastName].map((v) => String(v || "").trim()).filter(Boolean).join(" ");
  return composed || (explicit === null ? fallback : "");
}

/**
 * Prevent duplicate crew: the same passport, seaman book or national ID number may
 * not belong to two crew profiles in one tenant. Returns the conflicting crew or null.
 */
export async function findDuplicateCrew(db, tenantId, { passportNo, seamanBookNo, nationalIdNo }, excludeId = null) {
  const or = [];
  if (passportNo) or.push({ passportNo });
  if (seamanBookNo) or.push({ seamanBookNo });
  if (nationalIdNo) or.push({ nationalIdNo });
  if (or.length === 0) return null;
  return db.crewProfile.findFirst({
    where: { tenantId, OR: or, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true, crewCode: true, fullName: true, passportNo: true, seamanBookNo: true, nationalIdNo: true }
  });
}

export function duplicateMessage(dup, input) {
  const field =
    input.passportNo && dup.passportNo === input.passportNo
      ? "passport number"
      : input.seamanBookNo && dup.seamanBookNo === input.seamanBookNo
        ? "seaman book number"
        : "national ID number";
  return `This ${field} is already registered to ${dup.fullName} (${dup.crewCode}).`;
}
