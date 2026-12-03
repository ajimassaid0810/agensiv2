"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown, CalendarCheck, Search, Ship, X } from "lucide-react";

// Badge labels map 1:1 to existing statuses (expiry statuses + verification "pending").
const STATUS_META = {
  EXPIRED: { label: "Expired", cls: "border-red-200 bg-red-50 text-red-700" },
  CRITICAL: { label: "Critical", cls: "border-orange-200 bg-orange-50 text-orange-700" },
  WARNING: { label: "Expiring Soon", cls: "border-amber-200 bg-amber-50 text-amber-800" },
  SAFE: { label: "Valid", cls: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  NO_EXPIRY: { label: "Valid", cls: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  NOT_AVAILABLE: { label: "Not Available", cls: "border-slate-200 bg-slate-100 text-slate-600" }
};
// Sort order: most urgent first
const STATUS_RANK = { EXPIRED: 0, CRITICAL: 1, NOT_AVAILABLE: 2, WARNING: 3, SAFE: 4, NO_EXPIRY: 4 };

const COLUMNS = [
  { key: "crewCode", label: "Crew ID" },
  { key: "crewName", label: "Crew Name" },
  { key: "signOnDate", label: "Sign-On Date" },
  { key: "position", label: "Position" },
  { key: "port", label: "Port" },
  { key: "vessel", label: "Vessel" },
  { key: "medicalStatus", label: "Medical Status" },
  { key: "visaStatus", label: "Visa Status" }
];

function fmtDate(iso) {
  if (!iso) return "-";
  return new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function compare(a, b, key, dir) {
  const sign = dir === "desc" ? -1 : 1;
  if (key === "medicalStatus" || key === "visaStatus") return sign * (STATUS_RANK[a[key]] - STATUS_RANK[b[key]]);
  const va = a[key] || "";
  const vb = b[key] || "";
  if (!va && vb) return 1; // empty values always last
  if (va && !vb) return -1;
  return sign * String(va).localeCompare(String(vb), undefined, { numeric: true, sensitivity: "base" });
}

export default function OnboardDashboardClient({ data, canOpenCrew = false }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState({ key: "signOnDate", dir: "desc" });

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q ? data.rows.filter((r) => r.crewName.toLowerCase().includes(q)) : data.rows;
    return [...filtered].sort((a, b) => compare(a, b, sort.key, sort.dir));
  }, [data.rows, query, sort]);

  function toggleSort(key) {
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));
  }

  return (
    <div className="space-y-5">
      {/* Summary cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:max-w-2xl">
        <SummaryCard
          icon={Ship}
          title="Total Crew Currently Onboard"
          description="Crew members currently onboard across all vessels."
          value={data.onboardCount}
        />
        <SummaryCard
          icon={CalendarCheck}
          title="Crew Onboarded This Month"
          description={`Crew who signed on in ${data.monthLabel}.`}
          value={data.onboardedThisMonth}
        />
      </div>

      {/* Crew Onboard Overview */}
      <section className="rounded-[10px] border border-slate-200 bg-white">
        <div className="flex flex-col gap-2 border-b border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-semibold text-[#17243A]">Crew Onboard Overview</h2>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setQuery("")}
              placeholder="Search by Crew Name..."
              aria-label="Search by Crew Name"
              className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-8 text-xs text-[#17243A] outline-none placeholder:text-slate-400 focus:border-[#17803A] focus:ring-2 focus:ring-[#17803A]/20 [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="max-h-[560px] overflow-auto">
          <table className="min-w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 bg-[#F4F7F5] text-[11px] font-semibold text-[#17243A]">
              <tr>
                {COLUMNS.map((c) => {
                  const active = sort.key === c.key;
                  const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
                  return (
                    <th
                      key={c.key}
                      scope="col"
                      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
                      className="whitespace-nowrap border-b border-slate-300 px-3 py-2"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSort(c.key)}
                        className={`inline-flex items-center gap-1 hover:text-[#17803A] ${active ? "text-[#17803A]" : ""}`}
                      >
                        {c.label}
                        <Icon className={`h-3 w-3 ${active ? "" : "text-slate-400"}`} />
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="text-[#17243A]">
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={COLUMNS.length} className="px-3 py-10 text-center text-slate-500">
                    {data.rows.length === 0
                      ? "No crew are currently onboard for this Ship Owner."
                      : `No crew found matching "${query.trim()}".`}
                  </td>
                </tr>
              ) : (
                visible.map((r, i) => (
                  <tr
                    key={r.id}
                    className={`border-b border-slate-100 hover:bg-[#17803A]/[0.04] ${i % 2 ? "bg-slate-50/60" : "bg-white"}`}
                  >
                    <td className="whitespace-nowrap px-3 py-1.5 font-mono text-[11px] text-slate-600">{r.crewCode}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 font-medium">
                      {canOpenCrew ? (
                        <Link href={`/crew-management/profile/${r.crewId}`} className="hover:text-[#17803A] hover:underline">
                          {r.crewName}
                        </Link>
                      ) : (
                        r.crewName
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5">{fmtDate(r.signOnDate)}</td>
                    <td className="whitespace-nowrap px-3 py-1.5">{r.position || "-"}</td>
                    <td className="whitespace-nowrap px-3 py-1.5">{r.port || "-"}</td>
                    <td className="whitespace-nowrap px-3 py-1.5">{r.vessel || "-"}</td>
                    <td className="whitespace-nowrap px-3 py-1.5">
                      <StatusBadge status={r.medicalStatus} pending={r.medicalPending} />
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5">
                      <StatusBadge status={r.visaStatus} pending={r.visaPending} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-slate-200 px-4 py-2 text-[11px] text-slate-500">
          Showing {visible.length} of {data.rows.length} onboard crew
        </div>
      </section>
    </div>
  );
}

function SummaryCard({ icon: Icon, title, description, value }) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-[10px] border border-slate-200 bg-white px-4 py-3">
      <div className="min-w-0">
        <div className="text-xs font-semibold text-[#17243A]">{title}</div>
        <div className="mt-0.5 text-[11px] text-slate-500">{description}</div>
        <div className="mt-2 text-2xl font-semibold leading-none text-[#17243A]">{value}</div>
      </div>
      <div className="rounded-md bg-[#17803A]/10 p-2 text-[#17803A]">
        <Icon className="h-4 w-4" />
      </div>
    </div>
  );
}

function StatusBadge({ status, pending }) {
  const meta = STATUS_META[status] || STATUS_META.NOT_AVAILABLE;
  return (
    <span className="inline-flex items-center gap-1">
      <span className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-medium leading-none ${meta.cls}`}>
        {meta.label}
      </span>
      {pending && (
        <span
          className="inline-flex rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium leading-none text-blue-700"
          title="A new document for this category is awaiting verification"
        >
          Pending
        </span>
      )}
    </span>
  );
}
