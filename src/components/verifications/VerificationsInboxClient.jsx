"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  FileSearch,
  Search,
  UserCheck,
  UserPlus
} from "lucide-react";

const TABS = [
  { key: "PENDING_REVIEW", label: "Menunggu Review" },
  { key: "NEED_REUPLOAD", label: "Menunggu Upload Ulang" },
  { key: "DONE", label: "Selesai Diproses" },
  { key: "ALL", label: "Semua" }
];

const STATUS_BADGE = {
  PENDING_OCR: { label: "Proses OCR", cls: "bg-sky-100 text-sky-800" },
  PENDING_REVIEW: { label: "Siap Direview", cls: "bg-amber-100 text-amber-800" },
  NEED_REUPLOAD: { label: "Menunggu Crew Upload Ulang", cls: "bg-orange-100 text-orange-800" },
  LINKED_TO_CANDIDATE: { label: "Disetujui untuk Kandidat", cls: "bg-indigo-100 text-indigo-800" },
  CONVERTED_TO_NEW_CREW: { label: "Jadi Crew Baru", cls: "bg-emerald-100 text-emerald-800" },
  ASSIGNED_TO_EXISTING_CREW: { label: "Di-assign ke Crew", cls: "bg-blue-100 text-blue-800" },
  REJECTED: { label: "Ditolak", cls: "bg-red-100 text-red-700" }
};

export default function VerificationsInboxClient({ initialSubmissions }) {
  const [submissions, setSubmissions] = useState(initialSubmissions);
  const [activeTab, setActiveTab] = useState("PENDING_REVIEW");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);

  async function fetchSubmissions(tabKey, queryText) {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ status: tabKey });
      if (queryText) qs.set("search", queryText);
      const res = await fetch(`/api/verifications/submissions?${qs.toString()}`);
      const data = await res.json();
      if (res.ok) {
        setSubmissions(data.submissions || []);
      }
    } finally {
      setLoading(false);
    }
  }

  function handleTabChange(tabKey) {
    setActiveTab(tabKey);
    fetchSubmissions(tabKey, search);
  }

  function handleSearchSubmit(e) {
    e.preventDefault();
    fetchSubmissions(activeTab, search);
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">
          Workspace Verifikator (Antrean Dokumen Crew)
        </h1>
        <p className="text-sm text-slate-600">
          Periksa kiriman awal crew, cek hasil OCR & keaslian, lalu buat jadi Crew baru, assign ke Crew lama, atau minta upload ulang.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => handleTabChange(tab.key)}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium transition ${
              activeTab === tab.key
                ? "text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
            style={activeTab === tab.key ? { backgroundColor: "var(--brand-primary)" } : undefined}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <form
        onSubmit={handleSearchSubmit}
        className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3.5 sm:flex-row"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode submission (SUB-...), nama pelaut, atau no. HP..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <button
          type="submit"
          className="rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
        >
          Cari
        </button>
      </form>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat antrean...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Kode & Pelaut</th>
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Dokumen & Alert</th>
                  <th className="px-4 py-3">Deteksi Profil</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {submissions.map((sub) => {
                  const badge = STATUS_BADGE[sub.status] || {
                    label: sub.status,
                    cls: "bg-slate-100 text-slate-700"
                  };
                  const uploadedDocs = sub.items.filter((i) => Boolean(i.storageKey));
                  const expiredCount = uploadedDocs.filter(
                    (i) => i.expiryStatus === "EXPIRED"
                  ).length;
                  const suspectCount = uploadedDocs.filter(
                    (i) => i.authenticityStatus === "SUSPECT_MISMATCH"
                  ).length;

                  return (
                    <tr key={sub.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-700">
                            {sub.submissionCode}
                          </span>
                          {sub.currentRevisionRound > 1 && (
                            <span className="rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-semibold text-purple-800">
                              Revisi #{sub.currentRevisionRound}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 font-semibold text-slate-900">
                          {sub.applicantName}
                        </div>
                        <div className="text-xs text-slate-500">{sub.phone}</div>
                        {sub.candidate?.candidateCode && (
                          <div className="mt-0.5 font-mono text-[11px] font-semibold text-indigo-700">
                            {sub.candidate.candidateCode}
                          </div>
                        )}
                        <div className="mt-1">
                          {sub.targetPrincipal?.name ? (
                            <span className="inline-flex rounded bg-sky-50 border border-sky-200 px-1.5 py-0.5 text-[10px] font-medium text-sky-800">
                              Partner: {sub.targetPrincipal.name}
                            </span>
                          ) : (
                            <span className="inline-flex rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                              Umum / Unassigned
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-xs font-medium text-slate-700">
                        {sub.rank?.name || "-"}
                      </td>

                      <td className="px-4 py-3">
                        <div className="text-xs font-medium text-slate-800">
                          {uploadedDocs.length} file terunggah
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {expiredCount > 0 && (
                            <span className="inline-flex items-center gap-1 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                              <AlertTriangle className="h-3 w-3" />
                              {expiredCount} Expired
                            </span>
                          )}
                          {suspectCount > 0 && (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              <FileSearch className="h-3 w-3" />
                              {suspectCount} Perlu Cek
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        {sub.matchedCrew ? (
                          <div className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800">
                            <UserCheck className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              Cocok: {sub.matchedCrew.fullName} ({sub.matchedCrew.crewCode})
                            </span>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
                            <UserPlus className="h-3.5 w-3.5 shrink-0" />
                            <span>Kandidat Baru</span>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.cls}`}
                        >
                          {sub.status === "PENDING_REVIEW" && <Clock className="h-3 w-3" />}
                          {["LINKED_TO_CANDIDATE", "CONVERTED_TO_NEW_CREW", "ASSIGNED_TO_EXISTING_CREW"].includes(
                            sub.status
                          ) && <CheckCircle2 className="h-3 w-3" />}
                          <span>{badge.label}</span>
                        </span>
                      </td>

                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/verifications/${sub.id}`}
                          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:opacity-95"
                          style={{ backgroundColor: "var(--brand-primary)" }}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Periksa</span>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
                {submissions.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                      Tidak ada antrean dokumen pada tab ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

