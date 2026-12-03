"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Columns3,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  History,
  Plus,
  RefreshCw,
  Save,
  Trash2
} from "lucide-react";

const STATUS_BADGE_VALS = new Set([
  "EXPIRED",
  "INCOMPLETE",
  "REJECTED",
  "CRITICAL",
  "WARNING",
  "READY",
  "OVERRIDDEN",
  "ONBOARD",
  "STANDBY",
  "ASSIGNED",
  "SIGNED_UPLOADED",
  "GENERATED"
]);

function getStatusPillClass(val) {
  const s = String(val || "").toUpperCase();
  if (["EXPIRED", "INCOMPLETE", "REJECTED"].includes(s)) {
    return "bg-red-100 text-red-700";
  }
  if (["CRITICAL", "WARNING"].includes(s)) {
    return "bg-amber-100 text-amber-800";
  }
  if (["READY", "ONBOARD", "OVERRIDDEN", "SIGNED_UPLOADED"].includes(s)) {
    return "bg-emerald-100 text-emerald-800";
  }
  if (["ASSIGNED", "GENERATED"].includes(s)) {
    return "bg-sky-100 text-sky-800";
  }
  return "bg-slate-100 text-slate-700";
}

function defaultColsFor(columns) {
  const defaults = columns.filter((c) => c.defaultSelected).map((c) => c.key);
  return defaults.length > 0 ? defaults : columns.map((c) => c.key);
}

