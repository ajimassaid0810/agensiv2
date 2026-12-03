"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EMPLOYMENT_TYPE, SCHEDULE_STATUS } from "@/lib/recruitment-stages";
import { Alert, Badge, Button, DataTable, Field, Modal, PageHeader, RowActions, Select, fmtDate, inputCls, qs, toDateInput, toOptions, useApi } from "@/components/recruitment/ui";

function ScheduleModal({ schedule: s, vessels, ranks, onClose, onDone }) {
  const { busy, msg, call } = useApi();
  const [f, setF] = useState({
    vesselId: s.vesselId || "",
    rankId: s.rankId || "",
    signOnPort: s.signOnPort || "",
    signOffPort: s.signOffPort || "",
    signOnDate: toDateInput(s.signOnDate),
    signOffDate: toDateInput(s.signOffDate),
    employmentType: s.employmentType,
    remarks: s.remarks || ""
  });
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const confirmed = ["CONFIRMED", "READY_FOR_SIGN_ON"].includes(s.status);
  const run = async (action) => {
    const r = await call(`/api/crew-scheduling/${s.id}`, "PATCH", { action, ...f });
    if (r) onDone(action);
  };
  const ownVessels = vessels.filter((v) => v.principalId === s.principalId);

  return (
    <Modal
      wide
      title={`Crew Scheduling – ${s.crew.fullName}`}
      subtitle={`Crew ID ${s.crew.crewCode} • ${s.principal.name}${s.candidate ? ` • from candidate ${s.candidate.candidateCode}` : ""}`}
      onClose={onClose}
      footer={
        <>
          <Button tone="outline" onClick={onClose}>Close</Button>
          {s.status !== "CANCELLED" && <Button tone="danger" disabled={busy} onClick={() => run("CANCEL")}>Cancel Schedule</Button>}
          {!confirmed && <Button tone="outline" disabled={busy} onClick={() => run("SAVE")}>Save</Button>}
          {confirmed && <Button tone="outline" disabled={busy} onClick={() => run("RESCHEDULE")}>Reschedule</Button>}
          {!confirmed && s.status !== "CANCELLED" && <Button disabled={busy} onClick={() => run("CONFIRM")}>Confirm Schedule</Button>}
          {s.status === "CONFIRMED" && <Button tone="navy" disabled={busy} onClick={() => run("READY")}>Mark Ready for Sign-On</Button>}
        </>
      }
    >
      <Alert msg={msg} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Vessel *"><Select value={f.vesselId} onChange={set("vesselId")} placeholder="Select vessel" options={ownVessels.map((v) => ({ value: v.id, label: v.name }))} /></Field>
        <Field label="Rank *"><Select value={f.rankId} onChange={set("rankId")} placeholder="Select rank" options={ranks.map((r) => ({ value: r.id, label: r.name }))} /></Field>
        <Field label="Employment Type"><Select value={f.employmentType} onChange={set("employmentType")} options={toOptions(EMPLOYMENT_TYPE)} /></Field>
        <Field label="Sign-On Port"><input className={inputCls} value={f.signOnPort} onChange={(e) => set("signOnPort")(e.target.value)} /></Field>
        <Field label="Sign-On Date *"><input type="date" className={inputCls} value={f.signOnDate} onChange={(e) => set("signOnDate")(e.target.value)} /></Field>
        <div />
        <Field label="Sign-Off Port"><input className={inputCls} value={f.signOffPort} onChange={(e) => set("signOffPort")(e.target.value)} /></Field>
        <Field label="Sign-Off Date *"><input type="date" className={inputCls} value={f.signOffDate} onChange={(e) => set("signOffDate")(e.target.value)} /></Field>
        <div />
        <Field label="Remarks" span={3}><textarea rows={2} className={inputCls} value={f.remarks} onChange={(e) => set("remarks")(e.target.value)} /></Field>
      </div>
      <p className="mt-3 text-[11px] text-slate-500">
        Employment Type is set automatically from this Ship Owner&apos;s service history (Rehire when the crew has served them before).
        Confirming creates or updates the planned assignment in Crew Operations. The crew is never marked onboard from here; sign-on is recorded in Crew Operations.
      </p>
    </Modal>
  );
}

