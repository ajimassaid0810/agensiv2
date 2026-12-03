"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Download,
  Eye,
  FilePlus2,
  FileText,
  Upload
} from "lucide-react";

export default function AssignmentContractsPanel({
  assignmentId,
  initialContracts,
  availableTemplates,
  isGatePassed,
  canGenerate,
  canUploadSigned
}) {
  const router = useRouter();
  const [contracts, setContracts] = useState(initialContracts);
  const [templateId, setTemplateId] = useState(availableTemplates[0]?.id || "");
  const [currency, setCurrency] = useState("USD");
  const [basic, setBasic] = useState(1200);
  const [overtime, setOvertime] = useState(450);
  const [leavePay, setLeavePay] = useState(150);

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });
  const [previewHtml, setPreviewHtml] = useState(null);

  const totalMonthly = Number(basic || 0) + Number(overtime || 0) + Number(leavePay || 0);

  async function handlePreview() {
    if (!templateId) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/contracts/templates/${templateId}/preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assignmentId,
          wagePayload: { currency, basic, overtime, leavePay }
        })
      });
      const data = await res.json();
      if (res.ok) setPreviewHtml(data.renderedHtml);
    } finally {
      setBusy(false);
    }
  }

  async function handleGenerate(e) {
    e.preventDefault();
    if (!templateId) return;
    setBusy(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch(`/api/assignments/${assignmentId}/contracts/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateId, currency, basic, overtime, leavePay })
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal menerbitkan kontrak PDF." });
        return;
      }
      setContracts((prev) => [
        data.contract,
        ...prev.map((c) =>
          ["GENERATED", "SIGNED_UPLOADED"].includes(c.status)
            ? { ...c, status: "SUPERSEDED" }
            : c
        )
      ]);
      setFeedback({
        type: "success",
        text: `Kontrak ${data.contract.contractNumber} (v${data.contract.version}) berhasil diterbitkan!`
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleUploadSigned(contractId, file) {
    if (!file) return;
    setBusy(true);
    setFeedback({ type: "", text: "" });
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`/api/contracts/${contractId}/upload-signed`, {
        method: "POST",
        body: fd
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal upload kontrak bertanda tangan." });
        return;
      }
      setContracts((prev) =>
        prev.map((c) =>
          c.id === contractId
            ? { ...c, status: data.status, signedPdfUrl: data.signedPdfUrl }
            : c
        )
      );
      setFeedback({ type: "success", text: "Scan kontrak bertanda tangan berhasil diarsipkan." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      id="contracts"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Generator Kontrak Otomatis (PKL / SEA)
          </h2>
          <p className="text-xs text-slate-500">
            Otomatis mengisi template perusahaan dengan data Crew, Dokumen, Kapal, dan Skala Gaji.
          </p>
        </div>
        <Link
          href="/contracts/templates"
          className="text-xs font-semibold text-brand-primary underline"
        >
          Kelola Template Kontrak
        </Link>
      </div>

      {feedback.text && (
        <div
          className={`rounded-lg border px-4 py-2.5 text-xs ${
            feedback.type === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {canGenerate && (
        <form onSubmit={handleGenerate} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-5">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Pilih Template Kontrak
              </label>
              <select
                required
                value={templateId}
                onChange={(e) => setTemplateId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {availableTemplates.length === 0 && (
                  <option value="">Belum ada template kontrak</option>
                )}
                {availableTemplates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} {t.principalId ? "(Khusus Principal)" : ""}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Mata Uang</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="USD">USD</option>
                <option value="IDR">IDR</option>
                <option value="SGD">SGD</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Basic Wage</label>
              <input
                type="number"
                min={0}
                value={basic}
                onChange={(e) => setBasic(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Fixed Overtime</label>
              <input
                type="number"
                min={0}
                value={overtime}
                onChange={(e) => setOvertime(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex items-center gap-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Leave Pay</label>
                <input
                  type="number"
                  min={0}
                  value={leavePay}
                  onChange={(e) => setLeavePay(e.target.value)}
                  className="w-36 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div className="text-xs">
                <div className="text-slate-500">Total Bulanan</div>
                <div className="text-base font-bold text-slate-900">
                  {currency} {totalMonthly.toLocaleString("en-US")}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy || !templateId}
                onClick={handlePreview}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Preview</span>
              </button>
              <button
                type="submit"
                disabled={busy || !templateId || !isGatePassed}
                className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-40"
                style={{ backgroundColor: "var(--brand-primary)" }}
              >
                <FilePlus2 className="h-4 w-4" />
                <span>{busy ? "Membuat PDF..." : "Generate & Simpan PDF"}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="space-y-2">
        <div className="text-xs font-bold text-slate-700">
          Riwayat Kontrak Terbit ({contracts.length})
        </div>
        {contracts.map((c) => (
          <div
            key={c.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-xs"
          >
            <div className="flex items-center gap-2.5">
              <FileText className="h-5 w-5 text-brand-primary" />
              <div>
                <div className="font-mono font-bold text-slate-900">
                  {c.contractNumber}{" "}
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px]">
                    v{c.version}
                  </span>
                </div>
                <div className="text-slate-500">
                  {c.template?.name} • {new Date(c.generatedAt).toLocaleString("id-ID")}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  c.status === "SIGNED_UPLOADED"
                    ? "bg-emerald-100 text-emerald-800"
                    : c.status === "SUPERSEDED"
                      ? "bg-slate-100 text-slate-500"
                      : "bg-sky-100 text-sky-800"
                }`}
              >
                {c.status}
              </span>

              <a
                href={c.pdfUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>PDF Kontrak</span>
              </a>

              {c.signedPdfUrl ? (
                <a
                  href={c.signedPdfUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 font-medium text-emerald-800"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Lihat Bertanda Tangan</span>
                </a>
              ) : (
                canUploadSigned &&
                c.status !== "SUPERSEDED" && (
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload TTD</span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      onChange={(e) => handleUploadSigned(c.id, e.target.files?.[0])}
                      className="hidden"
                    />
                  </label>
                )
              )}
            </div>
          </div>
        ))}
        {contracts.length === 0 && (
          <p className="text-xs text-slate-500">Belum ada kontrak diterbitkan untuk assignment ini.</p>
        )}
      </div>

      {previewHtml !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="font-bold text-slate-900">Preview Kontrak Assignment</h3>
              <button
                type="button"
                onClick={() => setPreviewHtml(null)}
                className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium"
              >
                Tutup
              </button>
            </div>
            <div
              className="prose prose-sm max-w-none overflow-y-auto p-6 text-slate-800"
              dangerouslySetInnerHTML={{ __html: previewHtml }}
            />
          </div>
        </div>
      )}
    </section>
  );
}

