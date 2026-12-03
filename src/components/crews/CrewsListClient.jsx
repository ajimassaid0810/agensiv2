"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  Plus,
  Search,
  Users
} from "lucide-react";

const OP_BADGE = {
  STANDBY: "bg-slate-100 text-slate-700",
  ASSIGNED: "bg-sky-100 text-sky-800",
  ONBOARD: "bg-emerald-100 text-emerald-800",
  INACTIVE: "bg-red-100 text-red-700"
};

export default function CrewsListClient({
  initialCrews,
  ranks,
  tenantCode,
  accessiblePartners = [],
  activePartnerId = null,
  canCreate,
  canImport
}) {
  const router = useRouter();
  const [crews, setCrews] = useState(initialCrews);
  const [search, setSearch] = useState("");
  const [rankFilter, setRankFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [docHealthFilter, setDocHealthFilter] = useState("");

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const defaultPrincipalId =
    activePartnerId && activePartnerId !== "ALL" ? activePartnerId : "";

  const [createForm, setCreateForm] = useState({
    fullName: "",
    phone: "",
    email: "",
    currentRankId: ranks[0]?.id || "",
    passportNo: "",
    seamanBookNo: "",
    primaryPrincipalId: defaultPrincipalId,
    poolVisibility: "AGENCY_POOL"
  });
  const [importFile, setImportFile] = useState(null);

  const filtered = crews.filter((c) => {
    const q = search.toLowerCase();
    const matchText =
      !q ||
      c.fullName.toLowerCase().includes(q) ||
      c.crewCode.toLowerCase().includes(q) ||
      c.phone.includes(q) ||
      (c.passportNo || "").toLowerCase().includes(q) ||
      (c.seamanBookNo || "").toLowerCase().includes(q);
    const matchRank = !rankFilter || c.currentRankId === rankFilter;
    const matchStatus = !statusFilter || c.operationalStatus === statusFilter;
    const matchHealth =
      !docHealthFilter ||
      (docHealthFilter === "EXPIRED" && c.docStats.expiredCount > 0) ||
      (docHealthFilter === "WARNING" &&
        c.docStats.expiredCount === 0 &&
        c.docStats.warningCount > 0) ||
      (docHealthFilter === "SAFE" &&
        c.docStats.expiredCount === 0 &&
        c.docStats.warningCount === 0);
    return matchText && matchRank && matchStatus && matchHealth;
  });

  const stats = {
    total: crews.length,
    standby: crews.filter((c) => c.operationalStatus === "STANDBY").length,
    assigned: crews.filter((c) => c.operationalStatus === "ASSIGNED").length,
    onboard: crews.filter((c) => c.operationalStatus === "ONBOARD").length,
    problemDocs: crews.filter(
      (c) => c.docStats.expiredCount > 0 || c.docStats.warningCount > 0
    ).length
  };

  function copyPortalLink() {
    const activePartner =
      activePartnerId && activePartnerId !== "ALL"
        ? accessiblePartners.find((p) => p.id === activePartnerId)
        : null;
    const query = activePartner
      ? `?partner=${encodeURIComponent(activePartner.code || activePartner.id)}`
      : "";
    const url = `${window.location.origin}/apply/${tenantCode}/upload${query}`;
    navigator.clipboard.writeText(url);
    setFeedback({ type: "success", text: `Link portal crew disalin: ${url}` });
  }

  async function handleCreateCrew(e) {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch("/api/crews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(createForm)
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal menambah crew." });
        return;
      }
      setCrews((prev) => [
        { ...data.crew, docStats: { totalActive: 0, expiredCount: 0, warningCount: 0 } },
        ...prev
      ]);
      setShowCreateModal(false);
      setCreateForm({
        fullName: "",
        phone: "",
        email: "",
        currentRankId: ranks[0]?.id || "",
        passportNo: "",
        seamanBookNo: "",
        primaryPrincipalId: defaultPrincipalId,
        poolVisibility: "AGENCY_POOL"
      });
      setFeedback({ type: "success", text: `Crew '${data.crew.fullName}' berhasil ditambahkan.` });
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleImportSubmit(e) {
    e.preventDefault();
    if (!importFile) return;
    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const fd = new FormData();
      fd.append("file", importFile);
      const res = await fetch("/api/crews/import", {
        method: "POST",
        body: fd
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal import data." });
        return;
      }
      setShowImportModal(false);
      setImportFile(null);
      setFeedback({
        type: "success",
        text: `Import selesai: ${data.importedCount} crew berhasil ditambahkan${
          data.skipped?.length ? ` (${data.skipped.length} baris dilewati)` : ""
        }.`
      });
      router.refresh();
      window.location.reload();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Master Database Crew</h1>
          <p className="text-sm text-slate-600">
            Seluruh pelaut resmi yang terverifikasi beserta status operasional dan kesehatan dokumennya.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {tenantCode && (
            <button
              type="button"
              onClick={copyPortalLink}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Link Portal Upload Crew</span>
            </button>
          )}
          {canImport && (
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Import Excel / CSV</span>
            </button>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95"
              style={{ backgroundColor: "var(--brand-primary)" }}
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Crew</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="text-xs text-slate-500">Total Crew</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{stats.total}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="text-xs text-slate-500">Standby</div>
          <div className="mt-1 text-2xl font-bold text-slate-700">{stats.standby}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="text-xs text-slate-500">Assigned</div>
          <div className="mt-1 text-2xl font-bold text-sky-700">{stats.assigned}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="text-xs text-slate-500">Onboard</div>
          <div className="mt-1 text-2xl font-bold text-emerald-700">{stats.onboard}</div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
          <div className="text-xs text-amber-800">Dokumen Bermasalah</div>
          <div className="mt-1 text-2xl font-bold text-amber-700">{stats.problemDocs}</div>
        </div>
      </div>

      {feedback.text && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4">
        <div className="relative sm:col-span-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, CRW-, HP, Passport..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <select
          value={rankFilter}
          onChange={(e) => setRankFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">Semua Rank</option>
          {ranks.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">Semua Status</option>
          <option value="STANDBY">STANDBY</option>
          <option value="ASSIGNED">ASSIGNED</option>
          <option value="ONBOARD">ONBOARD</option>
          <option value="INACTIVE">INACTIVE</option>
        </select>
        <select
          value={docHealthFilter}
          onChange={(e) => setDocHealthFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">Semua Kondisi Dokumen</option>
          <option value="SAFE">Dokumen Aman</option>
          <option value="WARNING">Ada Warning / Critical</option>
          <option value="EXPIRED">Ada Dokumen Expired</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Crew & Kontak</th>
                <th className="px-4 py-3">Rank</th>
                <th className="px-4 py-3">Identitas</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Kesehatan Dokumen</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3">
                    <div className="font-mono text-[11px] font-bold text-slate-400">
                      {c.crewCode}
                    </div>
                    <div className="font-semibold text-slate-900">{c.fullName}</div>
                    <div className="text-xs text-slate-500">{c.phone}</div>
                    {(c.partnerLinks || []).length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {c.partnerLinks.map((pl) => (
                          <span
                            key={pl.principalId}
                            className="inline-flex rounded bg-sky-50 border border-sky-200 px-1.5 py-0.5 text-[10px] font-medium text-sky-800"
                          >
                            {pl.principal?.name || pl.principalId}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-slate-700">
                    {c.currentRank?.name || "-"}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">
                    <div>P: {c.passportNo || "-"}</div>
                    <div>SB: {c.seamanBookNo || "-"}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        OP_BADGE[c.operationalStatus] || "bg-slate-100"
                      }`}
                    >
                      {c.operationalStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div>{c.docStats.totalActive} dokumen aktif</div>
                    <div className="mt-1 flex gap-1">
                      {c.docStats.expiredCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                          <AlertTriangle className="h-3 w-3" />
                          {c.docStats.expiredCount} Expired
                        </span>
                      )}
                      {c.docStats.warningCount > 0 && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          {c.docStats.warningCount} Warning
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/crews/${c.id}`}
                      className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
                      style={{ backgroundColor: "var(--brand-primary)" }}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Profil 360°</span>
                    </Link>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                    <Users className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                    Belum ada data Crew yang sesuai filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">Tambah Crew Manual</h2>
            <form onSubmit={handleCreateCrew} className="mt-4 space-y-3">
              <input
                type="text"
                required
                placeholder="Nama Lengkap *"
                value={createForm.fullName}
                onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="No. WhatsApp (0812...) *"
                value={createForm.phone}
                onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="email"
                placeholder="Email"
                value={createForm.email}
                onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={createForm.currentRankId}
                onChange={(e) => setCreateForm({ ...createForm, currentRankId: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">-- Pilih Rank --</option>
                {ranks.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.code})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="No. Passport"
                  value={createForm.passportNo}
                  onChange={(e) => setCreateForm({ ...createForm, passportNo: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
                <input
                  type="text"
                  placeholder="No. Buku Pelaut"
                  value={createForm.seamanBookNo}
                  onChange={(e) => setCreateForm({ ...createForm, seamanBookNo: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <select
                value={createForm.primaryPrincipalId}
                onChange={(e) =>
                  setCreateForm({ ...createForm, primaryPrincipalId: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Umum / Shared Agency Pool Saja</option>
                {accessiblePartners.map((p) => (
                  <option key={p.id} value={p.id}>
                    Partner: {p.name}
                  </option>
                ))}
              </select>
              <select
                value={createForm.poolVisibility}
                onChange={(e) =>
                  setCreateForm({ ...createForm, poolVisibility: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="AGENCY_POOL">Shared Pool Agensi (Lintas Partner)</option>
                <option value="PARTNER_DEDICATED">Khusus Partner Terkait Saja</option>
              </select>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg px-4 py-2 text-sm font-semibold text-white"
                  style={{ backgroundColor: "var(--brand-primary)" }}
                >
                  {saving ? "Menyimpan..." : "Simpan Crew"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Import Massal Crew (Excel / CSV)</h2>
            <p className="text-xs text-slate-600">
              Unggah file `.xlsx` atau `.csv` dengan header kolom `full_name`, `phone`, `email`, `rank_code`, `passport_no`, `seaman_book_no`, `operational_status`.
            </p>
            <a
              href="/api/crews/import"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-primary underline"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download Template CSV Contoh</span>
            </a>
            <form onSubmit={handleImportSubmit} className="space-y-3">
              <input
                type="file"
                required
                accept=".xlsx,.csv"
                onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                className="w-full rounded-lg border border-slate-300 p-2 text-xs"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg px-4 py-2 text-sm font-semibold text-white"
                  style={{ backgroundColor: "var(--brand-primary)" }}
                >
                  {saving ? "Mengimpor..." : "Mulai Import"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

