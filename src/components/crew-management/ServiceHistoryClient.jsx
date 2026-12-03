"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import {
  SERVICE_COLUMNS,
  SERVICE_STATUS_LABEL,
  filterServiceHistory,
  fmtDate,
  sortRows,
  uniqueValues
} from "@/lib/crew-management-filters";
import {
  Badge,
  DataTable,
  ErrorBox,
  ExportButtons,
  Field,
  FilterSelect,
  Modal,
  PageHeader,
  Pagination,
  SERVICE_TONE,
  SearchInput,
  btnPrimary,
  btnSecondary,
  inputCls,
  sendJson,
  tdCls,
  toDateInput
} from "./ui";

function PlannedDate({ value, planned }) {
  if (!value) return <span className="text-slate-400">–</span>;
  return (
    <span title={planned ? "Planned date (not yet confirmed)" : undefined}>
      {fmtDate(value)}
      {planned && <span className="ml-1 text-[10px] italic text-slate-400">planned</span>}
    </span>
  );
}

function SignOffModal({ record, onClose, onSaved }) {
  const [form, setForm] = useState({
    actualSignOffDate: record.signOffIsPlanned ? "" : toDateInput(record.signOffDate),
    signOffPort: record.signOffPort,
    signOffReason: record.signOffReason
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const payload = { signOffPort: form.signOffPort, signOffReason: form.signOffReason };
    if (form.actualSignOffDate) payload.actualSignOffDate = form.actualSignOffDate;
    const res = await sendJson(`/api/crew-management/service/${record.id}`, "PATCH", payload);
    setSaving(false);
    if (!res.ok) return setError(res.error);
    onSaved();
  }

  return (
    <Modal
      title="Sign-Off Details"
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnSecondary} onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="signoff-form" className={btnPrimary} disabled={saving}>
            {saving ? "Saving..." : "Save"}
          </button>
        </>
      }
    >
      <form id="signoff-form" onSubmit={submit} noValidate>
        <ErrorBox message={error} />
        <p className="mb-3 text-[11px] text-slate-500">
          {record.crewName} ({record.crewCode}) · {record.position} on {record.vessel} · signed on {fmtDate(record.signOnDate)}.
          Vessel, position and sign-on details are part of the service record and cannot be changed.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Sign-Off Date">
            <input type="date" className={inputCls} value={form.actualSignOffDate} onChange={set("actualSignOffDate")} min={toDateInput(record.signOnDate)} />
          </Field>
          <Field label="Sign-Off Port">
            <input className={inputCls} value={form.signOffPort} onChange={set("signOffPort")} placeholder="e.g. Miami, USA" />
          </Field>
          <Field label="Sign-Off Reason" span={2}>
            <input className={inputCls} value={form.signOffReason} onChange={set("signOffReason")} placeholder="e.g. End of contract" />
          </Field>
        </div>
      </form>
    </Modal>
  );
}

