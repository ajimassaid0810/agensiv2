"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Eye,
  Plus,
  Search,
  Ship
} from "lucide-react";

const READINESS_BADGE = {
  READY: { label: "100% SIAP", cls: "bg-emerald-100 text-emerald-800" },
  WARNING: { label: "SIAP (Opsional Kurang)", cls: "bg-amber-100 text-amber-800" },
  OVERRIDDEN: { label: "OVERRIDDEN", cls: "bg-purple-100 text-purple-800" },
  INCOMPLETE: { label: "BELUM LENGKAP", cls: "bg-red-100 text-red-700" }
};

export default function AssignmentsListClient({
  initialAssignments,
  crews,
  vessels,
  ranks,
  initialCrewId = "",
  canManage
}) {
  const router = useRouter();
  const [assignments, setAssignments] = useState(initialAssignments);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [readinessFilter, setReadinessFilter] = useState("");

  const preselectedCrew =
    (initialCrewId && crews.find((x) => x.id === initialCrewId)) || crews[0] || null;
  const [showCreate, setShowCreate] = useState(
    Boolean(canManage && initialCrewId && crews.some((x) => x.id === initialCrewId))
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });
  const [form, setForm] = useState({
    crewId: preselectedCrew?.id || "",
    vesselId: vessels[0]?.id || "",
    rankId: preselectedCrew?.currentRankId || ranks[0]?.id || "",
    plannedSignOnDate: new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10),
    contractDurationMonths: 6,
    embarkationPort: "Tanjung Priok"
  });

  const now = new Date();
  const sevenDaysLater = new Date(Date.now() + 7 * 86400_000);

  const upcoming7 = assignments.filter(
    (a) =>
      ["PLANNED", "READY_TO_SIGN_ON"].includes(a.status) &&
      new Date(a.plannedSignOnDate) >= now &&
      new Date(a.plannedSignOnDate) <= sevenDaysLater
  ).length;
  const readyCount = assignments.filter(
    (a) => a.readinessStatus === "READY" && ["PLANNED", "READY_TO_SIGN_ON"].includes(a.status)
  ).length;
  const incompleteCount = assignments.filter(
    (a) => a.readinessStatus === "INCOMPLETE" && a.status === "PLANNED"
  ).length;

  const filtered = assignments.filter((a) => {
    const q = search.toLowerCase();
    const matchText =
      !q ||
      a.assignmentCode.toLowerCase().includes(q) ||
      a.crew.fullName.toLowerCase().includes(q) ||
      a.vessel.name.toLowerCase().includes(q);
    const matchStatus = !statusFilter || a.status === statusFilter;
    const matchReadiness = !readinessFilter || a.readinessStatus === readinessFilter;
    return matchText && matchStatus && matchReadiness;
  });

  function handleCrewChange(crewId) {
    const c = crews.find((x) => x.id === crewId);
    setForm((prev) => ({
      ...prev,
      crewId,
      rankId: c?.currentRankId || prev.rankId
    }));
  }

  async function handleCreate(e) {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch("/api/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal membuat rencana sign-on." });
        return;
      }
      setAssignments((prev) => [data.assignment, ...prev]);
      setShowCreate(false);
      setFeedback({
        type: "success",
        text: `Jadwal Sign-On ${data.assignment.assignmentCode} dibuat (Skor kesiapan: ${data.assignment.readinessScorePct}%).`
      });
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Perencanaan Sign-On & Gate Kelengkapan Dokumen
          </h1>
          <p className="text-sm text-slate-600">
            Cek otomatis kelengkapan sertifikat crew terhadap Document Matrix sebelum keberangkatan.
          </p>
        </div>

        {canManage && (
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95"
            style={{ backgroundColor: "var(--brand-primary)" }}
          >
            <Plus className="h-4 w-4" />
            <span>Jadwalkan Sign-On</span>
          </button>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Sign-On 7 Hari Ke Depan</span>
            <Calendar className="h-4 w-4 text-brand-primary" />
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{upcoming7}</div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
          <div className="flex items-center justify-between text-xs text-emerald-800">
            <span>Siap Berangkat (100% Valid)</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1 text-2xl font-bold text-emerald-700">{readyCount}</div>
        </div>
        <div className="rounded-xl border border-red-200 bg-red-50/60 p-4">
          <div className="flex items-center justify-between text-xs text-red-800">
            <span>Belum Lengkap (Butuh Tindak Lanjut)</span>
            <AlertTriangle className="h-4 w-4 text-red-600" />
          </div>
          <div className="mt-1 text-2xl font-bold text-red-700">{incompleteCount}</div>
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

      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode ASG-, nama crew, atau kapal..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">Semua Status Penempatan</option>
          <option value="PLANNED">PLANNED</option>
          <option value="READY_TO_SIGN_ON">READY TO SIGN ON</option>
          <option value="ONBOARD">ONBOARD</option>
          <option value="SIGNED_OFF">SIGNED OFF</option>
          <option value="CANCELLED">CANCELLED</option>
        </select>
        <select
          value={readinessFilter}
          onChange={(e) => setReadinessFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">Semua Status Gate</option>
          <option value="READY">READY (100%)</option>
          <option value="INCOMPLETE">INCOMPLETE (Kurang)</option>
          <option value="OVERRIDDEN">OVERRIDDEN</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Kode & Crew</th>
                <th className="px-4 py-3">Kapal & Rank</th>
                <th className="px-4 py-3">Rencana Sign-On</th>
                <th className="px-4 py-3">Skor Kesiapan Dokumen</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((a) => {
                const badge = READINESS_BADGE[a.readinessStatus] || {
                  label: a.readinessStatus,
                  cls: "bg-slate-100"
                };
                return (
                  <tr key={a.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <div className="font-mono text-[11px] font-bold text-slate-400">
                        {a.assignmentCode}
                      </div>
                      <div className="font-semibold text-slate-900">{a.crew.fullName}</div>
                      <div className="text-xs text-slate-500">{a.crew.crewCode}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 font-medium text-slate-900">
                        <Ship className="h-3.5 w-3.5 text-brand-primary" />
                        <span>{a.vessel.name}</span>
                      </div>
                      <div className="text-xs text-slate-500">
                        {a.rank.name} • {a.vessel.principal.name}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      <div>
                        {new Date(a.plannedSignOnDate).toLocaleDateString("id-ID")}
                      </div>
                      <div className="text-slate-400">
                        Durasi {a.contractDurationMonths} bln • {a.embarkationPort || "-"}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-200">
                          <div
                            className={`h-full ${
                              a.readinessScorePct === 100 ? "bg-emerald-500" : "bg-red-500"
                            }`}
                            style={{ width: `${a.readinessScorePct}%` }}
                          />
                        </div>
                        <span className="text-xs font-bold text-slate-800">
                          {a.readinessScorePct}%
                        </span>
                      </div>
                      <span
                        className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        {a.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/assignments/${a.id}`}
                        className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
                        style={{ backgroundColor: "var(--brand-primary)" }}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Cek Gate</span>
                      </Link>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                    Belum ada rencana sign-on.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">Jadwalkan Sign-On Crew</h2>
            <form onSubmit={handleCreate} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Pilih Crew *</label>
                <select
                  required
                  value={form.crewId}
                  onChange={(e) => handleCrewChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {crews.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.crewCode})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Kapal Tujuan *</label>
                <select
                  required
                  value={form.vesselId}
                  onChange={(e) => setForm({ ...form, vesselId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {vessels.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.vesselType}) — {v.principal.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Rank Saat Sign-On *</label>
                <select
                  required
                  value={form.rankId}
                  onChange={(e) => setForm({ ...form, rankId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {ranks.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.code})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Tgl Rencana Sign-On *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.plannedSignOnDate}
                    onChange={(e) => setForm({ ...form, plannedSignOnDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Durasi Kontrak (Bln)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={form.contractDurationMonths}
                    onChange={(e) =>
                      setForm({ ...form, contractDurationMonths: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Pelabuhan Embarkasi
                </label>
                <input
                  type="text"
                  value={form.embarkationPort}
                  onChange={(e) => setForm({ ...form, embarkationPort: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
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
                  {saving ? "Mengevaluasi..." : "Buat & Cek Gate"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

