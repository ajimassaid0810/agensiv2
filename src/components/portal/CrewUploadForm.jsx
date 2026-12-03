"use client";

import { useState } from "react";
import {
  Anchor,
  CheckCircle2,
  FileText,
  Plus,
  Send,
  Trash2,
  UploadCloud
} from "lucide-react";

function formatSize(bytes) {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function CrewUploadForm({
  tenant,
  initialPartner = null,
  partners = [],
  ranks,
  documentTypes
}) {
  const [applicantName, setApplicantName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [rankId, setRankId] = useState(ranks[0]?.id || "");
  const [targetPrincipalId, setTargetPrincipalId] = useState(initialPartner?.id || "");
  const [passportNoHint, setPassportNoHint] = useState("");
  const [seamanBookNoHint, setSeamanBookNoHint] = useState("");
  const EXTRA_EMPTY = { birthDate: "", gender: "", nationality: "Indonesia", whatsapp: "", previousVesselExperience: "", seaServiceMonths: "" };
  const [extra, setExtra] = useState(EXTRA_EMPTY);
  const setX = (k) => (e) => setExtra((x) => ({ ...x, [k]: e.target.value }));

  const [rows, setRows] = useState([
    { key: "row-1", documentTypeId: documentTypes[0]?.id || "", file: null, previewUrl: null }
  ]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  function addRow() {
    setRows((prev) => [
      ...prev,
      {
        key: `row-${Date.now()}-${prev.length}`,
        documentTypeId: documentTypes[0]?.id || "",
        file: null,
        previewUrl: null
      }
    ]);
  }

  function removeRow(key) {
    setRows((prev) => {
      const target = prev.find((r) => r.key === key);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((r) => r.key !== key);
    });
  }

  function updateRowType(key, documentTypeId) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, documentTypeId } : r)));
  }

  function updateRowFile(key, file) {
    setRows((prev) =>
      prev.map((r) => {
        if (r.key !== key) return r;
        if (r.previewUrl) URL.revokeObjectURL(r.previewUrl);
        const previewUrl =
          file && file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
        return { ...r, file: file || null, previewUrl };
      })
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    // Documents are optional at registration; missing ones are requested later by the recruitment team.
    const validRows = rows.filter((r) => r.documentTypeId && r.file);

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("applicantName", applicantName);
      formData.append("phone", phone);
      if (email) formData.append("email", email);
      if (rankId) formData.append("rankId", rankId);
      if (targetPrincipalId) formData.append("targetPrincipalId", targetPrincipalId);
      if (passportNoHint) formData.append("passportNoHint", passportNoHint);
      if (seamanBookNoHint) formData.append("seamanBookNoHint", seamanBookNoHint);
      for (const [k, v] of Object.entries(extra)) if (v) formData.append(k, v);

      for (const row of validRows) {
        formData.append("documentTypeIds", row.documentTypeId);
        formData.append("files", row.file);
      }

      const res = await fetch(`/api/public/portal/${tenant.code}/submit`, {
        method: "POST",
        body: formData
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal mengirim dokumen.");
        return;
      }

      setResult({
        submissionCode: data.submissionCode,
        candidateCode: data.candidateCode,
        itemCount: data.itemCount,
        applicantName
      });
    } catch {
      setError("Koneksi terputus saat mengunggah berkas. Silakan coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  function resetAll() {
    rows.forEach((r) => {
      if (r.previewUrl) URL.revokeObjectURL(r.previewUrl);
    });
    setResult(null);
    setApplicantName("");
    setPhone("");
    setEmail("");
    setPassportNoHint("");
    setSeamanBookNoHint("");
    setExtra(EXTRA_EMPTY);
    setRows([
      { key: `row-${Date.now()}`, documentTypeId: documentTypes[0]?.id || "", file: null, previewUrl: null }
    ]);
    setError("");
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
            Portal Upload Dokumen Awal Crew • {tenant.name}
          </p>
          {initialPartner && (
            <div className="mt-1 inline-flex items-center rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold text-white">
              Penempatan Partner: {initialPartner.name}
            </div>
          )}
        </div>
      </header>

      {result ? (
        <div className="rounded-2xl border border-emerald-200 bg-white p-7 text-center shadow-sm space-y-4">
          <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500" />
          <div>
            <h2 className="text-xl font-bold text-slate-900">Berkas Berhasil Dikirim!</h2>
            <p className="mt-1 text-sm text-slate-600">
              Terima kasih <strong>{result.applicantName}</strong>.{" "}
              {result.itemCount > 0 ? (
                <>Sebanyak <strong>{result.itemCount} dokumen</strong> telah masuk ke antrean tim Verifikator.</>
              ) : (
                <>Pendaftaran Anda telah diterima oleh tim rekrutmen.</>
              )}
            </p>
          </div>
          <div className="mx-auto inline-block rounded-xl border border-slate-200 bg-slate-50 px-5 py-3">
            {result.submissionCode && (
              <>
                <div className="text-xs text-slate-500">Kode Referensi Anda</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-slate-900">{result.submissionCode}</div>
              </>
            )}
            {result.candidateCode && (
              <>
                <div className="mt-2 text-xs text-slate-500">Candidate ID</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-slate-900">{result.candidateCode}</div>
              </>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Simpan kode referensi di atas. Jika ada dokumen yang kurang, tim kami akan menghubungi Anda via WhatsApp.
          </p>
          <button
            type="button"
            onClick={resetAll}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Kirim Berkas Crew Lainnya
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">1. Identitas Pelaut</h2>
              <p className="text-xs text-slate-500">
                Isi data diri singkat untuk memudahkan verifikasi dan pencocokan profil.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {partners.length > 0 && (
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Business Partner / Principal Tujuan (Opsional)
                  </label>
                  <select
                    value={targetPrincipalId}
                    onChange={(e) => setTargetPrincipalId(e.target.value)}
                    disabled={Boolean(initialPartner)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm disabled:bg-slate-50 disabled:text-slate-700"
                  >
                    <option value="">Umum / Belum Ditentukan</option>
                    {partners.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                        {p.country ? ` (${p.country})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Nama Lengkap (Sesuai Passport/Buku Pelaut) *
                </label>
                <input
                  type="text"
                  required
                  value={applicantName}
                  onChange={(e) => setApplicantName(e.target.value)}
                  placeholder="Contoh: Ahmad Yani"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Nomor HP / WhatsApp Aktif *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0812xxxxxxxx"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Email (Opsional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="pelaut@email.com"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Posisi / Rank *
                </label>
                <select
                  value={rankId}
                  onChange={(e) => setRankId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                >
                  {ranks.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  No. Passport (Opsional)
                </label>
                <input
                  type="text"
                  value={passportNoHint}
                  onChange={(e) => setPassportNoHint(e.target.value)}
                  placeholder="Membantu pencocokan profil"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  No. Buku Pelaut (Opsional)
                </label>
                <input
                  type="text"
                  value={seamanBookNoHint}
                  onChange={(e) => setSeamanBookNoHint(e.target.value)}
                  placeholder="Membantu pencocokan profil"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Tanggal Lahir</label>
                <input type="date" value={extra.birthDate} onChange={setX("birthDate")} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Jenis Kelamin</label>
                <select value={extra.gender} onChange={setX("gender")} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm">
                  <option value="">-</option>
                  <option value="MALE">Laki-laki</option>
                  <option value="FEMALE">Perempuan</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Kewarganegaraan</label>
                <input type="text" value={extra.nationality} onChange={setX("nationality")} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">WhatsApp (jika berbeda dari No. HP)</label>
                <input type="tel" value={extra.whatsapp} onChange={setX("whatsapp")} placeholder="0812xxxxxxxx" className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Total Masa Layar (bulan)</label>
                <input type="number" min="0" value={extra.seaServiceMonths} onChange={setX("seaServiceMonths")} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">Pengalaman Kapal Sebelumnya</label>
                <textarea rows={2} value={extra.previousVesselExperience} onChange={setX("previousVesselExperience")} placeholder="Nama kapal, tipe kapal, jabatan, tahun" className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" />
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">2. Upload Dokumen Awal (Opsional)</h2>
                <p className="text-xs text-slate-500">
                  Format JPG, PNG, atau PDF (maks. 10 MB per file). Pastikan tulisan terbaca jelas.
                </p>
              </div>
              <button
                type="button"
                onClick={addRow}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Dokumen</span>
              </button>
            </div>

            <div className="space-y-3">
              {rows.map((row, idx) => (
                <div
                  key={row.key}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-600">
                      Dokumen #{idx + 1}
                    </span>
                    {rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeRow(row.key)}
                        className="inline-flex items-center gap-1 text-xs text-red-600 hover:underline"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Hapus</span>
                      </button>
                    )}
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <select
                      value={row.documentTypeId}
                      onChange={(e) => updateRowType(row.key, e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      {documentTypes.map((dt) => (
                        <option key={dt.id} value={dt.id}>
                          {dt.name}
                        </option>
                      ))}
                    </select>

                    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:border-slate-400">
                      <UploadCloud className="h-4 w-4 text-slate-500 shrink-0" />
                      <span className="truncate">
                        {row.file ? row.file.name : "Pilih / Foto Dokumen"}
                      </span>
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                        onChange={(e) => updateRowFile(row.key, e.target.files?.[0])}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {row.file && (
                    <div className="flex items-center gap-3 rounded-lg bg-white p-2 border border-slate-200">
                      {row.previewUrl ? (
                        <img
                          src={row.previewUrl}
                          alt="Preview"
                          className="h-12 w-12 rounded object-cover border border-slate-200"
                        />
                      ) : (
                        <div className="flex h-12 w-12 items-center justify-center rounded bg-red-50 text-red-600">
                          <FileText className="h-6 w-6" />
                        </div>
                      )}
                      <div className="min-w-0 text-xs">
                        <div className="truncate font-medium text-slate-800">{row.file.name}</div>
                        <div className="text-slate-400">{formatSize(row.file.size)}</div>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold text-white shadow-md transition hover:opacity-95 disabled:opacity-60"
            style={{ backgroundColor: tenant.primaryColor }}
          >
            <Send className="h-4 w-4" />
            <span>{submitting ? "Mengunggah Dokumen..." : "Kirim Dokumen ke Verifikator"}</span>
          </button>
        </form>
      )}
    </div>
  );
}

