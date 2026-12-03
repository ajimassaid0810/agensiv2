"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, UserRound } from "lucide-react";
import { EMPLOYMENT_STATUS_LABEL, filterCrewDatabase, sortRows } from "@/lib/crew-management-filters";
import { Badge, EMPLOYMENT_TONE, FilterSelect, PageHeader, SearchInput } from "./ui";

const LIMIT = 60;

/** Crew Profile landing page: find a crew member and open the full profile. */
export default function CrewProfileIndexClient({ rows, shipOwnerName }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const visible = useMemo(
    () => sortRows(filterCrewDatabase(rows, { q, status }), "fullName", "asc"),
    [rows, q, status]
  );

  return (
    <div>
      <PageHeader
        title="Crew Profile"
        description={`Select a crew member of ${shipOwnerName || "this Ship Owner"} to view the complete profile.`}
      />
      <div className="overflow-hidden rounded-[10px] border border-slate-200 bg-white">
        <div className="flex flex-col gap-2 border-b border-slate-200 px-4 py-3 sm:flex-row sm:items-center">
          <SearchInput value={q} onChange={setQ} placeholder="Search by crew name or Crew ID" />
          <FilterSelect
            label="Statuses"
            value={status}
            onChange={setStatus}
            options={Object.entries(EMPLOYMENT_STATUS_LABEL).map(([value, label]) => ({ value, label }))}
          />
          <span className="text-[11px] text-slate-500 sm:ml-auto">
            {visible.length} of {rows.length} crew
          </span>
        </div>

        {visible.length === 0 ? (
          <p className="px-4 py-10 text-center text-xs text-slate-500">
            {rows.length === 0 ? "No crew are registered under this Ship Owner yet." : "No crew match the current search."}
          </p>
        ) : (
          <ul className="grid gap-px bg-slate-100 sm:grid-cols-2 xl:grid-cols-3">
            {visible.slice(0, LIMIT).map((r) => (
              <li key={r.id} className="bg-white">
                <Link
                  href={`/crew-management/profile/${r.id}`}
                  className="group flex items-center gap-3 px-4 py-2.5 transition hover:bg-[#17803A]/[0.04]"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#17243A]/[0.06] text-[#17243A]">
                    <UserRound className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold text-[#17243A] group-hover:text-[#17803A]">
                      {r.fullName}
                    </span>
                    <span className="block truncate text-[11px] text-slate-500">
                      {r.crewCode}
                      {r.rank ? ` · ${r.rank}` : ""}
                      {r.currentVessel ? ` · ${r.currentVessel}` : ""}
                    </span>
                  </span>
                  <Badge tone={EMPLOYMENT_TONE[r.employmentStatus]}>
                    {EMPLOYMENT_STATUS_LABEL[r.employmentStatus] || r.employmentStatus}
                  </Badge>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-[#17803A]" />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {visible.length > LIMIT && (
          <p className="border-t border-slate-200 px-4 py-2 text-[11px] text-slate-500">
            Showing the first {LIMIT} of {visible.length} results. Refine the search to narrow the list.
          </p>
        )}
      </div>
    </div>
  );
}
