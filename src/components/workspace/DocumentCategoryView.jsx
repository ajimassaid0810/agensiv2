import Link from "next/link";

const STATUS_META = {
  MISSING: { label: "Missing", cls: "bg-slate-100 text-slate-700 border-slate-200" },
  EXPIRED: { label: "Expired", cls: "bg-red-50 text-red-700 border-red-200" },
  CRITICAL: { label: "Critical", cls: "bg-orange-50 text-orange-700 border-orange-200" },
  NOT_VALID_FOR_CONTRACT: { label: "Expires Before Sign-Off", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  WARNING: { label: "Expiring Soon", cls: "bg-yellow-50 text-yellow-800 border-yellow-200" },
  SAFE: { label: "Valid", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  NO_EXPIRY: { label: "No Expiry", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" }
};

const SUMMARY_TILES = [
  { key: "ACTION", label: "Action Required", statuses: ["MISSING", "EXPIRED", "CRITICAL", "NOT_VALID_FOR_CONTRACT"], tone: "text-red-700" },
  { key: "WARNING", label: "Expiring Soon", statuses: ["WARNING"], tone: "text-amber-700" },
  { key: "VALID", label: "Valid", statuses: ["SAFE", "NO_EXPIRY"], tone: "text-emerald-700" },
  { key: "ALL", label: "Total Records", statuses: null, tone: "text-[#17243A]" }
];

function fmtDate(d) {
  if (!d) return "-";
  return new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

/**
 * Shared, server-rendered overview for one document category (Visa, Medical, ...).
 * Filtering uses the `?view=` query parameter so it works without client state.
 */
export default function DocumentCategoryView({
  title,
  description,
  overview,
  basePath,
  view = "ALL",
  documentTypesLabel,
  canOpenCrew = false
}) {
  const { rows, summary } = overview;
  const tile = SUMMARY_TILES.find((t) => t.key === view) || SUMMARY_TILES[3];
  const visible = tile.statuses ? rows.filter((r) => tile.statuses.includes(r.status)) : rows;
  const count = (t) => (t.statuses ? t.statuses.reduce((n, s) => n + (summary[s] || 0), 0) : rows.length);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold text-[#17243A]">{title}</h1>
          <p className="text-xs text-slate-500">{description}</p>
        </div>
        {documentTypesLabel && <p className="text-[11px] text-slate-400">Document types: {documentTypesLabel}</p>}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {SUMMARY_TILES.map((t) => {
          const active = t.key === tile.key;
          return (
            <Link
              key={t.key}
              href={t.key === "ALL" ? basePath : `${basePath}?view=${t.key}`}
              className={`rounded-[10px] border bg-white px-4 py-3 transition hover:shadow-sm ${
                active ? "border-[#17803A] ring-1 ring-[#17803A]" : "border-slate-200"
              }`}
            >
              <div className="text-[11px] font-medium text-slate-500">{t.label}</div>
              <div className={`mt-1 text-xl font-semibold ${t.tone}`}>{count(t)}</div>
            </Link>
          );
        })}
      </div>

      <div className="overflow-hidden rounded-[10px] border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2 font-medium">Crew</th>
                <th className="px-3 py-2 font-medium">Rank</th>
                <th className="px-3 py-2 font-medium">Document</th>
                <th className="px-3 py-2 font-medium">Number</th>
                <th className="px-3 py-2 font-medium">Expiry</th>
                <th className="px-3 py-2 font-medium">Vessel / Sign-On</th>
                <th className="px-3 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[#17243A]">
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-10 text-center text-slate-400">
                    No records for this view.
                  </td>
                </tr>
              ) : (
                visible.map((r) => {
                  const meta = STATUS_META[r.status];
                  return (
                    <tr key={r.key} className="hover:bg-slate-50/60">
                      <td className="px-3 py-2">
                        {canOpenCrew ? (
                          <Link href={`/crews/${r.crewId}`} className="font-medium text-[#17803A] hover:underline">
                            {r.crewName}
                          </Link>
                        ) : (
                          <span className="font-medium">{r.crewName}</span>
                        )}
                        <div className="text-[10px] text-slate-400">{r.crewCode}</div>
                      </td>
                      <td className="px-3 py-2">{r.rank}</td>
                      <td className="px-3 py-2">{r.documentName || <span className="text-slate-400">Not uploaded</span>}</td>
                      <td className="px-3 py-2">{r.docNumber || "-"}</td>
                      <td className="px-3 py-2">
                        {fmtDate(r.expiryDate)}
                        {typeof r.daysRemaining === "number" && (
                          <div className="text-[10px] text-slate-400">
                            {r.daysRemaining <= 0 ? `${Math.abs(r.daysRemaining)} days ago` : `${r.daysRemaining} days left`}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {r.vessel ? (
                          <>
                            {r.vessel}
                            <div className="text-[10px] text-slate-400">
                              {r.assignmentStatus === "ONBOARD" ? "Onboard" : `Sign-on ${fmtDate(r.plannedSignOn)}`}
                            </div>
                          </>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <span className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-medium ${meta.cls}`}>
                          {meta.label}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-[11px] text-slate-400">
        Status is calculated from each document&apos;s expiry date. Upload or replace documents from the crew profile;
        export this data from Reports.
      </p>
    </div>
  );
}
