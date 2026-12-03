"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { INTERNAL_INTERVIEW_STATUS } from "@/lib/recruitment-stages";
import { InterviewModal, RejectModal, ShipOwnerModal } from "./modals";
import { Alert, Badge, Button, DataTable, FilterBar, Modal, PageHeader, RowActions, fmtDate, qs, toOptions, useApi } from "./ui";

const EMPTY = { search: "", rankId: "", nationality: "", status: "", from: "", to: "" };

function MoveModal({ candidate, onClose, onDone }) {
  const { busy, msg, call } = useApi();
  return (
    <Modal
      title="Move to Ship Owner Candidate Database"
      subtitle={`${candidate.candidateCode} • ${candidate.fullName}`}
      onClose={onClose}
      footer={
        <>
          <Button tone="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={busy}
            onClick={async () => {
              const r = await call(`/api/recruitment/candidates/${candidate.id}/actions`, "POST", { action: "MOVE_TO_SHIP_OWNER" });
              if (r) onDone();
            }}
          >
            Confirm Move
          </Button>
        </>
      }
    >
      <Alert msg={msg} />
      <p className="text-xs text-slate-600">
        The candidate passed the internal interview and will appear in{" "}
        <strong>{candidate.proposedPrincipal?.name} Candidates</strong>. The record is moved, not copied, and the Ship Owner
        can still be changed until transfer.
      </p>
    </Modal>
  );
}

export default function ScreenedCandidatesClient({ initial, ranks, nationalities, shipOwners, vessels, perms }) {
  const router = useRouter();
  const [rows, setRows] = useState(initial);
  const [filters, setFilters] = useState(EMPTY);
  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState(null);
  const [notice, setNotice] = useState(null);

  async function load(f = filters) {
    setLoading(true);
    try {
      const res = await fetch(`/api/recruitment/candidates?${qs({ view: "screened", ...f })}`);
      const data = await res.json();
      if (res.ok) setRows(data.candidates);
    } finally {
      setLoading(false);
    }
  }
  const done = (text) => () => {
    setModal(null);
    setNotice({ type: "success", text });
    load();
    router.refresh();
  };

  const columns = [
    { key: "id", label: "Candidate ID", render: (c) => <span className="font-mono text-[11.5px] font-semibold text-bringas-dark">{c.candidateCode}</span> },
    {
      key: "name",
      label: "Candidate Name",
      render: (c) => (
        <button type="button" onClick={() => router.push(`/recruitment/candidates/${c.id}`)} className="font-semibold text-[#17243A] hover:underline">
          {c.fullName}
        </button>
      )
    },
    { key: "pos", label: "Position Applied", render: (c) => c.rank?.name || "-" },
    { key: "nationality", label: "Nationality" },
    { key: "contact", label: "Contact Number", render: (c) => c.whatsapp || c.phone },
    { key: "sd", label: "Screening Date", render: (c) => fmtDate(c.screeningDate) },
    { key: "sr", label: "Screening Result", render: (c) => <Badge value={c.screeningResult} /> },
    {
      key: "is",
      label: "Interview Status",
      render: (c) => (
        <div>
          <Badge value={c.internalInterviewResult} labels={INTERNAL_INTERVIEW_STATUS} />
          {c.internalInterviewDate && <div className="text-[10.5px] text-slate-400">{fmtDate(c.internalInterviewDate, true)}</div>}
        </div>
      )
    },
    {
      key: "so",
      label: "Proposed Ship Owner",
      render: (c) => (c.proposedPrincipal ? <span>{c.proposedPrincipal.name} <span className="text-[10px] text-amber-600">(provisional)</span></span> : <span className="text-slate-400">Not set</span>)
    },
    {
      key: "actions",
      label: "Action",
      align: "right",
      render: (c) => (
        <RowActions
          actions={[
            { label: "View", onClick: () => router.push(`/recruitment/candidates/${c.id}`) },
            perms.manage && { label: "Schedule", title: "Schedule Interview", onClick: () => setModal({ type: "schedule", c }) },
            perms.manage && { label: "Results", title: "Enter Interview Results", onClick: () => setModal({ type: "result", c }) },
            perms.manage && { label: "Ship Owner", title: "Edit Proposed Ship Owner", onClick: () => setModal({ type: "so", c }) },
            perms.manage &&
              c.internalInterviewResult === "PASSED" &&
              c.proposedPrincipalId && { label: "Move to Ship Owner", tone: "primary", onClick: () => setModal({ type: "move", c }) },
            perms.manage && { label: "Reject", tone: "danger", onClick: () => setModal({ type: "reject", c }) }
          ]}
        />
      )
    }
  ];

  return (
    <div>
      <PageHeader title="Screened Candidates" subtitle="Stage 2 • internal interviews and provisional Ship Owner assignment" />
      <Alert msg={notice} />
      <FilterBar
        filters={filters}
        setFilters={setFilters}
        onApply={(f) => load(f || filters)}
        ranks={ranks}
        nationalities={nationalities}
        statusOptions={toOptions(INTERNAL_INTERVIEW_STATUS)}
        statusLabel="Interview statuses"
      />
      <DataTable columns={columns} rows={rows} loading={loading} empty="No screened candidates." />

      {(modal?.type === "schedule" || modal?.type === "result") && (
        <InterviewModal
          candidate={modal.c}
          mode={modal.type}
          ranks={ranks}
          shipOwners={shipOwners}
          onClose={() => setModal(null)}
          onDone={done("Interview recorded.")}
        />
      )}
      {modal?.type === "so" && (
        <ShipOwnerModal candidate={modal.c} shipOwners={shipOwners} vessels={vessels} onClose={() => setModal(null)} onDone={done("Proposed Ship Owner updated.")} />
      )}
      {modal?.type === "move" && (
        <MoveModal candidate={modal.c} onClose={() => setModal(null)} onDone={done(`${modal.c.fullName} moved to ${modal.c.proposedPrincipal?.name} Candidates.`)} />
      )}
      {modal?.type === "reject" && <RejectModal candidate={modal.c} onClose={() => setModal(null)} onDone={done(`${modal.c.fullName} rejected.`)} />}
    </div>
  );
}
