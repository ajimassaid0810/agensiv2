"use client";

import { useState } from "react";
import {
  APPLICATION_SOURCES,
  ASSESSMENT_LEVELS,
  GENDERS,
  INTERNAL_INTERVIEW_STATUS,
  INTERVIEW_TYPES,
  SHIP_OWNER_STATUS
} from "@/lib/recruitment-stages";
import { Alert, Button, Field, Modal, Select, inputCls, toDateInput, toOptions, useApi } from "./ui";

const action = (id) => `/api/recruitment/candidates/${id}/actions`;

/* ---------------- Register / Edit candidate ---------------- */
export function CandidateFormModal({ candidate, ranks, shipOwners = [], onClose, onDone }) {
  const editing = Boolean(candidate);
  const { busy, msg, call } = useApi();
  const [f, setF] = useState({
    firstName: candidate?.firstName || "",
    lastName: candidate?.lastName || "",
    birthDate: toDateInput(candidate?.birthDate),
    gender: candidate?.gender || "",
    nationality: candidate?.nationality || "",
    phone: candidate?.phone || "",
    whatsapp: candidate?.whatsapp || "",
    email: candidate?.email || "",
    rankId: candidate?.rankId || "",
    previousVesselExperience: candidate?.previousVesselExperience || "",
    seaServiceMonths: candidate?.seaServiceMonths ?? "",
    seaServiceExperience: candidate?.seaServiceExperience || "",
    passportNo: candidate?.passportNo || "",
    seamanBookNo: candidate?.seamanBookNo || "",
    applicationSource: candidate?.applicationSource || "MANUAL_ENTRY",
    proposedPrincipalId: ""
  });
  const set = (k) => (v) => setF({ ...f, [k]: v });
  const inp = (k, type = "text", req = false) => (
    <input type={type} required={req} className={inputCls} value={f[k]} onChange={(e) => set(k)(e.target.value)} />
  );

  async function submit(e) {
    e.preventDefault();
    const body = { ...f };
    if (editing) delete body.proposedPrincipalId;
    const res = editing
      ? await call(`/api/recruitment/candidates/${candidate.id}`, "PATCH", body)
      : await call("/api/recruitment/candidates", "POST", body);
    if (res) onDone(res);
  }

  return (
    <Modal
      wide
      title={editing ? `Edit Candidate ${candidate.candidateCode}` : "Register Candidate"}
      subtitle={editing ? "Changes are recorded in the recruitment history." : "A Candidate ID is generated automatically. No Crew ID is created."}
      onClose={onClose}
      footer={
        <>
          <Button tone="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="cand-form" disabled={busy}>{busy ? "Saving…" : editing ? "Save Changes" : "Register Candidate"}</Button>
        </>
      }
    >
      <Alert msg={msg} />
      <form id="cand-form" onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
        <Field label="First Name *">{inp("firstName", "text", true)}</Field>
        <Field label="Last Name">{inp("lastName")}</Field>
        <Field label="Date of Birth">{inp("birthDate", "date")}</Field>
        <Field label="Gender"><Select value={f.gender} onChange={set("gender")} placeholder="-" options={toOptions(GENDERS)} /></Field>
        <Field label="Nationality">{inp("nationality")}</Field>
        <Field label="Position Applied">
          <Select value={f.rankId} onChange={set("rankId")} placeholder="-" options={ranks.map((r) => ({ value: r.id, label: r.name }))} />
        </Field>
        <Field label="Phone Number *">{inp("phone", "tel", true)}</Field>
        <Field label="WhatsApp Number">{inp("whatsapp", "tel")}</Field>
        <Field label="Email Address">{inp("email", "email")}</Field>
        <Field label="Passport Number">{inp("passportNo")}</Field>
        <Field label="Seaman Book Number">{inp("seamanBookNo")}</Field>
        <Field label="Sea Service (months)">{inp("seaServiceMonths", "number")}</Field>
        <Field label="Previous Vessel Experience" span={3}>
          <textarea rows={2} className={inputCls} value={f.previousVesselExperience} onChange={(e) => set("previousVesselExperience")(e.target.value)} placeholder="Vessel name, type, rank, period" />
        </Field>
        <Field label="Sea Service Experience" span={3}>
          <textarea rows={2} className={inputCls} value={f.seaServiceExperience} onChange={(e) => set("seaServiceExperience")(e.target.value)} />
        </Field>
        <Field label="Application Source">
          <Select value={f.applicationSource} onChange={set("applicationSource")} options={toOptions(APPLICATION_SOURCES)} />
        </Field>
        {!editing && shipOwners.length > 0 && (
          <Field label="Proposed Ship Owner (optional)" span={2}>
            <Select value={f.proposedPrincipalId} onChange={set("proposedPrincipalId")} placeholder="Not decided yet" options={shipOwners.map((s) => ({ value: s.id, label: s.name }))} />
          </Field>
        )}
      </form>
    </Modal>
  );
}

