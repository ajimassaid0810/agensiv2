"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  FileText,
  Lock,
  MessageCircle,
  RefreshCw,
  Send,
  ShieldAlert,
  Ship
} from "lucide-react";
import AssignmentContractsPanel from "./AssignmentContractsPanel";

const ITEM_BADGE = {
  VALID: { label: "VALID", cls: "bg-emerald-100 text-emerald-800" },
  MISSING: { label: "KURANG / BELUM ADA", cls: "bg-red-100 text-red-700" },
  EXPIRED: { label: "EXPIRED SAAT SIGN-ON", cls: "bg-red-100 text-red-700" },
  INSUFFICIENT_VALIDITY: { label: "MASA BERLAKU KURANG", cls: "bg-orange-100 text-orange-800" },
  UNVERIFIED_REJECTED: { label: "KEASLIAN DITOLAK", cls: "bg-red-100 text-red-700" }
};

export default function AssignmentDetailClient({
  initialAssignment,
  initialContracts = [],
  availableTemplates = [],
  strictSignonGate,
  permissions
}) {
  const router = useRouter();
  const [assignment, setAssignment] = useState(initialAssignment);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });
  const [missingModal, setMissingModal] = useState(null);
  const [showOverrideModal, setShowOverrideModal] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");

  let snapshot = [];
  try {
    snapshot = JSON.parse(assignment.readinessSnapshotJson || "[]");
  } catch {}

  const hasFailures = snapshot.some((s) => s.status !== "VALID");
  const isGatePassed =
    !strictSignonGate || ["READY", "OVERRIDDEN", "WARNING"].includes(assignment.readinessStatus);

  const canManage = permissions.includes("assignment:manage");
  const canOverride = permissions.includes("assignment:override_gate");
  const canRequestMissing = permissions.includes("assignment:request_missing");

  async function handleRecheck() {
    setBusy(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch(`/api/assignments/${assignment.id}/recheck`, {
        method: "POST"
      });
      const data = await res.json();
      if (res.ok) {
        setAssignment((prev) => ({ ...prev, ...data.assignment }));
        setFeedback({
          type: "success",
          text: `Kelengkapan dihitung ulang: ${data.assignment.readinessScorePct}% (${data.assignment.readinessStatus}).`
        });
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestMissing() {
    setBusy(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch(`/api/assignments/${assignment.id}/request-missing-docs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({})
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal membuat link kekurangan." });
        return;
      }
      setMissingModal(data);
    } finally {
      setBusy(false);
    }
  }

  async function handleStatusChange(nextStatus, extraBody = {}) {
    setBusy(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch(`/api/assignments/${assignment.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus, ...extraBody })
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal memperbarui status." });
        return;
      }
      setAssignment((prev) => ({ ...prev, ...data.assignment }));
      setShowOverrideModal(false);
      setFeedback({ type: "success", text: `Status diperbarui ke ${nextStatus}.` });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/assignments"
            className="rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-slate-500">
                {assignment.assignmentCode}
              </span>
              <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-800">
                {assignment.status}
              </span>
            </div>
            <h1 className="text-xl font-bold text-slate-900">
              {assignment.crew.fullName} — {assignment.rank.name}
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={handleRecheck}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Cek Ulang Kelengkapan</span>
        </button>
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

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
          <div className="text-xs text-slate-500">Kapal & Principal</div>
          <div className="flex items-center gap-1.5 font-bold text-slate-900">
            <Ship className="h-4 w-4 text-brand-primary" />
            <span>{assignment.vessel.name}</span>
          </div>
          <div className="text-xs text-slate-600">
            {assignment.vessel.principal.name} ({assignment.vessel.vesselType})
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
          <div className="text-xs text-slate-500">Jadwal Sign-On & Kontrak</div>
          <div className="font-bold text-slate-900">
            {new Date(assignment.plannedSignOnDate).toLocaleDateString("id-ID")}
          </div>
          <div className="text-xs text-slate-600">
            Durasi {assignment.contractDurationMonths} bulan • Pelabuhan:{" "}
            {assignment.embarkationPort || "-"}
          </div>
        </div>

        <div
          className={`rounded-xl border p-4 space-y-1 ${
            assignment.readinessStatus === "READY"
              ? "border-emerald-200 bg-emerald-50/70"
              : assignment.readinessStatus === "OVERRIDDEN"
                ? "border-purple-200 bg-purple-50/70"
                : "border-red-200 bg-red-50/70"
          }`}
        >
          <div className="text-xs font-medium text-slate-600">Pre-Sign-On Gate</div>
          <div className="text-2xl font-bold text-slate-900">
            {assignment.readinessScorePct}% ({assignment.readinessStatus})
          </div>
          <div className="text-xs text-slate-600">
            {strictSignonGate ? "Strict Gate Aktif" : "Mode Peringatan"}
            {assignment.overrideReason ? ` • Override: ${assignment.overrideReason}` : ""}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Checklist Otomatis Dokumen Wajib Matrix
            </h2>
            <p className="text-xs text-slate-500">
              Membandingkan dokumen aktif milik {assignment.crew.fullName} terhadap aturan wajib pada tanggal sign-on.
            </p>
          </div>
          {hasFailures && canRequestMissing && assignment.status === "PLANNED" && (
            <button
              type="button"
              onClick={handleRequestMissing}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-orange-700"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Minta Crew Upload Kekurangan (WA + Link)</span>
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Dokumen Matrix</th>
                <th className="px-4 py-3">Syarat Min. Berlaku</th>
                <th className="px-4 py-3">Dokumen Crew Saat Ini</th>
                <th className="px-4 py-3">Status Gate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {snapshot.map((row) => {
                const badge = ITEM_BADGE[row.status] || {
                  label: row.status,
                  cls: "bg-slate-100"
                };
                return (
                  <tr key={row.documentTypeId} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{row.documentName}</div>
                      <div className="text-xs text-slate-400">
                        {row.isMandatory ? "Wajib Sign-On" : "Opsional"}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {row.minValidityDays > 0 ? `${row.minValidityDays} hari saat sign-on` : "Tidak ada expired"}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {row.docNumber || row.expiryDate ? (
                        <div>
                          <div className="font-mono text-slate-800">{row.docNumber || "-"}</div>
                          <div className="text-slate-500">
                            Exp:{" "}
                            {row.expiryDate
                              ? new Date(row.expiryDate).toLocaleDateString("id-ID")
                              : "-"}
                            {row.daysAtSignOn !== null ? ` (Sisa ${row.daysAtSignOn} hari)` : ""}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">Belum ada di profil Crew</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.cls}`}
                      >
                        {row.status === "VALID" ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5" />
                        )}
                        <span>{badge.label}</span>
                      </span>
                    </td>
                  </tr>
                );
              })}
              {snapshot.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-sm text-slate-500">
                    Belum ada aturan Document Matrix untuk kombinasi kapal dan rank ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ACTION PANEL */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="text-xs text-slate-600">
          {!isGatePassed ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-red-700">
              <Lock className="h-4 w-4" />
              <span>
                Strict Gate aktif: lengkapi dokumen wajib atau lakukan Manager Override sebelum Sign-On.
              </span>
            </span>
          ) : (
            <span className="font-semibold text-emerald-700">
              Gate terpenuhi. Crew siap diproses ke tahap Sign-On & Kontrak.
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {!isGatePassed && canOverride && assignment.status === "PLANNED" && (
            <button
              type="button"
              onClick={() => setShowOverrideModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-purple-300 bg-purple-50 px-3.5 py-2 text-xs font-semibold text-purple-800 hover:bg-purple-100"
            >
              <ShieldAlert className="h-4 w-4" />
              <span>Override Gate (Manager)</span>
            </button>
          )}

          {canManage && assignment.status === "PLANNED" && (
            <button
              type="button"
              disabled={busy || !isGatePassed}
              onClick={() => handleStatusChange("READY_TO_SIGN_ON")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Tandai Siap Sign-On</span>
            </button>
          )}

          {canManage && assignment.status === "READY_TO_SIGN_ON" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleStatusChange("ONBOARD")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:brightness-90"
            >
              <Ship className="h-4 w-4" />
              <span>Konfirmasi Crew Onboard</span>
            </button>
          )}

          {canManage && assignment.status === "ONBOARD" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleStatusChange("SIGNED_OFF")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-900"
            >
              <span>Catat Sign-Off (+ Sea Service)</span>
            </button>
          )}

          <a
            href="#contracts"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileText className="h-4 w-4" />
            <span>Buat Kontrak PKL/SEA</span>
          </a>
        </div>
      </div>

      <AssignmentContractsPanel
        assignmentId={assignment.id}
        initialContracts={initialContracts}
        availableTemplates={availableTemplates}
        isGatePassed={isGatePassed}
        canGenerate={permissions.includes("contract:generate")}
        canUploadSigned={permissions.includes("contract:upload_signed")}
      />

      {showOverrideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Override Gate Sign-On (Manager)</h2>
            <p className="text-xs text-slate-600">
              Alasan override akan dicatat permanen dalam Audit Log perusahaan.
            </p>
            <textarea
              rows={3}
              required
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="Contoh: Sertifikat BST sedang dalam proses perpanjangan di pelabuhan tujuan, disetujui Principal."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowOverrideModal(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busy || overrideReason.trim().length < 5}
                onClick={() => handleStatusChange("OVERRIDE", { overrideReason })}
                className="rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
              >
                Konfirmasi Override
              </button>
            </div>
          </div>
        </div>
      )}

      {missingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <h2 className="text-lg font-bold text-slate-900">
              Permintaan Kekurangan Sign-On Dibuat ({missingModal.requestedCount} Dokumen)
            </h2>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={missingModal.reuploadUrl}
                className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => navigator.clipboard.writeText(missingModal.reuploadUrl)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Salin</span>
              </button>
            </div>
            <div className="flex justify-between pt-2">
              <a
                href={missingModal.whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Chat WhatsApp Manual</span>
              </a>
              <button
                type="button"
                onClick={() => setMissingModal(null)}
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

