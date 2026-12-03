"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Download,
  ExternalLink,
  Eye,
  FileText,
  History,
  IdCard,
  MessageCircle,
  Send,
  Ship,
  XCircle
} from "lucide-react";
import {
  APPLICATION_SOURCES,
  APPLICATION_STATUS,
  DOCUMENT_STATUS,
  EMPLOYMENT_TYPE,
  FINAL_STATUS,
  GENDERS,
  INTERNAL_INTERVIEW_STATUS,
  SCHEDULE_STATUS,
  SHIP_OWNER_STATUS,
  STAGES,
  STAGE_ORDER
} from "@/lib/recruitment-stages";
import {
  CandidateFormModal,
  DecisionModal,
  InterviewModal,
  RejectModal,
  ScreenModal,
  ShipOwnerModal,
  ShipOwnerStatusModal
} from "./modals";
import { Alert, Badge, Button, Field, Modal, fmtDate, inputCls, toDateInput, useApi } from "./ui";

function Section({ id, title, icon: Icon, right, children }) {
  return (
    <section id={id} className="rounded-lg border border-slate-200 bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
        <h2 className="flex items-center gap-2 text-[13px] font-bold text-[#17243A]">
          {Icon && <Icon className="h-4 w-4 text-bringas" />}
          {title}
        </h2>
        {right}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function Row({ k, v }) {
  return (
    <div className="flex justify-between gap-3 py-0.5 text-[12px]">
      <dt className="text-slate-500">{k}</dt>
      <dd className="text-right font-medium text-[#17243A]">{v ?? "-"}</dd>
    </div>
  );
}

/* ---------------- Document verify / reject ---------------- */
function DocumentDecisionModal({ candidateId, row, mode, onClose, onDone }) {
  const { busy, msg, call } = useApi();
  const [remarks, setRemarks] = useState("");
  const [docNumber, setDocNumber] = useState(row.item?.detectedDocNumber || "");
  const [expiryDate, setExpiryDate] = useState(toDateInput(row.item?.detectedExpiryDate));
  const verify = mode === "VERIFY";
  return (
    <Modal
      title={`${verify ? "Verify" : "Reject"} Document – ${row.documentType}`}
      onClose={onClose}
      footer={
        <>
          <Button tone="outline" onClick={onClose}>Cancel</Button>
          <Button
            tone={verify ? "primary" : "danger"}
            disabled={busy || (!verify && !remarks.trim())}
            onClick={async () => {
              const r = await call(`/api/recruitment/candidates/${candidateId}/documents`, "POST", {
                action: mode,
                itemId: row.item.id,
                remarks,
                ...(verify ? { docNumber, expiryDate } : {})
              });
              if (r) onDone();
            }}
          >
            {verify ? "Verify Document" : "Reject Document"}
          </Button>
        </>
      }
    >
      <Alert msg={msg} />
      <div className="grid gap-3 sm:grid-cols-2">
        {verify && (
          <>
            <Field label="Document Number"><input className={inputCls} value={docNumber} onChange={(e) => setDocNumber(e.target.value)} /></Field>
            <Field label="Expiry Date"><input type="date" className={inputCls} value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} /></Field>
          </>
        )}
        <Field label={`Verification Remarks${verify ? "" : " *"}`} span={2}>
          <textarea rows={3} className={inputCls} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        </Field>
      </div>
      {row.item?.previewUrl && (
        <a href={row.item.previewUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-bringas hover:underline">
          <Eye className="h-3.5 w-3.5" /> Open document
        </a>
      )}
    </Modal>
  );
}

/* ---------------- WhatsApp request preview ---------------- */
function WhatsAppModal({ data, onClose }) {
  return (
    <Modal
      title="Request Missing Documents via WhatsApp"
      subtitle={`To +${data.phone} • review the message, then send it from WhatsApp`}
      onClose={onClose}
      footer={
        <>
          <Button tone="outline" onClick={onClose}>Close</Button>
          <a
            href={data.whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md bg-[#25D366] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1eb957]"
          >
            <MessageCircle className="h-4 w-4" /> Open WhatsApp
          </a>
        </>
      }
    >
      <pre className="whitespace-pre-wrap rounded-md border border-slate-200 bg-[#F6F8F7] p-3 font-sans text-[12px] text-[#17243A]">{data.message}</pre>
      <p className="mt-2 text-[11px] text-slate-500">
        The message is not sent automatically. WhatsApp opens with the text prefilled; the recruitment officer reviews and sends it.
        The upload link is valid for 7 days.
      </p>
    </Modal>
  );
}

/* ---------------- Crew ID assignment ---------------- */
function CrewIdPanel({ candidate, onDone }) {
  const { busy, msg, call } = useApi();
  const [info, setInfo] = useState(null);
  const [mode, setMode] = useState("NEW");
  const [crewCode, setCrewCode] = useState("");
  const [existingCrewId, setExistingCrewId] = useState("");

  useEffect(() => {
    fetch(`/api/recruitment/candidates/${candidate.id}/crew-id`)
      .then((r) => r.json())
      .then((d) => {
        setInfo(d);
        setCrewCode(d.suggestion || "");
        if (d.matches?.exact?.length) {
          setMode("LINK");
          setExistingCrewId(d.matches.exact[0].id);
        }
      })
      .catch(() => setInfo({ matches: { exact: [], possible: [] } }));
  }, [candidate.id]);

  if (!info) return <p className="text-xs text-slate-500">Checking the Crew Database…</p>;
  const { exact = [], possible = [] } = info.matches || {};
  const matches = [...exact, ...possible];

  return (
    <div className="space-y-3">
      <Alert msg={msg} />
      {exact.length > 0 && (
        <div className="rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-[12px] text-sky-900">
          <strong>Returning crew member.</strong> This person already has a crew record. Their existing Crew ID must be confirmed; a new one will not be created.
        </div>
      )}
      <div className="space-y-1.5 text-[12px]">
        {exact.length === 0 && (
          <label className="flex items-center gap-2">
            <input type="radio" checked={mode === "NEW"} onChange={() => setMode("NEW")} /> Assign a new Crew ID
          </label>
        )}
        {mode === "NEW" && exact.length === 0 && (
          <div className="ml-6 flex max-w-xs items-center gap-2">
            <input className={`${inputCls} font-mono`} value={crewCode} onChange={(e) => setCrewCode(e.target.value.toUpperCase())} />
            <span className="whitespace-nowrap text-[10.5px] text-slate-400">checked for duplicates</span>
          </div>
        )}
        {matches.map((m) => (
          <label key={m.id} className="flex items-center gap-2">
            <input
              type="radio"
              checked={mode === "LINK" && existingCrewId === m.id}
              onChange={() => {
                setMode("LINK");
                setExistingCrewId(m.id);
              }}
            />
            Confirm existing Crew ID <span className="font-mono font-semibold">{m.crewCode}</span> – {m.fullName}
            <span className="text-[10.5px] text-slate-400">({m.reasons.join(", ")})</span>
          </label>
        ))}
      </div>
      <Button
        disabled={busy || (mode === "NEW" ? !crewCode : !existingCrewId)}
        onClick={async () => {
          const r = await call(`/api/recruitment/candidates/${candidate.id}/crew-id`, "POST", mode === "NEW" ? { crewCode } : { existingCrewId });
          if (r) onDone(`Crew ID ${r.crewCode} ${r.linked ? "confirmed (existing crew record)" : "assigned"}.`);
        }}
      >
        <IdCard className="h-4 w-4" /> {mode === "NEW" ? "Assign Crew ID" : "Confirm Crew ID"}
      </Button>
    </div>
  );
}

/* ---------------- Transfer confirmation ---------------- */
function TransferModal({ candidate, documents, onClose, onDone }) {
  const { busy, msg, call } = useApi();
  return (
    <Modal
      title="Transfer Crew to Ship Owner"
      subtitle="Please confirm. The existing record is moved; no duplicate candidate or crew record is created."
      onClose={onClose}
      footer={
        <>
          <Button tone="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={busy}
            onClick={async () => {
              const r = await call(`/api/recruitment/candidates/${candidate.id}/transfer`, "POST", {});
              if (r) onDone(r);
            }}
          >
            {busy ? "Transferring…" : "Confirm Transfer"}
          </Button>
        </>
      }
    >
      <Alert msg={msg} />
      <dl className="divide-y divide-slate-100 rounded-md border border-slate-200 px-3">
        <Row k="Candidate Name" v={candidate.fullName} />
        <Row k="Candidate ID" v={<span className="font-mono">{candidate.candidateCode}</span>} />
        <Row k="Crew ID" v={<span className="font-mono font-bold text-bringas-dark">{candidate.reservedCrewCode}</span>} />
        <Row k="Ship Owner" v={candidate.confirmedPrincipal?.name} />
        <Row k="Position" v={candidate.recommendedRank?.name || candidate.rank?.name} />
        <Row k="Target Vessel" v={candidate.proposedVessel?.name || "Not yet determined"} />
        <Row k="Document Verification" v={`${documents.verifiedCount}/${documents.requiredCount} Verified`} />
      </dl>
      <p className="mt-3 text-[11px] text-slate-500">
        After transfer the crew appears in Crew Management (Crew Database &amp; Crew Profile) and in Crew Scheduling as Pending Scheduling.
        Recruitment history, documents and the Candidate ID stay linked to the Crew ID.
      </p>
    </Modal>
  );
}

const RECORD_LABEL = {
  REGISTRATION: "Registration",
  APPLICATION_STATUS: "Application review",
  SCREENING: "Initial screening",
  INTERNAL_INTERVIEW: "Internal interview",
  SHIP_OWNER_ASSIGNMENT: "Ship Owner assignment",
  STAGE_CHANGE: "Moved to Ship Owner Candidates",
  SHIP_OWNER_INTERVIEW: "Ship Owner interview",
  SHIP_OWNER_DECISION: "Ship Owner decision",
  DOCUMENT_VERIFICATION: "Document verification",
  DOCUMENT_REQUEST: "Document request",
  CREW_ID_ASSIGNMENT: "Crew ID assignment",
  TRANSFER: "Transfer to Ship Owner",
  REJECTION: "Rejection",
  EDIT: "Candidate data edited",
  NOTE: "Note"
};

export default function CandidateProfileClient({ candidate: c, documents, conditions, ranks, shipOwners, vessels, perms }) {
  const router = useRouter();
  const { busy, msg, setMsg, call } = useApi();
  const [modal, setModal] = useState(null);
  const [wa, setWa] = useState(null);
  const [transferred, setTransferred] = useState(null);

  const stage = c.stage;
  const closed = stage === "TRANSFERRED" || stage === "REJECTED";
  const idx = STAGE_ORDER.indexOf(stage === "REJECTED" ? c.rejectedAtStage : stage);
  const done = (text) => () => {
    setModal(null);
    setMsg({ type: "success", text });
    router.refresh();
  };

  async function requestDocs(documentTypeIds) {
    const r = await call(`/api/recruitment/candidates/${c.id}/documents`, "POST", { action: "REQUEST_MISSING", ...(documentTypeIds ? { documentTypeIds } : {}) });
    if (r) {
      setWa(r);
      router.refresh();
    }
  }

  const docRows = [...documents.checklist, ...documents.additional];
  const canDocs = perms.verifyDocs && !closed;
  const interviewRecords = c.records.filter((r) => r.recordType === "INTERNAL_INTERVIEW");
  const soRecords = c.records.filter((r) => ["SHIP_OWNER_INTERVIEW", "SHIP_OWNER_DECISION", "SHIP_OWNER_ASSIGNMENT"].includes(r.recordType));
  const pct = documents.requiredCount ? Math.round((documents.verifiedCount / documents.requiredCount) * 100) : 0;

  return (
    <div className="space-y-3">
      <Link href={c.proposedPrincipal && ["SHIP_OWNER_POOL", "DOCUMENT_VERIFICATION", "READY_FOR_TRANSFER"].includes(stage) ? `/recruitment/ship-owners/${c.proposedPrincipal.id}` : stage === "SCREENED" ? "/recruitment/screened" : "/recruitment/candidates"} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-bringas-dark">
        <ArrowLeft className="h-3.5 w-3.5" /> Back
      </Link>

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <div>
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Candidate ID</div>
          <div className="font-mono text-base font-bold text-bringas-dark">{c.candidateCode}</div>
          <h1 className="text-lg font-bold text-[#17243A]">{c.fullName}</h1>
          <div className="text-xs text-slate-500">
            {c.recommendedRank?.name || c.rank?.name || "No position"} • {c.nationality || "Nationality not set"} • {c.whatsapp || c.phone}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1.5 text-right">
          <Badge value={stage} labels={FINAL_STATUS} />
          {c.proposedPrincipal && !closed && <span className="text-xs text-slate-600"><Ship className="mr-1 inline h-3.5 w-3.5 text-bringas" />{c.proposedPrincipal.name}</span>}
          {c.reservedCrewCode && (
            <span className="rounded bg-bringas-soft px-2 py-0.5 text-xs font-semibold text-bringas-dark">
              Crew ID <span className="font-mono">{c.reservedCrewCode}</span>
            </span>
          )}
          {stage === "REJECTED" && <span className="max-w-xs text-xs text-red-700">{c.rejectedReason}</span>}
        </div>
      </div>

      {/* Progress */}
      <ol className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-white p-2">
        {STAGE_ORDER.map((k, i) => {
          const current = k === stage;
          const passed = i < idx || stage === "TRANSFERRED";
          const failedHere = stage === "REJECTED" && k === c.rejectedAtStage;
          return (
            <li
              key={k}
              className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold ${
                failedHere ? "bg-red-50 text-red-700" : current ? "bg-bringas text-white" : passed ? "text-bringas-dark" : "text-slate-400"
              }`}
            >
              {failedHere ? <XCircle className="h-3.5 w-3.5" /> : passed ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}
              {STAGES[k]}
            </li>
          );
        })}
      </ol>

      <Alert msg={msg} />

      {transferred && (
        <div className="rounded-lg border border-bringas bg-bringas-soft p-4 text-sm text-bringas-dark">
          <div className="font-bold">Transfer completed</div>
          {c.fullName} is now crew <span className="font-mono font-bold">{transferred.crew.crewCode}</span> of {transferred.shipOwner.name} (
          {EMPLOYMENT_TYPE[transferred.employmentType]}).
        </div>
      )}

      <div className="grid gap-3 xl:grid-cols-3">
        <div className="space-y-3 xl:col-span-2">
          {/* Stage actions */}
          {!closed && (
            <Section title="Next Step" icon={Send}>
              <div className="flex flex-wrap gap-2">
                {stage === "REGISTERED" && perms.manage && (
                  <>
                    <Button onClick={() => setModal("screen")}>Screen Candidate</Button>
                    <Button tone="outline" onClick={() => setModal("edit")}>Edit Candidate</Button>
                  </>
                )}
                {stage === "SCREENED" && perms.manage && (
                  <>
                    <Button tone="outline" onClick={() => setModal("schedule")}>Schedule Interview</Button>
                    <Button onClick={() => setModal("interview")}>Enter Interview Results</Button>
                    <Button tone="outline" onClick={() => setModal("so")}>Edit Proposed Ship Owner</Button>
                    {c.internalInterviewResult === "PASSED" && c.proposedPrincipalId && (
                      <Button
                        tone="navy"
                        disabled={busy}
                        onClick={async () => {
                          const r = await call(`/api/recruitment/candidates/${c.id}/actions`, "POST", { action: "MOVE_TO_SHIP_OWNER" });
                          if (r) done(`Moved to ${c.proposedPrincipal?.name} Candidates.`)();
                        }}
                      >
                        Move to {c.proposedPrincipal?.name} Candidates
                      </Button>
                    )}
                  </>
                )}
                {stage === "SHIP_OWNER_POOL" && (
                  <>
                    {(perms.manage || perms.decide) && (
                      <>
                        {perms.manage && c.shipOwnerInterviewResult === "PENDING_SUBMISSION" && <Button onClick={() => setModal("submit")}>Submit to Ship Owner</Button>}
                        <Button tone="outline" onClick={() => setModal("soSchedule")}>Schedule Ship Owner Interview</Button>
                        <Button tone="outline" onClick={() => setModal("soStatus")}>Update Status</Button>
                      </>
                    )}
                    {perms.decide && <Button tone="navy" onClick={() => setModal("decision")}>Enter Ship Owner Decision</Button>}
                  </>
                )}
                {["SHIP_OWNER_POOL", "DOCUMENT_VERIFICATION", "READY_FOR_TRANSFER"].includes(stage) && perms.manage && (
                  <Button tone="outline" onClick={() => setModal("so")}>Reassign Ship Owner</Button>
                )}
                {stage === "DOCUMENT_VERIFICATION" && <span className="self-center text-xs text-slate-500">Verify the required documents below, then assign the Crew ID.</span>}
                {perms.manage && <Button tone="danger" onClick={() => setModal("reject")}>Reject Candidate</Button>}
              </div>
            </Section>
          )}

          {/* Document verification */}
          {["DOCUMENT_VERIFICATION", "READY_FOR_TRANSFER", "TRANSFERRED"].includes(stage) || docRows.length > 0 ? (
            <Section
              id="documents"
              title="Document Verification"
              icon={FileText}
              right={
                canDocs && ["DOCUMENT_VERIFICATION", "READY_FOR_TRANSFER"].includes(stage) && !documents.verified ? (
                  <Button tone="whatsapp" size="sm" disabled={busy} onClick={() => requestDocs()}>
                    <MessageCircle className="h-3.5 w-3.5" /> Request Missing Documents via WhatsApp
                  </Button>
                ) : null
              }
            >
              <div className="mb-3">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-semibold text-[#17243A]">
                    Document Completion: {documents.verifiedCount}/{documents.requiredCount} Documents Verified
                  </span>
                  <span className={documents.verified ? "font-semibold text-bringas-dark" : "text-amber-700"}>{documents.verified ? "Complete" : "Incomplete"}</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded bg-slate-100">
                  <div className="h-full bg-bringas transition-all" style={{ width: `${pct}%` }} />
                </div>
                {!documents.matrixFound && (
                  <p className="mt-2 rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-800">
                    No document checklist is configured for this position and Ship Owner. Configure it in Settings → Document Requirements
                    (per Ship Owner); until then every uploaded document must be verified.
                  </p>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full text-[12px]">
                  <thead className="text-left text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
                    <tr className="border-b border-slate-100">
                      <th className="py-1.5 pr-3">Document</th>
                      <th className="py-1.5 pr-3">Status</th>
                      <th className="py-1.5 pr-3">Number</th>
                      <th className="py-1.5 pr-3">Expiry</th>
                      <th className="py-1.5 pr-3">Remarks</th>
                      <th className="py-1.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {docRows.map((d) => (
                      <tr key={d.documentTypeId}>
                        <td className="py-1.5 pr-3">
                          <div className="font-semibold text-[#17243A]">{d.documentType}</div>
                          <div className="text-[10.5px] text-slate-400">{d.isMandatory ? "Required" : "Optional"} • {d.category}</div>
                        </td>
                        <td className="py-1.5 pr-3"><Badge value={d.status} labels={DOCUMENT_STATUS} /></td>
                        <td className="py-1.5 pr-3 font-mono">{d.item?.detectedDocNumber || "-"}</td>
                        <td className="py-1.5 pr-3">{fmtDate(d.item?.detectedExpiryDate)}</td>
                        <td className="max-w-[180px] truncate py-1.5 pr-3 text-slate-500" title={d.item?.verifierNote || ""}>{d.item?.verifierNote || "-"}</td>
                        <td className="py-1.5 text-right">
                          <div className="flex flex-wrap justify-end gap-1">
                            {d.item?.previewUrl && (
                              <>
                                <a href={d.item.previewUrl} target="_blank" rel="noreferrer" className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-bringas-dark hover:bg-bringas-soft" title="View">
                                  <Eye className="inline h-3.5 w-3.5" />
                                </a>
                                <a href={`${d.item.previewUrl}&download=1&name=${encodeURIComponent(`${c.candidateCode}-${d.documentType}`)}`} className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-bringas-dark hover:bg-bringas-soft" title="Download">
                                  <Download className="inline h-3.5 w-3.5" />
                                </a>
                              </>
                            )}
                            {canDocs && d.item?.previewUrl && d.status !== "VERIFIED" && (
                              <button type="button" onClick={() => setModal({ doc: d, mode: "VERIFY" })} className="rounded bg-bringas px-1.5 py-0.5 text-[11px] font-semibold text-white hover:bg-bringas-hover">
                                Verify
                              </button>
                            )}
                            {canDocs && d.item?.previewUrl && !["INCOMPLETE"].includes(d.status) && (
                              <button type="button" onClick={() => setModal({ doc: d, mode: "REJECT" })} className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-red-600 hover:bg-red-50">
                                Reject
                              </button>
                            )}
                            {canDocs && ["DOCUMENT_VERIFICATION", "READY_FOR_TRANSFER"].includes(stage) && d.status !== "VERIFIED" && (
                              <button type="button" disabled={busy} onClick={() => requestDocs([d.documentTypeId])} className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-amber-700 hover:bg-amber-50">
                                Request Re-upload
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {docRows.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-4 text-center text-slate-400">No documents yet.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Section>
          ) : null}

          {/* Crew ID + transfer */}
          {["DOCUMENT_VERIFICATION", "READY_FOR_TRANSFER"].includes(stage) && (
            <Section title="Crew ID Assignment & Transfer to Ship Owner" icon={IdCard}>
              <ul className="mb-3 grid gap-1 sm:grid-cols-2">
                {conditions.map((k) => (
                  <li key={k.key} className="flex items-center gap-1.5 text-[12px]">
                    {k.ok ? <CheckCircle2 className="h-4 w-4 text-bringas" /> : <XCircle className="h-4 w-4 text-slate-300" />}
                    <span className={k.ok ? "text-[#17243A]" : "text-slate-500"}>{k.label}</span>
                  </li>
                ))}
              </ul>
              {stage === "DOCUMENT_VERIFICATION" &&
                (!documents.verified ? (
                  <p className="text-xs text-slate-500">The Crew ID field becomes available once all required documents are verified.</p>
                ) : perms.assignCrewId ? (
                  <CrewIdPanel candidate={c} onDone={(t) => done(t)()} />
                ) : (
                  <p className="text-xs text-slate-500">Waiting for an authorized officer to assign the Crew ID.</p>
                ))}
              {stage === "READY_FOR_TRANSFER" &&
                (perms.transfer ? (
                  <Button className="!px-4 !py-2 !text-[13px]" disabled={conditions.some((k) => !k.ok)} onClick={() => setModal("transfer")}>
                    <Ship className="h-4 w-4" /> TRANSFER CREW TO SHIP OWNER
                  </Button>
                ) : (
                  <p className="text-xs text-slate-500">Waiting for an authorized officer to transfer the crew.</p>
                ))}
            </Section>
          )}

          {stage === "TRANSFERRED" && (
            <Section title="Transferred to Ship Owner" icon={Ship}>
              <dl className="max-w-md">
                <Row k="Crew ID" v={<span className="font-mono font-bold">{c.crew?.crewCode}</span>} />
                <Row k="Ship Owner" v={c.confirmedPrincipal?.name} />
                <Row k="Crew record" v={c.linkedToExistingCrew ? "Existing crew record (returning crew)" : "New crew record"} />
                <Row k="Transferred" v={fmtDate(c.transferredAt, true)} />
                {c.schedules.map((s) => (
                  <Row key={s.id} k="Crew Scheduling" v={`${SCHEDULE_STATUS[s.status]} • ${EMPLOYMENT_TYPE[s.employmentType]}${s.vessel ? ` • ${s.vessel.name}` : ""}`} />
                ))}
              </dl>
              <div className="mt-3 flex flex-wrap gap-2">
                {perms.viewCrew && c.crew && (
                  <Link href={`/crews/${c.crew.id}`} className="inline-flex items-center gap-1 text-xs font-semibold text-bringas hover:underline">
                    Crew Profile <ExternalLink className="h-3 w-3" />
                  </Link>
                )}
                <Link href="/crew-scheduling" className="inline-flex items-center gap-1 text-xs font-semibold text-bringas hover:underline">
                  Crew Scheduling <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            </Section>
          )}

          {/* History */}
          <Section title="Recruitment History" icon={History}>
            <ol className="space-y-1.5">
              {c.records.map((r) => (
                <li key={r.id} className="rounded-md border border-slate-100 px-3 py-2 text-[12px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#17243A]">{RECORD_LABEL[r.recordType] || r.recordType}</span>
                    {r.result !== "INFO" && <Badge value={r.result} />}
                    {r.principalName && <span className="text-slate-500"><Ship className="mr-0.5 inline h-3 w-3" />{r.principalName}</span>}
                    <span className="ml-auto text-[10.5px] text-slate-400">{fmtDate(r.createdAt, true)} • {r.actorName}</span>
                  </div>
                  {(r.scheduledAt || r.interviewer) && (
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {r.scheduledAt && <>Interview {fmtDate(r.scheduledAt, true)} </>}
                      {r.interviewer && <>• Interviewer: {r.interviewer}</>}
                    </div>
                  )}
                  {r.details && r.recordType === "INTERNAL_INTERVIEW" && (
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {[r.details.interviewType, r.details.technicalAssessment && `Technical: ${r.details.technicalAssessment}`, r.details.englishAssessment && `English: ${r.details.englishAssessment}`, r.details.experienceAssessment && `Experience: ${r.details.experienceAssessment}`, r.details.recommendedPosition && `Recommended: ${r.details.recommendedPosition}`]
                        .filter(Boolean)
                        .join(" • ")}
                      {r.details.remarks && <div>Remarks: {r.details.remarks}</div>}
                    </div>
                  )}
                  {r.notes && <div className="mt-0.5 text-[11.5px] text-slate-600">{r.notes}</div>}
                </li>
              ))}
            </ol>
          </Section>
        </div>

        {/* Right column */}
        <div className="space-y-3">
          <Section
            title="Candidate Profile"
            right={perms.manage && !closed ? <Button size="sm" tone="outline" onClick={() => setModal("edit")}>Edit</Button> : null}
          >
            <dl>
              <Row k="Registration Date" v={fmtDate(c.createdAt)} />
              <Row k="First / Last Name" v={[c.firstName, c.lastName].filter(Boolean).join(" ") || "-"} />
              <Row k="Date of Birth" v={fmtDate(c.birthDate)} />
              <Row k="Gender" v={GENDERS[c.gender]} />
              <Row k="Nationality" v={c.nationality} />
              <Row k="Phone" v={c.phone} />
              <Row k="WhatsApp" v={c.whatsapp} />
              <Row k="Email" v={c.email} />
              <Row k="Position Applied" v={c.rank?.name} />
              <Row k="Recommended Position" v={c.recommendedRank?.name} />
              <Row k="Passport No." v={c.passportNo} />
              <Row k="Seaman Book No." v={c.seamanBookNo} />
              <Row k="Sea Service" v={c.seaServiceMonths != null ? `${c.seaServiceMonths} months` : null} />
              <Row k="Application Source" v={APPLICATION_SOURCES[c.applicationSource] || c.applicationSource} />
              <Row k="Application Status" v={<Badge value={c.applicationStatus} labels={APPLICATION_STATUS} />} />
            </dl>
            {c.previousVesselExperience && (
              <div className="mt-2 text-[12px]"><div className="text-slate-500">Previous Vessel Experience</div><div className="whitespace-pre-wrap">{c.previousVesselExperience}</div></div>
            )}
            {c.seaServiceExperience && (
              <div className="mt-2 text-[12px]"><div className="text-slate-500">Sea Service Experience</div><div className="whitespace-pre-wrap">{c.seaServiceExperience}</div></div>
            )}
          </Section>

          <Section title="Recruitment Status">
            <dl>
              <Row k="Screening" v={<Badge value={c.screeningResult} />} />
              <Row k="Screening Date" v={fmtDate(c.screeningDate)} />
              <Row k="Internal Interview" v={<Badge value={c.internalInterviewResult} labels={INTERNAL_INTERVIEW_STATUS} />} />
              <Row k="Proposed Ship Owner" v={c.proposedPrincipal?.name} />
              <Row k="Proposed Vessel" v={c.proposedVessel?.name} />
              <Row k="Ship Owner Interview" v={<Badge value={c.shipOwnerInterviewResult} labels={SHIP_OWNER_STATUS} />} />
              <Row k="Ship Owner Interview Date" v={fmtDate(c.shipOwnerInterviewDate, true)} />
              <Row k="Confirmed Ship Owner" v={c.confirmedPrincipal?.name} />
            </dl>
          </Section>

          <Section title={`Interview History (${interviewRecords.length + soRecords.length})`}>
            {interviewRecords.length + soRecords.length === 0 ? (
              <p className="text-xs text-slate-400">No interviews recorded yet.</p>
            ) : (
              <ul className="space-y-1 text-[12px]">
                {[...interviewRecords, ...soRecords]
                  .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
                  .map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-2">
                      <span>{r.recordType === "INTERNAL_INTERVIEW" ? "Internal" : r.principalName || "Ship Owner"}</span>
                      <Badge value={r.result} />
                      <span className="text-[10.5px] text-slate-400">{fmtDate(r.createdAt)}</span>
                    </li>
                  ))}
              </ul>
            )}
          </Section>

          <Section title="Applications & Uploads">
            <ul className="space-y-1 text-[12px]">
              {c.submissions.map((s) => (
                <li key={s.id} className="flex justify-between">
                  <span className="font-mono">{s.submissionCode}</span>
                  <span className="text-slate-500">{fmtDate(s.createdAt)}</span>
                </li>
              ))}
              {c.submissions.length === 0 && <li className="text-slate-400">No uploads.</li>}
            </ul>
          </Section>
        </div>
      </div>

      {modal === "edit" && <CandidateFormModal candidate={c} ranks={ranks} onClose={() => setModal(null)} onDone={done("Candidate updated.")} />}
      {modal === "screen" && <ScreenModal candidate={c} onClose={() => setModal(null)} onDone={done("Screening recorded.")} />}
      {modal === "reject" && <RejectModal candidate={c} onClose={() => setModal(null)} onDone={done("Candidate rejected.")} />}
      {(modal === "interview" || modal === "schedule") && (
        <InterviewModal candidate={c} mode={modal === "schedule" ? "schedule" : "result"} ranks={ranks} shipOwners={shipOwners} onClose={() => setModal(null)} onDone={done("Interview recorded.")} />
      )}
      {modal === "so" && <ShipOwnerModal candidate={c} shipOwners={shipOwners} vessels={vessels} onClose={() => setModal(null)} onDone={done("Ship Owner updated.")} />}
      {modal === "submit" && <ShipOwnerStatusModal candidate={c} initial="SUBMITTED" onClose={() => setModal(null)} onDone={done("Submitted to Ship Owner.")} />}
      {modal === "soSchedule" && <ShipOwnerStatusModal candidate={c} initial="INTERVIEW_SCHEDULED" onClose={() => setModal(null)} onDone={done("Ship Owner interview scheduled.")} />}
      {modal === "soStatus" && <ShipOwnerStatusModal candidate={c} initial={c.shipOwnerInterviewResult} onClose={() => setModal(null)} onDone={done("Status updated.")} />}
      {modal === "decision" && <DecisionModal candidate={c} onClose={() => setModal(null)} onDone={done("Ship Owner decision recorded.")} />}
      {modal?.doc && <DocumentDecisionModal candidateId={c.id} row={modal.doc} mode={modal.mode} onClose={() => setModal(null)} onDone={done(`${modal.doc.documentType} ${modal.mode === "VERIFY" ? "verified" : "rejected"}.`)} />}
      {modal === "transfer" && (
        <TransferModal
          candidate={c}
          documents={documents}
          onClose={() => setModal(null)}
          onDone={(r) => {
            setModal(null);
            setTransferred(r);
            router.refresh();
          }}
        />
      )}
      {wa && <WhatsAppModal data={wa} onClose={() => setWa(null)} />}
    </div>
  );
}