/* ---------------- Screening ---------------- */
export function ScreenModal({ candidate, onClose, onDone }) {
  const { busy, msg, call } = useApi();
  const [notes, setNotes] = useState("");
  const go = async (result) => {
    const res = await call(action(candidate.id), "POST", { action: "SCREEN", result, notes, reason: notes });
    if (res) onDone(res);
  };
  return (
    <Modal
      title={`Initial Screening – ${candidate.fullName}`}
      subtitle={`${candidate.candidateCode} • the same record moves to Screened Candidates when passed`}
      onClose={onClose}
      footer={
        <>
          <Button tone="danger" disabled={busy || !notes.trim()} onClick={() => go("FAILED")} title="Remarks required">Failed – Reject</Button>
          <Button disabled={busy} onClick={() => go("PASSED")}>Move to Screened Candidates</Button>
        </>
      }
    >
      <Alert msg={msg} />
      <Field label="Screening remarks">
        <textarea rows={3} className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
    </Modal>
  );
}

/* ---------------- Reject ---------------- */
export function RejectModal({ candidate, onClose, onDone }) {
  const { busy, msg, call } = useApi();
  const [reason, setReason] = useState("");
  return (
    <Modal
      title={`Reject Candidate – ${candidate.fullName}`}
      subtitle="The candidate's history is preserved."
      onClose={onClose}
      footer={
        <>
          <Button tone="outline" onClick={onClose}>Cancel</Button>
          <Button
            tone="danger"
            disabled={busy || !reason.trim()}
            onClick={async () => {
              const res = await call(action(candidate.id), "POST", { action: "REJECT", reason });
              if (res) onDone(res);
            }}
          >
            Confirm Rejection
          </Button>
        </>
      }
    >
      <Alert msg={msg} />
      <Field label="Rejection reason *">
        <textarea rows={3} className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </Modal>
  );
}

