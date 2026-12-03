"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ship } from "lucide-react";
import { FINAL_STATUS, INTERNAL_INTERVIEW_STATUS, SHIP_OWNER_STATUS } from "@/lib/recruitment-stages";
import { DecisionModal, RejectModal, ShipOwnerModal, ShipOwnerStatusModal } from "./modals";
import { Alert, Badge, DataTable, FilterBar, PageHeader, RowActions, fmtDate, qs, toOptions } from "./ui";

const EMPTY = { search: "", rankId: "", nationality: "", status: "", from: "", to: "" };

export default function ShipOwnerCandidatesClient({ shipOwner, initial, ranks, nationalities, shipOwners, vessels, perms }) {
  const router = useRouter();
  const [rows, setRows] = useState(initial);
  const [filters, setFilters] = useState(EMPTY);
  const [applied, setApplied] = useState(EMPTY);
  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState(null);
  const [notice, setNotice] = useState(null);

  async function load(f = filters) {
    setLoading(true);
    try {
      const res = await fetch(`/api/recruitment/candidates?${qs({ view: "shipowner", principalId: shipOwner.id, ...f })}`);
      const data = await res.json();
      if (res.ok) {
        setRows(data.candidates);
        setApplied(f);
      }
    } finally {
      setLoading(false);
    }
  }
  const done = (text) => () => {
    setModal(null);
    setNotice({ type: "success", text });
    load(applied);
    router.refresh();
  };
  const closedView = ["TRANSFERRED", "REJECTED"].includes(applied.status);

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
    { key: "pos", label: "Position", render: (c) => c.recommendedRank?.name || c.rank?.name || "-" },
    { key: "nationality", label: "Nationality" },
    { key: "vessel", label: "Proposed Vessel", render: (c) => c.proposedVessel?.name || <span className="text-slate-400">Not determined</span> },
    { key: "ii", label: "Internal Interview", render: (c) => <Badge value={c.internalInterviewResult} labels={INTERNAL_INTERVIEW_STATUS} /> },
    { key: "so", label: "Ship Owner Interview", render: (c) => <Badge value={c.shipOwnerInterviewResult} labels={SHIP_OWNER_STATUS} /> },
    { key: "sod", label: "Interview Date", render: (c) => fmtDate(c.shipOwnerInterviewDate, true) },
    {
      key: "docs",
      label: "Document Verification",
      render: (c) =>
        c.stage === "SHIP_OWNER_POOL" ? (
          <span className="text-slate-400">After interview</span>
        ) : c.documentProgress ? (
          <span className={`font-semibold ${c.documentProgress.done ? "text-bringas-dark" : "text-amber-700"}`}>
            {c.documentProgress.verified}/{c.documentProgress.required} Verified
          </span>
        ) : (
          <Badge value={c.documentsStatus} />
        )
    },
    { key: "final", label: "Final Recruitment Status", render: (c) => <Badge value={c.stage} labels={FINAL_STATUS} /> },
    ...(applied.status === "TRANSFERRED" ? [{ key: "crew", label: "Crew ID", render: (c) => <span className="font-mono font-semibold">{c.crew?.crewCode || "-"}</span> }] : []),
    {
      key: "actions",
      label: "Action",
      align: "right",
      render: (c) => {
        const view = { label: "View Profile", onClick: () => router.push(`/recruitment/candidates/${c.id}`) };
        if (closedView || c.stage === "TRANSFERRED" || c.stage === "REJECTED") return <RowActions actions={[view]} />;
        const pool = c.stage === "SHIP_OWNER_POOL";
        return (
          <RowActions
            actions={[
              view,
              pool && perms.manage && c.shipOwnerInterviewResult === "PENDING_SUBMISSION" && {
                label: "Submit to Ship Owner",
                tone: "primary",
                onClick: () => setModal({ type: "status", c, initial: "SUBMITTED" })
              },
              pool && (perms.manage || perms.decide) && { label: "Schedule Interview", onClick: () => setModal({ type: "status", c, initial: "INTERVIEW_SCHEDULED" }) },
              pool && perms.decide && { label: "Enter Result", tone: "primary", onClick: () => setModal({ type: "decision", c }) },
              pool && (perms.manage || perms.decide) && { label: "Update Status", onClick: () => setModal({ type: "status", c, initial: c.shipOwnerInterviewResult }) },
              !pool && { label: "Check Documents", tone: "primary", onClick: () => router.push(`/recruitment/candidates/${c.id}#documents`) },
              perms.manage && { label: "Ship Owner", title: "Reassign Ship Owner", onClick: () => setModal({ type: "so", c }) },
              perms.manage && { label: "Reject", tone: "danger", onClick: () => setModal({ type: "reject", c }) }
            ]}
          />
        );
      }
    }
  ];

  return (
    <div>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            {shipOwner.logoUrl ? <img src={shipOwner.logoUrl} alt="" className="h-6 w-6 object-contain" /> : <Ship className="h-5 w-5 text-bringas" />}
            {shipOwner.name} Candidates
          </span>
        }
        subtitle="Stage 3–6 • Ship Owner review, interview decision, document verification and transfer"
      />
      <Alert msg={notice} />
      <FilterBar
        filters={filters}
        setFilters={setFilters}
        onApply={(f) => load(f || filters)}
        ranks={ranks}
        nationalities={nationalities}
        statusOptions={[
          ...toOptions(SHIP_OWNER_STATUS).filter((o) => o.value !== "REJECTED"),
          { value: "TRANSFERRED", label: "Transferred (history)" },
          { value: "REJECTED", label: "Rejected (history)" }
        ]}
        statusLabel="Ship Owner statuses"
      />
      <DataTable columns={columns} rows={rows} loading={loading} empty={`No candidates assigned to ${shipOwner.name}.`} />

      {modal?.type === "status" && <ShipOwnerStatusModal candidate={modal.c} initial={modal.initial} onClose={() => setModal(null)} onDone={done("Ship Owner status updated.")} />}
      {modal?.type === "decision" && <DecisionModal candidate={modal.c} onClose={() => setModal(null)} onDone={done("Ship Owner decision recorded.")} />}
      {modal?.type === "so" && <ShipOwnerModal candidate={modal.c} shipOwners={shipOwners} vessels={vessels} onClose={() => setModal(null)} onDone={done("Ship Owner updated.")} />}
      {modal?.type === "reject" && <RejectModal candidate={modal.c} onClose={() => setModal(null)} onDone={done(`${modal.c.fullName} rejected.`)} />}
    </div>
  );
}