export default function ReportsCenterClient({
  reportTypes,
  initialReportType,
  initialColumns,
  initialRows,
  initialSummary,
  initialPresets,
  initialJobs,
  accessiblePartners = [],
  ranks = [],
  canExport = false,
  canManagePresets = false
}) {
  const [reportType, setReportType] = useState(initialReportType);
  const [availableColumns, setAvailableColumns] = useState(initialColumns);
  const [selectedColumns, setSelectedColumns] = useState(() => defaultColsFor(initialColumns));
  const [rows, setRows] = useState(initialRows);
  const [summary, setSummary] = useState(initialSummary || {});
  const [presets, setPresets] = useState(initialPresets || []);
  const [recentJobs, setRecentJobs] = useState(initialJobs || []);

  const [filters, setFilters] = useState({
    principalId: "",
    rankId: "",
    status: "",
    expiryBucket: "ALL",
    dateFrom: "",
    dateTo: "",
    search: ""
  });

  const [showColumnPanel, setShowColumnPanel] = useState(false);
  const [presetName, setPresetName] = useState("");
  const [loading, setLoading] = useState(false);
  const [exportingFmt, setExportingFmt] = useState("");
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const currentTypeMeta = useMemo(
    () => reportTypes.find((r) => r.key === reportType) || reportTypes[0],
    [reportTypes, reportType]
  );

  const visibleColumns = useMemo(() => {
    const map = new Map(availableColumns.map((c) => [c.key, c]));
    return selectedColumns.map((k) => map.get(k)).filter(Boolean);
  }, [availableColumns, selectedColumns]);

  async function loadReport(nextType = reportType, nextFilters = filters, preserveSelection = true) {
    setLoading(true);
    setFeedback({ type: "", text: "" });
    try {
      const params = new URLSearchParams({
        reportType: nextType,
        ...(nextFilters.principalId ? { principalId: nextFilters.principalId } : {}),
        ...(nextFilters.rankId ? { rankId: nextFilters.rankId } : {}),
        ...(nextFilters.status ? { status: nextFilters.status } : {}),
        ...(nextFilters.expiryBucket ? { expiryBucket: nextFilters.expiryBucket } : {}),
        ...(nextFilters.dateFrom ? { dateFrom: nextFilters.dateFrom } : {}),
        ...(nextFilters.dateTo ? { dateTo: nextFilters.dateTo } : {}),
        ...(nextFilters.search ? { search: nextFilters.search } : {})
      });
      const res = await fetch(`/api/reports/preview?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal memuat data laporan." });
        return;
      }
      setAvailableColumns(data.availableColumns || []);
      setRows(data.rows || []);
      setSummary(data.summary || {});
      setPresets(data.presets || []);
      setRecentJobs(data.recentJobs || []);
      if (!preserveSelection) {
        setSelectedColumns(defaultColsFor(data.availableColumns || []));
      }
    } finally {
      setLoading(false);
    }
  }

  function handleSelectType(nextType) {
    setReportType(nextType);
    const resetFilters = {
      principalId: filters.principalId,
      rankId: "",
      status: "",
      expiryBucket: "ALL",
      dateFrom: "",
      dateTo: "",
      search: ""
    };
    setFilters(resetFilters);
    loadReport(nextType, resetFilters, false);
  }

  function toggleColumn(key) {
    setSelectedColumns((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  }

  async function handleSavePreset(e) {
    e.preventDefault();
    if (!presetName.trim()) return;
    setFeedback({ type: "", text: "" });
    const res = await fetch("/api/reports/presets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: presetName.trim(),
        reportType,
        selectedColumns,
        defaultFilters: filters
      })
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: "error", text: data.error || "Gagal menyimpan preset." });
      return;
    }
    setPresets((prev) => [data.preset, ...prev]);
    setPresetName("");
    setFeedback({ type: "success", text: `Preset '${data.preset.name}' berhasil disimpan.` });
  }

  function applyPreset(preset) {
    try {
      const cols = JSON.parse(preset.selectedColumnsJson || "[]");
      const savedFilters = JSON.parse(preset.defaultFiltersJson || "{}");
      const mergedFilters = { ...filters, ...savedFilters };
      if (Array.isArray(cols) && cols.length > 0) {
        setSelectedColumns(cols);
      }
      setFilters(mergedFilters);
      loadReport(reportType, mergedFilters, true);
      setFeedback({ type: "success", text: `Preset '${preset.name}' diterapkan.` });
    } catch {}
  }

  async function handleDeletePreset(id) {
    const res = await fetch(`/api/reports/presets/${id}`, { method: "DELETE" });
    if (res.ok) {
      setPresets((prev) => prev.filter((p) => p.id !== id));
    }
  }

  async function handleExport(format) {
    if (selectedColumns.length === 0) {
      setFeedback({ type: "error", text: "Pilih minimal 1 kolom untuk diekspor." });
      return;
    }
    setExportingFmt(format);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch("/api/reports/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reportType,
          format,
          selectedColumns,
          filters
        })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setFeedback({ type: "error", text: errData.error || `Gagal export ${format}.` });
        return;
      }

      const blob = await res.blob();
      const cd = res.headers.get("content-disposition") || "";
      const match = cd.match(/filename="([^"]+)"/i);
      const filename = match?.[1] || `laporan.${format.toLowerCase()}`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      setFeedback({
        type: "success",
        text: `File '${filename}' berhasil dibuat dan diunduh (${rows.length} baris).`
      });
      loadReport(reportType, filters, true);
    } finally {
      setExportingFmt("");
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">One-Export Report Center</h1>
          <p className="text-sm text-slate-600">
            Pusat pelaporan manning agency lintas modul dengan pilihan kolom custom &amp; export Excel, PDF, serta CSV.
          </p>
        </div>

        {canExport && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={Boolean(exportingFmt)}
              onClick={() => handleExport("XLSX")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>{exportingFmt === "XLSX" ? "Membuat Excel..." : "Export Excel (.xlsx)"}</span>
            </button>
            <button
              type="button"
              disabled={Boolean(exportingFmt)}
              onClick={() => handleExport("PDF")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              <FileText className="h-4 w-4" />
              <span>{exportingFmt === "PDF" ? "Membuat PDF..." : "Export PDF"}</span>
            </button>
            <button
              type="button"
              disabled={Boolean(exportingFmt)}
              onClick={() => handleExport("CSV")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              <span>{exportingFmt === "CSV" ? "Menyusun..." : "CSV"}</span>
            </button>
          </div>
        )}
      </div>

      {/* 5 Report Tabs */}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
        {reportTypes.map((rt) => {
          const active = rt.key === reportType;
          return (
            <button
              key={rt.key}
              type="button"
              onClick={() => handleSelectType(rt.key)}
              className={`rounded-xl border p-3.5 text-left transition ${
                active
                  ? "border-transparent text-white shadow-sm"
                  : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
              }`}
              style={active ? { backgroundColor: "var(--brand-primary)" } : undefined}
            >
              <div className="text-xs font-bold leading-snug">{rt.label}</div>
              <div
                className={`mt-1 line-clamp-2 text-[11px] ${
                  active ? "text-white/85" : "text-slate-500"
                }`}
              >
                {rt.description}
              </div>
            </button>
          );
        })}
      </div>

      {feedback.text && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Filter & Column Picker Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-600">
            <Filter className="h-3.5 w-3.5" />
            <span>Filter: {currentTypeMeta?.label}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowColumnPanel((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Columns3 className="h-3.5 w-3.5" />
              <span>Kolom ({selectedColumns.length}/{availableColumns.length}) &amp; Preset</span>
            </button>
            <button
              type="button"
              onClick={() => loadReport(reportType, filters, true)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
              style={{ backgroundColor: "var(--brand-primary)" }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Terapkan</span>
            </button>
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <input
            type="text"
            value={filters.search}
            onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            placeholder="Cari nama, kode, kapal, sertifikat..."
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <select
            value={filters.principalId}
            onChange={(e) => setFilters({ ...filters, principalId: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          >
            <option value="">Sesuai Workspace Partner Aktif</option>
            {accessiblePartners.map((p) => (
              <option key={p.id} value={p.id}>
                Partner: {p.name}
              </option>
            ))}
          </select>
          <select
            value={filters.rankId}
            onChange={(e) => setFilters({ ...filters, rankId: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          >
            <option value="">Semua Rank</option>
            {ranks.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} ({r.code})
              </option>
            ))}
          </select>

          {reportType === "EXPIRING_DOCS" ? (
            <select
              value={filters.expiryBucket}
              onChange={(e) => setFilters({ ...filters, expiryBucket: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="ALL">Expired + Critical + Warning</option>
              <option value="CRITICAL">Hanya Expired &amp; Critical</option>
              <option value="EXPIRED">Hanya Expired</option>
            </select>
          ) : (
            <select
              value={filters.status}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="">Semua Status</option>
              {reportType === "CREW_LIST" && (
                <>
                  <option value="STANDBY">STANDBY</option>
                  <option value="ASSIGNED">ASSIGNED</option>
                  <option value="ONBOARD">ONBOARD</option>
                  <option value="INACTIVE">INACTIVE</option>
                </>
              )}
              {(reportType === "SIGNON_READINESS" || reportType === "REGULATORY_PM59") && (
                <>
                  <option value="PLANNED">PLANNED</option>
                  <option value="READY_TO_SIGN_ON">READY_TO_SIGN_ON</option>
                  <option value="ONBOARD">ONBOARD</option>
                  <option value="COMPLETED">COMPLETED</option>
                </>
              )}
              {reportType === "CONTRACTS_HISTORY" && (
                <>
                  <option value="GENERATED">GENERATED</option>
                  <option value="SIGNED_UPLOADED">SIGNED_UPLOADED</option>
                </>
              )}
            </select>
          )}

          {["SIGNON_READINESS", "CONTRACTS_HISTORY", "REGULATORY_PM59"].includes(reportType) ? (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={filters.dateFrom}
                onChange={(e) => setFilters({ ...filters, dateFrom: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs"
                title="Dari Tanggal"
              />
              <span className="text-xs text-slate-400">-</span>
              <input
                type="date"
                value={filters.dateTo}
                onChange={(e) => setFilters({ ...filters, dateTo: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs"
                title="Sampai Tanggal"
              />
            </div>
          ) : (
            <div className="flex items-center text-xs text-slate-500">
              Total baris: <strong className="ml-1 text-slate-900">{rows.length}</strong>
            </div>
          )}
        </div>

        {/* Column Picker & Presets Drawer */}
        {showColumnPanel && (
          <div className="border-t border-slate-100 pt-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-800">
                Pilih Kolom Ekspor (termasuk Custom Fields Klien):
              </div>
              <div className="flex gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setSelectedColumns(availableColumns.map((c) => c.key))}
                  className="text-sky-700 hover:underline"
                >
                  Pilih Semua
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedColumns(defaultColsFor(availableColumns))}
                  className="text-slate-600 hover:underline"
                >
                  Reset Default
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {availableColumns.map((col) => {
                const checked = selectedColumns.includes(col.key);
                return (
                  <button
                    key={col.key}
                    type="button"
                    onClick={() => toggleColumn(col.key)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                      checked
                        ? "border-sky-500 bg-sky-50 text-sky-900"
                        : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                    }`}
                  >
                    {checked && <Check className="h-3 w-3 text-sky-700" />}
                    <span>{col.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Presets Bar */}
            <div className="flex flex-col gap-2 rounded-lg bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-600">Preset Tersimpan:</span>
                {presets.length === 0 ? (
                  <span className="text-xs text-slate-400">Belum ada preset</span>
                ) : (
                  presets.map((p) => (
                    <span
                      key={p.id}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => applyPreset(p)}
                        className="font-medium text-slate-800 hover:text-sky-700"
                      >
                        {p.name}
                      </button>
                      {canManagePresets && (
                        <button
                          type="button"
                          onClick={() => handleDeletePreset(p.id)}
                          className="text-slate-400 hover:text-red-600"
                          title="Hapus Preset"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </span>
                  ))
                )}
              </div>

              {canManagePresets && (
                <form onSubmit={handleSavePreset} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder="Nama preset baru..."
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Save className="h-3 w-3" />
                    <span>Simpan Preset</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Preview Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 text-xs text-slate-600">
          <span>
            Preview Laporan: <strong>{rows.length}</strong> data ditemukan
          </span>
          <div className="flex flex-wrap gap-3">
            {Object.entries(summary || {}).map(([k, v]) => (
              <span key={k} className="font-medium text-slate-700">
                {k}: <strong>{v}</strong>
              </span>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 uppercase text-slate-500">
              <tr>
                {visibleColumns.map((col) => (
                  <th key={col.key} className="whitespace-nowrap px-3.5 py-2.5 font-semibold">
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={Math.max(1, visibleColumns.length)}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    Memuat dataset laporan...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={Math.max(1, visibleColumns.length)}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    Belum ada data yang sesuai filter pada Business Partner aktif.
                  </td>
                </tr>
              ) : (
                rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70">
                    {visibleColumns.map((col) => {
                      const val = row[col.key] ?? "-";
                      const upper = String(val).toUpperCase();
                      const isStatusBadge = STATUS_BADGE_VALS.has(upper);
                      return (
                        <td
                          key={col.key}
                          className="max-w-[260px] truncate px-3.5 py-2.5 text-slate-800"
                          title={String(val)}
                        >
                          {isStatusBadge ? (
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${getStatusPillClass(
                                upper
                              )}`}
                            >
                              {val}
                            </span>
                          ) : (
                            String(val)
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Export Jobs History */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
          <History className="h-4 w-4 text-slate-500" />
          <span>Riwayat Export Terbaru</span>
        </div>
        {recentJobs.length === 0 ? (
          <div className="py-4 text-center text-xs text-slate-400">
            Belum ada riwayat export laporan di perusahaan ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">File</th>
                  <th className="px-3 py-2">Jenis Laporan</th>
                  <th className="px-3 py-2">Format</th>
                  <th className="px-3 py-2">Baris</th>
                  <th className="px-3 py-2">Oleh</th>
                  <th className="px-3 py-2">Waktu</th>
                  <th className="px-3 py-2 text-right">Unduh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentJobs.map((job) => (
                  <tr key={job.id}>
                    <td className="px-3 py-2 font-mono text-[11px] text-slate-800">
                      {job.fileName || job.id}
                    </td>
                    <td className="px-3 py-2 text-slate-700">{job.reportType}</td>
                    <td className="px-3 py-2">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-700">
                        {job.format}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-slate-700">{job.rowCount}</td>
                    <td className="px-3 py-2 text-slate-600">
                      {job.requestedBy?.fullName || "-"}
                    </td>
                    <td className="px-3 py-2 text-slate-500">
                      {new Date(job.createdAt).toLocaleString("id-ID")}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {canExport && job.fileStorageKey && (
                        <a
                          href={`/api/reports/jobs/${job.id}/download`}
                          className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline"
                        >
                          <Download className="h-3 w-3" />
                          <span>Unduh</span>
                        </a>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