/* ---------------- Internal interview ---------------- */
export function InterviewModal({ candidate, ranks, shipOwners, mode = "result", onClose, onDone }) {
  const { busy, msg, call } = useApi();
  const scheduleOnly = mode === "schedule";
  const [f, setF] = useState({
    result: scheduleOnly ? "INTERVIEW_SCHEDULED" : "",
    interviewDate: toDateInput(candidate.internalInterviewDate),
    interviewTime: "",
    interviewerName: "",
    interviewType: INTERVIEW_TYPES[0],
    technicalAssessment: "",
    englishAssessment: "",
    experienceAssessment: "",
    notes: "",
    recommendedRankId: candidate.recommendedRankId || candidate.rankId || "",
    proposedPrincipalId: candidate.proposedPrincipalId || "",
    remarks: ""
  });
  const set = (k) => (v) => setF({ ...f, [k]: v });
  const levels = ASSESSMENT_LEVELS.map((l) => ({ value: l, label: l }));
  const submit = async () => {
    const res = await call(action(candidate.id), "POST", { action: "INTERNAL_INTERVIEW", ...f });
    if (res) onDone(res);
  };
  return (
    <Modal
      wide
      title={`${scheduleOnly ? "Schedule Interview" : "Internal Interview"} – ${candidate.fullName}`}
      subtitle={`${candidate.candidateCode} • every entry is kept in the interview history`}
      onClose={onClose}
      footer={
        <>
          <Button tone="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={busy || !f.result || (f.result === "PASSED" && !f.proposedPrincipalId)} onClick={submit}>
            {busy ? "Saving…" : "Save Interview"}
          </Button>
        </>
      }
    >
      <Alert msg={msg} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Interview Date"><input type="date" className={inputCls} value={f.interviewDate} onChange={(e) => set("interviewDate")(e.target.value)} /></Field>
        <Field label="Interview Time"><input type="time" className={inputCls} value={f.interviewTime} onChange={(e) => set("interviewTime")(e.target.value)} /></Field>
        <Field label="Interview Type"><Select value={f.interviewType} onChange={set("interviewType")} options={INTERVIEW_TYPES.map((t) => ({ value: t, label: t }))} /></Field>
        <Field label="Interviewer Name"><input className={inputCls} value={f.interviewerName} onChange={(e) => set("interviewerName")(e.target.value)} /></Field>
        <Field label="Interview Result *">
          <Select value={f.result} onChange={set("result")} placeholder="-" options={toOptions(INTERNAL_INTERVIEW_STATUS)} />
        </Field>
        <Field label="Recommended Position">
          <Select value={f.recommendedRankId} onChange={set("recommendedRankId")} placeholder="-" options={ranks.map((r) => ({ value: r.id, label: r.name }))} />
        </Field>
        {!scheduleOnly && (
          <>
            <Field label="Technical Assessment"><Select value={f.technicalAssessment} onChange={set("technicalAssessment")} placeholder="-" options={levels} /></Field>
            <Field label="English Assessment"><Select value={f.englishAssessment} onChange={set("englishAssessment")} placeholder="-" options={levels} /></Field>
            <Field label="Experience Assessment"><Select value={f.experienceAssessment} onChange={set("experienceAssessment")} placeholder="-" options={levels} /></Field>
          </>
        )}
        <Field label={`Proposed Ship Owner (provisional)${f.result === "PASSED" ? " *" : ""}`} span={3}>
          <Select value={f.proposedPrincipalId} onChange={set("proposedPrincipalId")} placeholder="Not decided yet" options={shipOwners.map((s) => ({ value: s.id, label: s.name }))} />
        </Field>
        <Field label="Interview Notes" span={3}><textarea rows={2} className={inputCls} value={f.notes} onChange={(e) => set("notes")(e.target.value)} /></Field>
        {!scheduleOnly && (
          <Field label="Interviewer Remarks" span={3}><textarea rows={2} className={inputCls} value={f.remarks} onChange={(e) => set("remarks")(e.target.value)} /></Field>
        )}
      </div>
    </Modal>
  );
}

/* ---------------- Proposed Ship Owner (provisional, editable until transfer) ---------------- */
export function ShipOwnerModal({ candidate, shipOwners, vessels, onClose, onDone }) {
  const { busy, msg, call } = useApi();
  const [principalId, setPrincipalId] = useState(candidate.proposedPrincipalId || "");
  const [vesselId, setVesselId] = useState(candidate.proposedVesselId || "");
  const resets = principalId && principalId !== candidate.proposedPrincipalId && candidate.stage !== "SCREENED";
  return (
    <Modal
      title={`Proposed Ship Owner – ${candidate.fullName}`}
      subtitle="Provisional assignment. It can be changed until the candidate is transferred."
      onClose={onClose}
      footer={
        <>
          <Button tone="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={busy || !principalId}
            onClick={async () => {
              const res = await call(action(candidate.id), "POST", { action: "SET_SHIP_OWNER", proposedPrincipalId: principalId, proposedVesselId: vesselId || null });
              if (res) onDone(res);
            }}
          >
            Save Ship Owner
          </Button>
        </>
      }
    >
      <Alert msg={msg} />
      <div className="grid gap-3">
        <Field label="Ship Owner">
          <Select
            value={principalId}
            onChange={(v) => {
              setPrincipalId(v);
              setVesselId("");
            }}
            placeholder="-"
            options={shipOwners.map((s) => ({ value: s.id, label: s.name }))}
          />
        </Field>
        <Field label="Proposed Vessel (optional)">
          <Select value={vesselId} onChange={setVesselId} placeholder="Not determined" options={vessels.filter((v) => v.principalId === principalId).map((v) => ({ value: v.id, label: v.name }))} />
        </Field>
        {resets && (
          <p className="rounded-md bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
            Reassigning moves the candidate back to the new Ship Owner&apos;s candidate database: the Ship Owner interview,
            document approval and any reserved Crew ID start again. Previous decisions stay in the history.
          </p>
        )}
      </div>
    </Modal>
  );
}