export default function CrewSchedulingClient({ initial, vessels, ranks, canManage }) {
  const router = useRouter();
  const [rows, setRows] = useState(initial);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const [edit, setEdit] = useState(null);
  const [notice, setNotice] = useState(null);

  async function load(next = { search, status }) {
    setLoading(true);
    try {
      const res = await fetch(`/api/crew-scheduling?${qs(next)}`);
      const data = await res.json();
      if (res.ok) setRows(data.schedules);
    } finally {
      setLoading(false);
    }
  }

  const columns = [
    { key: "crew", label: "Crew ID", render: (s) => <span className="font-mono text-[11.5px] font-semibold text-bringas-dark">{s.crew.crewCode}</span> },
    { key: "name", label: "Crew Name", render: (s) => <Link href={`/crews/${s.crew.id}`} className="font-semibold text-[#17243A] hover:underline">{s.crew.fullName}</Link> },
    { key: "rank", label: "Rank", render: (s) => s.rank?.name || "-" },
    { key: "so", label: "Ship Owner", render: (s) => s.principal.name },
    { key: "vessel", label: "Vessel", render: (s) => s.vessel?.name || <span className="text-slate-400">Not set</span> },
    { key: "on", label: "Sign-On", render: (s) => <div>{fmtDate(s.signOnDate)}<div className="text-[10.5px] text-slate-400">{s.signOnPort || ""}</div></div> },
    { key: "off", label: "Sign-Off", render: (s) => <div>{fmtDate(s.signOffDate)}<div className="text-[10.5px] text-slate-400">{s.signOffPort || ""}</div></div> },
    { key: "emp", label: "Employment Type", render: (s) => <Badge value={s.employmentType} labels={EMPLOYMENT_TYPE} /> },
    { key: "status", label: "Scheduling Status", render: (s) => <Badge value={s.status} labels={SCHEDULE_STATUS} /> },
    {
      key: "ops",
      label: "Crew Operations",
      render: (s) => (s.assignment ? <Link href={`/assignments/${s.assignment.id}`} className="font-mono text-[11px] text-bringas hover:underline">{s.assignment.assignmentCode}</Link> : <span className="text-slate-400">-</span>)
    },
    { key: "remarks", label: "Remarks", render: (s) => <div className="max-w-[160px] truncate" title={s.remarks || ""}>{s.remarks || "-"}</div> },
    {
      key: "actions",
      label: "Action",
      align: "right",
      render: (s) => {
        const locked = s.assignment && ["ONBOARD", "SIGNED_OFF"].includes(s.assignment.status);
        return <RowActions actions={[canManage && !locked && { label: "Schedule", tone: "primary", onClick: () => setEdit(s) }, { label: "Profile", onClick: () => router.push(`/crews/${s.crew.id}`) }]} />;
      }
    }
  ];

  return (
    <div>
      <PageHeader title="Crew Scheduling" subtitle="Crew transferred from Recruitment, waiting for vessel and sign-on planning" />
      <Alert msg={notice} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          load();
        }}
        className="mb-3 flex flex-wrap gap-2 rounded-lg border border-slate-200 bg-white p-2.5"
      >
        <input className={`${inputCls} max-w-xs`} placeholder="Search crew name or Crew ID" value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="w-52"><Select value={status} onChange={setStatus} placeholder="All statuses" options={toOptions(SCHEDULE_STATUS)} /></div>
        <Button type="submit">Search</Button>
      </form>
      <DataTable columns={columns} rows={rows} loading={loading} empty="No crew waiting for scheduling." />
      {edit && (
        <ScheduleModal
          schedule={edit}
          vessels={vessels}
          ranks={ranks}
          onClose={() => setEdit(null)}
          onDone={(action) => {
            setEdit(null);
            setNotice({ type: "success", text: { SAVE: "Schedule saved.", CONFIRM: "Schedule confirmed; Crew Operations updated.", RESCHEDULE: "Schedule rescheduled.", READY: "Crew marked Ready for Sign-On.", CANCEL: "Schedule cancelled." }[action] });
            load();
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
