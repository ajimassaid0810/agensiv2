/**
 * Filtering, sorting and column definitions for the Crew Management tables.
 * Client-safe (no server imports): the same functions drive the on-screen tables
 * and the Excel / PDF exports, so an export always matches what the user sees.
 */

export const EMPLOYMENT_STATUS_LABEL = {
  STANDBY: "Standby",
  ASSIGNED: "Assigned",
  ONBOARD: "Onboard",
  INACTIVE: "Inactive"
};

export const SERVICE_STATUS_LABEL = {
  PLANNED: "Planned",
  READY_TO_SIGN_ON: "Ready to Sign-On",
  ONBOARD: "Onboard",
  SIGNED_OFF: "Completed",
  CANCELLED: "Cancelled"
};

export const RELATIONSHIPS = ["Spouse", "Father", "Mother", "Son", "Daughter", "Brother", "Sister", "Guardian", "Relative", "Friend", "Other"];

export const GENDER_LABEL = { MALE: "Male", FEMALE: "Female" };

export function fmtDate(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

const norm = (v) => String(v || "").trim().toLowerCase();

/* -------------------------------------------------------- Crew Database */

export const CREW_DB_COLUMNS = [
  { key: "crewCode", label: "Crew ID" },
  { key: "firstName", label: "First Name" },
  { key: "lastName", label: "Last Name" },
  { key: "fullName", label: "Full Name" },
  { key: "rank", label: "Position / Rank" },
  { key: "nationality", label: "Nationality" },
  { key: "birthDate", label: "Date of Birth", type: "date" },
  { key: "gender", label: "Gender", format: (v) => GENDER_LABEL[v] || "" },
  { key: "passportNo", label: "Passport Number" },
  { key: "phone", label: "Phone Number" },
  { key: "email", label: "Email Address" },
  { key: "employmentStatus", label: "Employment Status", format: (v) => EMPLOYMENT_STATUS_LABEL[v] || v || "" },
  { key: "currentVessel", label: "Current Vessel" }
];

export function filterCrewDatabase(rows, f = {}) {
  const q = norm(f.q);
  return rows.filter(
    (r) =>
      (!q || norm(r.fullName).includes(q) || norm(r.crewCode).includes(q)) &&
      (!f.rank || r.rank === f.rank) &&
      (!f.nationality || r.nationality === f.nationality) &&
      (!f.status || r.employmentStatus === f.status) &&
      (!f.vessel || r.currentVessel === f.vessel)
  );
}

/* -------------------------------------------------------- Service History */

export const SERVICE_COLUMNS = [
  { key: "crewCode", label: "Crew ID" },
  { key: "crewName", label: "Crew Name" },
  { key: "vessel", label: "Vessel Name" },
  { key: "position", label: "Position / Rank" },
  { key: "signOnDate", label: "Sign-On Date", type: "date" },
  { key: "signOffDate", label: "Sign-Off Date", type: "date" },
  { key: "signOnPort", label: "Sign-On Port" },
  { key: "signOffPort", label: "Sign-Off Port" },
  { key: "contractPeriod", label: "Contract Period" },
  { key: "signOffReason", label: "Sign-Off Reason" },
  { key: "status", label: "Service Status", format: (v) => SERVICE_STATUS_LABEL[v] || v || "" }
];

export function filterServiceHistory(rows, f = {}) {
  const q = norm(f.q);
  return rows.filter(
    (r) =>
      (!q || norm(r.crewName).includes(q) || norm(r.crewCode).includes(q)) &&
      (!f.crewId || r.crewId === f.crewId) &&
      (!f.vessel || r.vessel === f.vessel) &&
      (!f.position || r.position === f.position) &&
      (!f.status || r.status === f.status)
  );
}

/* -------------------------------------------------------- Shared */

export function sortRows(rows, key, dir = "asc") {
  const sign = dir === "desc" ? -1 : 1;
  return [...rows].sort((a, b) => {
    const va = a[key] ?? "";
    const vb = b[key] ?? "";
    if (va === "" && vb !== "") return 1; // empty values always last
    if (va !== "" && vb === "") return -1;
    return sign * String(va).localeCompare(String(vb), undefined, { numeric: true, sensitivity: "base" });
  });
}

export function uniqueValues(rows, key) {
  return [...new Set(rows.map((r) => r[key]).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b)));
}

/** Rows formatted as display strings for export, with a leading "No." column. */
export function toExportRows(rows, columns) {
  return rows.map((r, i) => {
    const out = { no: i + 1 };
    for (const c of columns) {
      const v = r[c.key];
      out[c.key] = c.type === "date" ? fmtDate(v) : c.format ? c.format(v) : v ?? "";
    }
    return out;
  });
}