/* ---------------- Ship Owner submission / scheduling status ---------------- */
export function ShipOwnerStatusModal({ candidate, initial = "SUBMITTED", onClose, onDone }) {
  const { busy, msg, call } = useApi();
  const [f, setF] = useState({ result: initial, interviewDate: toDateInput(candidate.shipOwnerInterviewDate), interviewTime: "", interviewerName: "", notes: "" });
  const set = (k) => (v) => setF({ ...f, [k]: v });
  const opts = toOptions(SHIP_OWNER_STATUS).filter((o) => !["PASSED", "REJECTED"].includes(o.value));
  return (
    <Modal
      title={`Ship Owner Interview Status – ${candidate.fullName}`}
      subtitle={`${candidate.candidateCode} • ${candidate.proposedPrincipal?.name || ""}`}
      onClose={onClose}
      footer={
        <>
          <Button tone="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={busy}
            onClick={async () => {
              const res = await call(action(candidate.id), "POST", { action: "SHIP_OWNER_STATUS", ...f });
              if (res) onDone(res);
            }}
          >
            Update Status
          </Button>
        </>
      }
    >
      <Alert msg={msg} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Status" span={2}><Select value={f.result} onChange={set("result")} options={opts} /></Field>
        <Field label="Interview Date"><input type="date" className={inputCls} value={f.interviewDate} onChange={(e) => set("interviewDate")(e.target.value)} /></Field>
        <Field label="Interview Time"><input type="time" className={inputCls} value={f.interviewTime} onChange={(e) => set("interviewTime")(e.target.value)} /></Field>
        <Field label="Ship Owner Interviewer" span={2}><input className={inputCls} value={f.interviewerName} onChange={(e) => set("interviewerName")(e.target.value)} /></Field>
        <Field label="Notes" span={2}><textarea rows={2} className={inputCls} value={f.notes} onChange={(e) => set("notes")(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

/* ---------------- Ship Owner decision ---------------- */
export function DecisionModal({ candidate, onClose, onDone }) {
  const { busy, msg, call } = useApi();
  const [f, setF] = useState({ result: "", reason: "", interviewerName: "", notes: "" });
  const set = (k) => (v) => setF({ ...f, [k]: v });
  return (
    <Modal
      title={`Ship Owner Interview Result – ${candidate.fullName}`}
      subtitle="Previous decisions are never overwritten; each result is added to the history."
      onClose={onClose}
      footer={
        <>
          <Button tone="outline" onClick={onClose}>Cancel</Button>
          <Button
            tone={f.result === "REJECTED" ? "danger" : "primary"}
            disabled={busy || !f.result || (f.result === "REJECTED" && !f.reason.trim())}
            onClick={async () => {
              const res = await call(action(candidate.id), "POST", { action: "SHIP_OWNER_DECISION", ...f });
              if (res) onDone(res);
            }}
          >
            Save Decision
          </Button>
        </>
      }
    >
      <Alert msg={msg} />
      <div className="grid gap-3">
        <Field label="Decision *">
          <Select
            value={f.result}
            onChange={set("result")}
            placeholder="-"
            options={[
              { value: "PASSED", label: "Passed – continue to Document Verification" },
              { value: "REJECTED", label: "Rejected" },
              { value: "ON_HOLD", label: "On Hold" },
              { value: "PENDING_DECISION", label: "Pending Decision" }
            ]}
          />
        </Field>
        {f.result === "REJECTED" && (
          <Field label="Rejection reason *"><textarea rows={2} className={inputCls} value={f.reason} onChange={(e) => set("reason")(e.target.value)} /></Field>
        )}
        <Field label="Ship Owner Interviewer"><input className={inputCls} value={f.interviewerName} onChange={(e) => set("interviewerName")(e.target.value)} /></Field>
        <Field label="Notes"><textarea rows={2} className={inputCls} value={f.notes} onChange={(e) => set("notes")(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}
