"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Anchor,
  CheckCircle2,
  Plus,
  Send,
  Trash2,
  UploadCloud
} from "lucide-react";

export default function CrewReuploadForm({
  token,
  tenant,
  submission,
  itemsNeedingReupload,
  alreadyApprovedItems,
  documentTypes
}) {
  // Map<itemId, File>
  const [replacements, setReplacements] = useState({});
  const [additionals, setAdditionals] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [doneResult, setDoneResult] = useState(null);

  function setReplacementFile(itemId, file) {
    setReplacements((prev) => ({ ...prev, [itemId]: file || null }));
  }

  function addExtraRow() {
    setAdditionals((prev) => [
      ...prev,
      { key: `add-${Date.now()}-${prev.length}`, documentTypeId: documentTypes[0]?.id || "", file: null }
    ]);
  }

  function removeExtraRow(key) {
    setAdditionals((prev) => prev.filter((r) => r.key !== key));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    const replacementEntries = Object.entries(replacements).filter(([, f]) => Boolean(f));
    const validAdditionals = additionals.filter((a) => a.documentTypeId && a.file);

    if (replacementEntries.length === 0 && validAdditionals.length === 0) {
      setError("Unggah minimal 1 dokumen pengganti atau dokumen tambahan terlebih dahulu.");
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      for (const [itemId, file] of replacementEntries) {
        formData.append("replaceItemIds", itemId);
        formData.append("replaceFiles", file);
      }
      for (const extra of validAdditionals) {
        formData.append("additionalDocumentTypeIds", extra.documentTypeId);
        formData.append("additionalFiles", extra.file);
      }

      const res = await fetch(`/api/public/reupload/${token}/submit`, {
        method: "POST",
        body: formData
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal mengirim dokumen perbaikan.");
        return;
      }

      setDoneResult(data);
    } catch {
      setError("Koneksi terputus saat mengunggah dokumen.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <header
        className="flex items-center gap-3 rounded-2xl p-5 text-white shadow-md"
        style={{ backgroundColor: tenant.primaryColor }}
      >
        {tenant.logoUrl ? (
          <img
            src={tenant.logoUrl}
            alt={tenant.appName}
            className="h-12 w-12 rounded-xl bg-white p-1 object-contain"
          />
        ) : (
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/15">
            <Anchor className="h-6 w-6" />
          </div>
        )}
        <div>
          <h1 className="text-lg font-bold">{tenant.appName}</h1>
          <p className="text-xs text-white/85">
            Upload Ulang & Kelengkapan Dokumen • {submission.submissionCode}
          </p>
        </div>
      </header>

      {doneResult ? (
        <div className="rounded-2xl border border-emerald-200 bg-white p-7 text-center shadow-sm space-y-3">
          <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500" />
          <h2 className="text-xl font-bold text-slate-900">Dokumen Perbaikan Terkirim!</h2>
          <p className="text-sm text-slate-600">
            Sebanyak <strong>{doneResult.uploadedCount} dokumen</strong> telah masuk kembali ke tim Verifikator (Putaran Revisi #{doneResult.revisionRound}).
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div className="text-sm">
                <div className="font-bold">
                  Halo {submission.applicantName} ({submission.rankName})
                </div>
                <p className="mt-1 text-xs leading-relaxed">
                  {submission.staffRequestNote ||
                    "Staff kami meminta Anda melengkapi atau mengupload ulang dokumen berikut agar proses verifikasi dapat dilanjutkan."}
                </p>
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {itemsNeedingReupload.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
              <h2 className="text-base font-bold text-slate-900">
                Dokumen yang Diminta Staff ({itemsNeedingReupload.length})
              </h2>
              {itemsNeedingReupload.map((item) => {
                const picked = replacements[item.id];
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-orange-200 bg-orange-50/40 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-semibold text-sm text-slate-900">
                        {item.documentType.name}
                      </div>
                      <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-[11px] font-semibold text-orange-800">
                        {item.storageKey ? "Perlu Upload Ulang" : "Belum Diunggah"}
                      </span>
                    </div>
                    {item.verifierNote && (
                      <p className="text-xs text-red-700">Catatan Staff: {item.verifierNote}</p>
                    )}

                    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-orange-300 bg-white px-3 py-2.5 text-xs font-medium text-slate-700 hover:bg-orange-50">
                      <UploadCloud className="h-4 w-4 text-orange-600" />
                      <span className="truncate">
                        {picked ? picked.name : "Upload File Pengganti / Kekurangan"}
                      </span>
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                        onChange={(e) => setReplacementFile(item.id, e.target.files?.[0])}
                        className="hidden"
                      />
                    </label>
                  </div>
                );
              })}
            </section>
          )}

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Dokumen Tambahan (Opsional)</h2>
              <button
                type="button"
                onClick={addExtraRow}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Dokumen</span>
              </button>
            </div>

            {additionals.map((row) => (
              <div key={row.key} className="grid gap-2 sm:grid-cols-12 items-center">
                <select
                  value={row.documentTypeId}
                  onChange={(e) =>
                    setAdditionals((prev) =>
                      prev.map((a) =>
                        a.key === row.key ? { ...a, documentTypeId: e.target.value } : a
                      )
                    )
                  }
                  className="sm:col-span-5 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {documentTypes.map((dt) => (
                    <option key={dt.id} value={dt.id}>
                      {dt.name}
                    </option>
                  ))}
                </select>
                <label className="sm:col-span-6 flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-700">
                  <UploadCloud className="h-4 w-4 text-slate-500 shrink-0" />
                  <span className="truncate">{row.file ? row.file.name : "Pilih file"}</span>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      setAdditionals((prev) =>
                        prev.map((a) => (a.key === row.key ? { ...a, file } : a))
                      );
                    }}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => removeExtraRow(row.key)}
                  className="sm:col-span-1 text-red-600 flex justify-center"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </section>

          {alreadyApprovedItems.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-semibold text-slate-700 mb-2">
                Dokumen Sudah Disetujui (Tidak Perlu Diupload Ulang):
              </div>
              <div className="flex flex-wrap gap-2">
                {alreadyApprovedItems.map((it) => (
                  <span
                    key={it.id}
                    className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800"
                  >
                    ✓ {it.documentType.name}
                  </span>
                ))}
              </div>
            </section>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold text-white shadow-md hover:opacity-95 disabled:opacity-60"
            style={{ backgroundColor: tenant.primaryColor }}
          >
            <Send className="h-4 w-4" />
            <span>{submitting ? "Mengirim..." : "Kirim Dokumen Perbaikan"}</span>
          </button>
        </form>
      )}
    </div>
  );
}

