"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  Copy,
  MessageCircle,
  RefreshCw,
  Send
} from "lucide-react";

const FILTERS = [
  { key: "ALL", label: "Semua Bermasalah" },
  { key: "EXPIRED", label: "Sudah Expired" },
  { key: "URGENT_7", label: "<= 7 Hari" },
  { key: "CRITICAL_30", label: "<= 30 Hari" },
  { key: "WARNING_90", label: "<= 90 Hari" }
];

const EXP_BADGE = {
  EXPIRED: "bg-red-100 text-red-700",
  CRITICAL: "bg-orange-100 text-orange-800",
  WARNING: "bg-amber-100 text-amber-800"
};

export default function ExpiryMonitorClient({ initialItems, canAcknowledge, canRequestUpdate }) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [filter, setFilter] = useState("ALL");
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });
  const [updateLinkModal, setUpdateLinkModal] = useState(null);

  const visibleItems = items.filter((d) => {
    if (filter === "EXPIRED") return d.daysRemaining <= 0;
    if (filter === "URGENT_7") return d.daysRemaining > 0 && d.daysRemaining <= 7;
    if (filter === "CRITICAL_30") return d.daysRemaining > 0 && d.daysRemaining <= 30;
    if (filter === "WARNING_90") return d.daysRemaining > 0 && d.daysRemaining <= 90;
    return true;
  });

  async function handleSyncNow() {
    setSyncing(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch("/api/monitoring/sync-expiry", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal sinkronisasi expired." });
        return;
      }
      setFeedback({
        type: "success",
        text: `Sinkronisasi selesai: ${data.scanned} dokumen dipindai, ${data.updatedCount} status diperbarui, ${data.alertsCreated} alert baru.`
      });
      const listRes = await fetch("/api/monitoring/expiring-documents");
      if (listRes.ok) {
        const listData = await listRes.json();
        setItems(listData.items || []);
      }
      router.refresh();
    } finally {
      setSyncing(false);
    }
  }

  async function handleAcknowledge(alertId) {
    const res = await fetch(`/api/monitoring/alerts/${alertId}/acknowledge`, {
      method: "POST"
    });
    if (res.ok) {
      setItems((prev) =>
        prev.map((it) =>
          it.latestAlert?.id === alertId
            ? { ...it, latestAlert: { ...it.latestAlert, isAcknowledged: true } }
            : it
        )
      );
    }
  }

  async function handleRequestRenewal(item) {
    const res = await fetch(`/api/crews/${item.crew.id}/request-document-update`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        documentTypeIds: [item.documentTypeId],
        staffRequestNote: `Dokumen ${item.documentType.name} mendekati/melewati masa berlaku. Mohon unggah dokumen perpanjangan terbaru.`
      })
    });
    const data = await res.json();
    if (res.ok) {
      setUpdateLinkModal({ crewName: item.crew.fullName, docName: item.documentType.name, ...data });
    } else {
      setFeedback({ type: "error", text: data.error || "Gagal membuat link pembaruan." });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Dashboard Monitoring Expired Dokumen
          </h1>
          <p className="text-sm text-slate-600">
            Pantau sertifikat crew yang expired atau mendekati masa berlaku (prioritas crew Onboard & Assigned).
          </p>
        </div>

        {canAcknowledge && (
          <button
            type="button"
            onClick={handleSyncNow}
            disabled={syncing}
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95"
            style={{ backgroundColor: "var(--brand-primary)" }}
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
            <span>{syncing ? "Memindai..." : "Sinkronkan Status Expired"}</span>
          </button>
        )}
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

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              filter === f.key
                ? "text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
            style={filter === f.key ? { backgroundColor: "var(--brand-primary)" } : undefined}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Crew & Status</th>
                <th className="px-4 py-3">Dokumen & Nomor</th>
                <th className="px-4 py-3">Tanggal Expired</th>
                <th className="px-4 py-3">Sisa Hari</th>
                <th className="px-4 py-3 text-right">Tindak Lanjut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleItems.map((it) => {
                const isPriority = ["ONBOARD", "ASSIGNED"].includes(it.crew.operationalStatus);
                return (
                  <tr
                    key={it.id}
                    className={isPriority ? "bg-amber-50/30 hover:bg-amber-50/60" : "hover:bg-slate-50/60"}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/crews/${it.crew.id}`}
                          className="font-semibold text-slate-900 hover:underline"
                        >
                          {it.crew.fullName}
                        </Link>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            isPriority
                              ? "bg-orange-100 text-orange-800"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {it.crew.operationalStatus}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500">
                        {it.crew.currentRank?.name || "-"} • {it.crew.phone}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{it.documentType.name}</div>
                      <div className="font-mono text-xs text-slate-400">
                        {it.docNumber || "-"}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {it.expiryDate
                        ? new Date(it.expiryDate).toLocaleDateString("id-ID")
                        : "-"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          EXP_BADGE[it.expiryStatus] || "bg-slate-100"
                        }`}
                      >
                        <AlertTriangle className="h-3 w-3" />
                        <span>
                          {it.daysRemaining <= 0
                            ? `Expired (${Math.abs(it.daysRemaining)}h lalu)`
                            : `${it.daysRemaining} hari lagi`}
                        </span>
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        {canAcknowledge && it.latestAlert && !it.latestAlert.isAcknowledged && (
                          <button
                            onClick={() => handleAcknowledge(it.latestAlert.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Diurus</span>
                          </button>
                        )}
                        {it.latestAlert?.isAcknowledged && (
                          <span className="inline-flex items-center rounded bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700">
                            ✓ Ditindaklanjuti
                          </span>
                        )}
                        {canRequestUpdate && (
                          <button
                            onClick={() => handleRequestRenewal(it)}
                            className="inline-flex items-center gap-1 rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>Minta Pembaruan</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {visibleItems.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-500">
                    Tidak ada dokumen yang mendekati atau melewati masa berlaku pada filter ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {updateLinkModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <h2 className="text-lg font-bold text-slate-900">
              Link Pembaruan Dokumen Siap Dikirim
            </h2>
            <p className="text-xs text-slate-600">
              Kirimkan tautan ini kepada <strong>{updateLinkModal.crewName}</strong> untuk memperbarui{" "}
              <strong>{updateLinkModal.docName}</strong>.
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={updateLinkModal.reuploadUrl}
                className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => navigator.clipboard.writeText(updateLinkModal.reuploadUrl)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Salin</span>
              </button>
            </div>
            <div className="flex justify-between gap-2 pt-2">
              <a
                href={updateLinkModal.whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Chat WhatsApp Manual</span>
              </a>
              <button
                type="button"
                onClick={() => setUpdateLinkModal(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs text-slate-700"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

