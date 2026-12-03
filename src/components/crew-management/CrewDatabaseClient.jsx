"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, Pencil, UserPlus } from "lucide-react";
import {
  CREW_DB_COLUMNS,
  EMPLOYMENT_STATUS_LABEL,
  filterCrewDatabase,
  fmtDate,
  sortRows,
  uniqueValues
} from "@/lib/crew-management-filters";
import CrewFormModal from "./CrewFormModal";
import {
  Badge,
  DataTable,
  EMPLOYMENT_TONE,
  ExportButtons,
  FilterSelect,
  PageHeader,
  Pagination,
  SearchInput,
  btnPrimary,
  tdCls
} from "./ui";

const COLUMNS = [
  { key: "no", label: "No.", sortable: false },
  ...CREW_DB_COLUMNS,
  { key: "actions", label: "Actions", sortable: false }
];

export default function CrewDatabaseClient({ rows, ranks, shipOwnerId, shipOwnerName, canCreate, canEdit, canExport }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState({ rank: "", nationality: "", status: "", vessel: "" });
  const [sort, setSort] = useState({ key: "crewCode", dir: "asc" });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [adding, setAdding] = useState(false);

  const options = useMemo(
    () => ({
      rank: uniqueValues(rows, "rank"),
      nationality: uniqueValues(rows, "nationality"),
      vessel: uniqueValues(rows, "currentVessel"),
      status: Object.entries(EMPLOYMENT_STATUS_LABEL).map(([value, label]) => ({ value, label }))
    }),
    [rows]
  );

  const visible = useMemo(
    () => sortRows(filterCrewDatabase(rows, { q, ...filters }), sort.key, sort.dir),
    [rows, q, filters, sort]
  );
  const pages = Math.max(1, Math.ceil(visible.length / pageSize));
  const current = Math.min(page, pages);
  const pageRows = visible.slice((current - 1) * pageSize, current * pageSize);

  const setFilter = (key) => (value) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };
  const onSort = (key) =>
    setSort((s) => ({ key, dir: s.key === key && s.dir === "asc" ? "desc" : "asc" }));
  const openProfile = (id) => router.push(`/crew-management/profile/${id}`);
  const hasFilters = q || Object.values(filters).some(Boolean);

  return (
    <div>
      <PageHeader
        title="Crew Database"
        description={`Master list of crew registered under ${shipOwnerName || "this Ship Owner"}. Select a record to open the crew profile.`}
        actions={
          <>
            {canExport && (
              <ExportButtons dataset="database" params={{ q, ...filters, sort: sort.key, dir: sort.dir }} />
            )}
            {canCreate && (
              <button type="button" className={btnPrimary} onClick={() => setAdding(true)}>
                <UserPlus className="h-3.5 w-3.5" />
                Add New Crew
              </button>
            )}
          </>
        }
      />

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
            <FilterSelect label="Ranks" value={filters.rank} onChange={setFilter("rank")} options={options.rank} />
            <FilterSelect label="Nationalities" value={filters.nationality} onChange={setFilter("nationality")} options={options.nationality} />
            <FilterSelect label="Statuses" value={filters.status} onChange={setFilter("status")} options={options.status} />
            <FilterSelect label="Vessels" value={filters.vessel} onChange={setFilter("vessel")} options={options.vessel} />
            {hasFilters && (
              <button
                type="button"
                className="text-[11px] font-medium text-slate-500 hover:text-[#17803A]"
                onClick={() => {
                  setQ("");
                  setFilters({ rank: "", nationality: "", status: "", vessel: "" });
                  setPage(1);
                }}
              >
                Clear filters
              </button>
            )}
          </div>
          <span className="text-[11px] text-slate-500 lg:ml-auto">
            {visible.length} of {rows.length} crew
          </span>
        </div>

        <DataTable
          columns={COLUMNS}
          rows={pageRows}
          sort={sort}
          onSort={onSort}
          startIndex={(current - 1) * pageSize}
          empty={
            rows.length === 0
              ? "No crew are registered under this Ship Owner yet."
              : "No crew match the current search or filters."
          }
          renderRow={(r, i, zebra) => (
            <tr
              key={r.id}
              onClick={() => openProfile(r.id)}
              onKeyDown={(e) => e.key === "Enter" && openProfile(r.id)}
              tabIndex={0}
              className={`${zebra} cursor-pointer border-b border-slate-100 hover:bg-[#17803A]/[0.05] focus:bg-[#17803A]/[0.05] focus:outline-none`}
            >
              <td className={`${tdCls} text-slate-500`}>{i + 1}</td>
              <td className={`${tdCls} font-medium text-[#17803A]`}>{r.crewCode}</td>
              <td className={tdCls}>{r.firstName || "–"}</td>
              <td className={tdCls}>{r.lastName || "–"}</td>
              <td className={`${tdCls} font-medium`}>{r.fullName}</td>
              <td className={tdCls}>{r.rank || "–"}</td>
              <td className={tdCls}>{r.nationality || "–"}</td>
              <td className={tdCls}>{fmtDate(r.birthDate) || "–"}</td>
              <td className={tdCls}>{r.gender ? (r.gender === "MALE" ? "Male" : "Female") : "–"}</td>
              <td className={tdCls}>{r.passportNo || "–"}</td>
              <td className={tdCls}>{r.phone || "–"}</td>
              <td className={tdCls}>{r.email || "–"}</td>
              <td className={tdCls}>
                <Badge tone={EMPLOYMENT_TONE[r.employmentStatus]}>
                  {EMPLOYMENT_STATUS_LABEL[r.employmentStatus] || r.employmentStatus}
                </Badge>
              </td>
              <td className={tdCls}>{r.currentVessel || "–"}</td>
              <td className={tdCls} onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openProfile(r.id)}
                    className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-[#17803A]"
                    title="View Profile"
                    aria-label={`View profile of ${r.fullName}`}
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => router.push(`/crew-management/profile/${r.id}?edit=1`)}
                      className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-[#17803A]"
                      title="Edit Crew"
                      aria-label={`Edit ${r.fullName}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </td>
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

      {adding && (
        <CrewFormModal
          crew={null}
          ranks={ranks}
          shipOwnerId={shipOwnerId}
          onClose={() => setAdding(false)}
          onSaved={(id) => {
            setAdding(false);
            if (id) router.push(`/crew-management/profile/${id}`);
            else router.refresh();
          }}
        />
      )}
    </div>
  );
}