export default function ServiceHistoryClient({ rows, initialCrewId, canEditSignOff, canExport, shipOwnerName }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [crewId, setCrewId] = useState(initialCrewId);
  const [filters, setFilters] = useState({ vessel: "", position: "", status: "" });
  // Most recent service first by default
  const [sort, setSort] = useState({ key: "signOnDate", dir: "desc" });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [editing, setEditing] = useState(null);

  const columns = [
    { key: "no", label: "No.", sortable: false },
    ...SERVICE_COLUMNS,
    ...(canEditSignOff ? [{ key: "actions", label: "Actions", sortable: false }] : [])
  ];

  const options = useMemo(
    () => ({
      vessel: uniqueValues(rows, "vessel"),
      position: uniqueValues(rows, "position"),
      status: Object.entries(SERVICE_STATUS_LABEL).map(([value, label]) => ({ value, label }))
    }),
    [rows]
  );

  const visible = useMemo(
    () => sortRows(filterServiceHistory(rows, { q, crewId, ...filters }), sort.key, sort.dir),
    [rows, q, crewId, filters, sort]
  );
  const pages = Math.max(1, Math.ceil(visible.length / pageSize));
  const current = Math.min(page, pages);
  const pageRows = visible.slice((current - 1) * pageSize, current * pageSize);
  const crewRecord = crewId ? rows.find((r) => r.crewId === crewId) : null;

  const setFilter = (key) => (value) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };

  return (
    <div>
      <PageHeader
        title="Service History"
        description={`Complete service record of crew on ${shipOwnerName || "this Ship Owner"} vessels. Each assignment is kept as a separate record.`}
        actions={canExport && <ExportButtons dataset="service" params={{ q, crewId, ...filters, sort: sort.key, dir: sort.dir }} />}
      />

      {crewId && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-md border border-[#17803A]/20 bg-[#17803A]/[0.04] px-3 py-2 text-xs text-[#17243A]">
          {crewRecord ? (
            <>
              Showing the service history of
              <Link href={`/crew-management/profile/${crewId}`} className="font-semibold text-[#17803A] hover:underline">
                {crewRecord.crewName} ({crewRecord.crewCode})
              </Link>
            </>
          ) : (
            <>
              This crew member has no service record on {shipOwnerName || "this Ship Owner"} vessels yet.
              <Link href={`/crew-management/profile/${crewId}`} className="font-semibold text-[#17803A] hover:underline">
                Back to profile
              </Link>
            </>
          )}
          <button
            type="button"
            className="ml-auto text-[11px] font-medium text-slate-500 hover:text-[#17803A]"
            onClick={() => {
              setCrewId("");
              router.replace("/crew-management/service-history");
            }}
          >
            Show all crew
          </button>
        </div>
      )}

      <div className="overflow-hidden rounded-[10px] border border-slate-200 bg-white">
        <div className="flex flex-col gap-2 border-b border-slate-200 px-4 py-3 lg:flex-row lg:items-center">
          <SearchInput
            value={q}
            onChange={(v) => {
              setQ(v);
              setPage(1);
            }}
            placeholder="Search by crew name or Crew ID"
          />
          <div className="flex flex-wrap gap-2">
            <FilterSelect label="Vessels" value={filters.vessel} onChange={setFilter("vessel")} options={options.vessel} />
            <FilterSelect label="Positions" value={filters.position} onChange={setFilter("position")} options={options.position} />
            <FilterSelect label="Statuses" value={filters.status} onChange={setFilter("status")} options={options.status} />
          </div>
          <span className="text-[11px] text-slate-500 lg:ml-auto">
            {visible.length} of {rows.length} records
          </span>
        </div>

        <DataTable
          columns={columns}
          rows={pageRows}
          sort={sort}
          onSort={(key) =>
            setSort((s) => ({ key, dir: s.key === key ? (s.dir === "asc" ? "desc" : "asc") : key.endsWith("Date") ? "desc" : "asc" }))
          }
          startIndex={(current - 1) * pageSize}
          empty={rows.length === 0 ? "No service records on this Ship Owner's vessels yet." : "No service records match the current search or filters."}
          renderRow={(r, i, zebra) => (
            <tr key={r.id} className={`${zebra} border-b border-slate-100`}>
              <td className={`${tdCls} text-slate-500`}>{i + 1}</td>
              <td className={tdCls}>
                <Link href={`/crew-management/profile/${r.crewId}`} className="font-medium text-[#17803A] hover:underline">
                  {r.crewCode}
                </Link>
              </td>
              <td className={`${tdCls} font-medium`}>{r.crewName}</td>
              <td className={tdCls}>{r.vessel}</td>
              <td className={tdCls}>{r.position || "–"}</td>
              <td className={tdCls}>
                <PlannedDate value={r.signOnDate} planned={r.signOnIsPlanned} />
              </td>
              <td className={tdCls}>
                <PlannedDate value={r.signOffDate} planned={r.signOffIsPlanned} />
              </td>
              <td className={tdCls}>{r.signOnPort || "–"}</td>
              <td className={tdCls}>{r.signOffPort || "–"}</td>
              <td className={tdCls}>{r.contractPeriod || "–"}</td>
              <td className={`${tdCls} max-w-[200px] truncate`} title={r.signOffReason}>
                {r.signOffReason || "–"}
              </td>
              <td className={tdCls}>
                <Badge tone={SERVICE_TONE[r.status]}>{SERVICE_STATUS_LABEL[r.status] || r.status}</Badge>
              </td>
              {canEditSignOff && (
                <td className={tdCls}>
                  {r.status === "SIGNED_OFF" ? (
                    <button
                      type="button"
                      onClick={() => setEditing(r)}
                      className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-[#17803A]"
                      title="Record sign-off date, port and reason"
                    >
                      <Pencil className="h-3 w-3" />
                      Sign-off details
                    </button>
                  ) : (
                    <span className="text-slate-300">–</span>
                  )}
                </td>
              )}
            </tr>
          )}
        />
        <Pagination
          page={current}
          pageSize={pageSize}
          total={visible.length}
          onPage={setPage}
          onPageSize={(n) => {
            setPageSize(n);
            setPage(1);
          }}
        />
      </div>

      {editing && (
        <SignOffModal
          record={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
