"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { APPLICATION_SOURCES, APPLICATION_STATUS, GENDERS } from "@/lib/recruitment-stages";
import { CandidateFormModal, RejectModal, ScreenModal } from "./modals";
import { Alert, Badge, Button, DataTable, Field, FilterBar, Modal, PageHeader, RowActions, Select, fmtDate, qs, toOptions, useApi } from "./ui";

const EMPTY = { search: "", rankId: "", nationality: "", status: "", from: "", to: "" };

function ReviewModal({ candidate, onClose, onDone }) {
  const { busy, msg, call } = useApi();
  const [status, setStatus] = useState(candidate.applicationStatus === "NEW_APPLICATION" ? "PENDING_REVIEW" : candidate.applicationStatus);
  return (
    <Modal
      title={`Review Application – ${candidate.fullName}`}
      subtitle={candidate.candidateCode}
      onClose={onClose}
      footer={
        <>
          <Button tone="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={busy}
            onClick={async () => {
              const r = await call(`/api/recruitment/candidates/${candidate.id}/actions`, "POST", { action: "APPLICATION_STATUS", applicationStatus: status });
              if (r) onDone();
            }}
          >
            Update Status
          </Button>
        </>
      }
    >
      <Alert msg={msg} />
      <Field label="Application Status">
        <Select
          value={status}
          onChange={setStatus}
          options={toOptions(APPLICATION_STATUS).filter((o) => ["NEW_APPLICATION", "PENDING_REVIEW", "UNDER_SCREENING"].includes(o.value))}
        />
      </Field>
      <p className="mt-2 text-[11px] text-slate-500">Use “Screen” to shortlist the candidate or reject them after screening.</p>
    </Modal>
  );
}

export default function CandidateDatabaseClient({ initial, ranks, nationalities, shipOwners, perms }) {
  const router = useRouter();
  const [rows, setRows] = useState(initial);
  const [filters, setFilters] = useState(EMPTY);
  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState(null); // { type, candidate }
  const [notice, setNotice] = useState(null);

  async function load(f = filters) {
    setLoading(true);
    try {
      const res = await fetch(`/api/recruitment/candidates?${qs({ view: "database", ...f })}`);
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
    { key: "candidateCode", label: "Candidate ID", render: (c) => <span className="font-mono text-[11.5px] font-semibold text-bringas-dark">{c.candidateCode}</span> },
    { key: "createdAt", label: "Registered", render: (c) => fmtDate(c.createdAt) },
    {
      key: "fullName",
      label: "Full Name",
      render: (c) => (
        <button type="button" onClick={() => router.push(`/recruitment/candidates/${c.id}`)} className="text-left hover:underline">
          <div className="font-semibold text-[#17243A]">{c.fullName}</div>
          {(c.firstName || c.lastName) && <div className="text-[10.5px] text-slate-400">{[c.firstName, c.lastName].filter(Boolean).join(" · ")}</div>}
        </button>
      )
    },
    { key: "birthDate", label: "Date of Birth", render: (c) => fmtDate(c.birthDate) },
    { key: "gender", label: "Gender", render: (c) => GENDERS[c.gender] || "-" },
    { key: "nationality", label: "Nationality" },
    {
      key: "phone",
      label: "Phone / WhatsApp",
      render: (c) => (
        <div>
          <div>{c.phone}</div>
          {c.whatsapp && c.whatsapp !== c.phone && <div className="text-[10.5px] text-slate-400">WA {c.whatsapp}</div>}
        </div>
      )
    },
    { key: "email", label: "Email" },
    { key: "rank", label: "Position Applied", render: (c) => c.rank?.name || "-" },
    {
      key: "prev",
      label: "Previous Vessel Experience",
      nowrap: false,
      render: (c) => <div className="max-w-[180px] truncate" title={c.previousVesselExperience || ""}>{c.previousVesselExperience || "-"}</div>
    },
    { key: "sea", label: "Sea Service", render: (c) => (c.seaServiceMonths != null ? `${c.seaServiceMonths} mo` : "-") },
    { key: "passportNo", label: "Passport No.", render: (c) => <span className="font-mono">{c.passportNo || "-"}</span> },
    { key: "source", label: "Source", render: (c) => APPLICATION_SOURCES[c.applicationSource] || c.applicationSource },
    { key: "status", label: "Application Status", render: (c) => <Badge value={c.applicationStatus} labels={APPLICATION_STATUS} /> },
    {
      key: "actions",
      label: "Action",
      align: "right",
      render: (c) =>
        c.stage === "REJECTED" ? (
          <RowActions actions={[{ label: "View", onClick: () => router.push(`/recruitment/candidates/${c.id}`) }]} />
        ) : (
          <RowActions
            actions={[
              { label: "View", onClick: () => router.push(`/recruitment/candidates/${c.id}`) },
              perms.manage && { label: "Edit", onClick: () => setModal({ type: "edit", c }) },
              perms.manage && { label: "Review", onClick: () => setModal({ type: "review", c }) },
              perms.manage && { label: "Screen", tone: "primary", onClick: () => setModal({ type: "screen", c }) },
              perms.manage && { label: "Reject", tone: "danger", onClick: () => setModal({ type: "reject", c }) }
            ]}
          />
        )
    }
  ];

  return (
    <div>
      <PageHeader title="Candidate Database" subtitle="Stage 1 • all applications received through the BringAs registration link and manual entry">
        {perms.manage && (
          <Button onClick={() => setModal({ type: "new" })}>
            <Plus className="h-4 w-4" /> Register Candidate
          </Button>
        )}
      </PageHeader>
      <Alert msg={notice} />
      <FilterBar
        filters={filters}
        setFilters={setFilters}
        onApply={(f) => load(f || filters)}
        ranks={ranks}
        nationalities={nationalities}
        statusOptions={toOptions(APPLICATION_STATUS)}
        statusLabel="Application statuses"
      />
      <DataTable columns={columns} rows={rows} loading={loading} />

      {modal?.type === "new" && (
        <CandidateFormModal
          ranks={ranks}
          shipOwners={shipOwners}
          onClose={() => setModal(null)}
          onDone={(r) => done(`Candidate ${r.candidate.candidateCode} ${r.created ? "registered" : "already exists and was updated"}.`)()}
        />
      )}
      {modal?.type === "edit" && <CandidateFormModal candidate={modal.c} ranks={ranks} onClose={() => setModal(null)} onDone={done("Candidate updated.")} />}
      {modal?.type === "review" && <ReviewModal candidate={modal.c} onClose={() => setModal(null)} onDone={done("Application status updated.")} />}
      {modal?.type === "screen" && <ScreenModal candidate={modal.c} onClose={() => setModal(null)} onDone={done(`${modal.c.fullName} processed.`)} />}
      {modal?.type === "reject" && <RejectModal candidate={modal.c} onClose={() => setModal(null)} onDone={done(`${modal.c.fullName} rejected.`)} />}
    </div>
  );
}
