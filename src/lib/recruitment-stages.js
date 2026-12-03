/** Client-safe recruitment constants (no server imports). */

export const STAGES = {
  REGISTERED: "Candidate Database",
  SCREENED: "Screened Candidates",
  SHIP_OWNER_POOL: "Ship Owner Candidates",
  DOCUMENT_VERIFICATION: "Document Verification",
  READY_FOR_TRANSFER: "Ready for Transfer",
  TRANSFERRED: "Transferred to Ship Owner",
  REJECTED: "Rejected"
};
export const STAGE_ORDER = [
  "REGISTERED",
  "SCREENED",
  "SHIP_OWNER_POOL",
  "DOCUMENT_VERIFICATION",
  "READY_FOR_TRANSFER",
  "TRANSFERRED"
];
export const TERMINAL_STAGES = ["TRANSFERRED", "REJECTED"];
/** Stages that live inside a Ship Owner Candidate Database. */
export const SHIP_OWNER_STAGES = ["SHIP_OWNER_POOL", "DOCUMENT_VERIFICATION", "READY_FOR_TRANSFER"];

export const APPLICATION_STATUS = {
  NEW_APPLICATION: "New Application",
  PENDING_REVIEW: "Pending Review",
  UNDER_SCREENING: "Under Screening",
  SHORTLISTED: "Shortlisted",
  REJECTED: "Rejected"
};
export const INTERNAL_INTERVIEW_STATUS = {
  PENDING_INTERVIEW: "Pending Interview",
  INTERVIEW_SCHEDULED: "Interview Scheduled",
  PASSED: "Passed",
  FAILED: "Failed",
  ON_HOLD: "On Hold"
};
export const SHIP_OWNER_STATUS = {
  PENDING_SUBMISSION: "Pending Submission",
  SUBMITTED: "Submitted to Ship Owner",
  INTERVIEW_SCHEDULED: "Interview Scheduled",
  PENDING_DECISION: "Pending Decision",
  PASSED: "Interview Passed",
  REJECTED: "Interview Rejected",
  ON_HOLD: "On Hold"
};
export const DOCUMENT_STATUS = {
  NOT_SUBMITTED: "Not Submitted",
  SUBMITTED: "Submitted",
  UNDER_VERIFICATION: "Under Verification",
  VERIFIED: "Verified",
  INCOMPLETE: "Incomplete",
  RE_UPLOAD_REQUIRED: "Re-upload Required",
  EXPIRED: "Expired"
};
export const FINAL_STATUS = {
  REGISTERED: "In Application",
  SCREENED: "Internal Interview",
  SHIP_OWNER_POOL: "Ship Owner Review",
  DOCUMENT_VERIFICATION: "Document Verification",
  READY_FOR_TRANSFER: "Ready for Transfer",
  TRANSFERRED: "Transferred",
  REJECTED: "Rejected"
};
export const INTERVIEW_TYPES = ["Face to Face", "Video Call", "Phone", "Technical Test"];
export const ASSESSMENT_LEVELS = ["Excellent", "Good", "Fair", "Poor"];
export const GENDERS = { MALE: "Male", FEMALE: "Female" };
export const APPLICATION_SOURCES = {
  REGISTRATION_LINK: "Registration Link",
  WALK_IN: "Walk-in",
  REFERRAL: "Referral",
  JOB_PORTAL: "Job Portal",
  SOCIAL_MEDIA: "Social Media",
  MANUAL_ENTRY: "Manual Entry"
};

export const SCHEDULE_STATUS = {
  PENDING_SCHEDULING: "Pending Scheduling",
  SCHEDULED: "Scheduled",
  CONFIRMED: "Confirmed",
  RESCHEDULED: "Rescheduled",
  CANCELLED: "Cancelled",
  READY_FOR_SIGN_ON: "Ready for Sign-On"
};
export const EMPLOYMENT_TYPE = { NEW_HIRE: "New Hire", REHIRE: "Rehire" };

const GREEN = "bg-[#EAF5EC] text-[#0B5A33]";
const NAVY = "bg-[#E8ECF3] text-[#17243A]";
const AMBER = "bg-amber-50 text-amber-800";
const RED = "bg-red-50 text-red-700";
const SKY = "bg-sky-50 text-sky-800";
const GREY = "bg-slate-100 text-slate-600";

/** Small badge colour for any status value used in the module. */
export function badgeClass(value) {
  switch (value) {
    case "PASSED":
    case "VERIFIED":
    case "SHORTLISTED":
    case "APPROVED":
    case "TRANSFERRED":
    case "CONFIRMED":
    case "READY_FOR_SIGN_ON":
    case "READY_FOR_TRANSFER":
      return GREEN;
    case "FAILED":
    case "REJECTED":
    case "EXPIRED":
    case "CANCELLED":
    case "INCOMPLETE":
      return RED;
    case "ON_HOLD":
    case "RE_UPLOAD_REQUIRED":
    case "PENDING_DECISION":
    case "UNDER_SCREENING":
    case "RESCHEDULED":
      return AMBER;
    case "INTERVIEW_SCHEDULED":
    case "SUBMITTED":
    case "SCHEDULED":
    case "UNDER_VERIFICATION":
    case "PENDING_REVIEW":
      return SKY;
    case "SCREENED":
    case "SHIP_OWNER_POOL":
    case "DOCUMENT_VERIFICATION":
      return NAVY;
    default:
      return GREY;
  }
}
