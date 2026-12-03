"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Copy,
  ExternalLink,
  History,
  MessageCircle,
  Plus,
  Save,
  Send,
  Ship,
  Trash2
} from "lucide-react";
import { VESSEL_TYPES } from "@/lib/master-constants";

const EXP_BADGE = {
  SAFE: "bg-emerald-100 text-emerald-800",
  WARNING: "bg-amber-100 text-amber-800",
  CRITICAL: "bg-orange-100 text-orange-800",
  EXPIRED: "bg-red-100 text-red-700",
  NO_EXPIRY: "bg-slate-100 text-slate-600"
};

function toDateInput(d) {
  if (!d) return "";
  const dt = new Date(d);
  return Number.isNaN(dt.getTime()) ? "" : dt.toISOString().slice(0, 10);
}

export default function CrewDetailClient({
  initialCrew,
  initialSubmissions,
  ranks,
  documentTypes,
  customFieldsSchema = [],
  accessiblePartners = [],
  canEdit,
  canRequestUpdate,
  canManageAssignment = false
}) {
  const router = useRouter();
  const [crew, setCrew] = useState(initialCrew);
  const [activeTab, setActiveTab] = useState("docs"); // docs | biodata | sea | history
  const [showArchive, setShowArchive] = useState(false);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  // Biodata form
  const [form, setForm] = useState(() => {
    let parsedCustom = {};
    try {
      parsedCustom = JSON.parse(initialCrew.customData || "{}");
    } catch {}
    return {
      fullName: initialCrew.fullName,
      phone: initialCrew.phone,
      email: initialCrew.email || "",
      currentRankId: initialCrew.currentRankId || "",
      operationalStatus: initialCrew.operationalStatus,
      passportNo: initialCrew.passportNo || "",
      seamanBookNo: initialCrew.seamanBookNo || "",
      birthPlace: initialCrew.birthPlace || "",
      birthDate: toDateInput(initialCrew.birthDate),
      address: initialCrew.address || "",
      nextOfKinName: initialCrew.nextOfKinName || "",
      nextOfKinPhone: initialCrew.nextOfKinPhone || "",
      customData: parsedCustom
    };
  });

  // Sea service modal/form
  const [seaForm, setSeaForm] = useState({
    vesselName: "",
    vesselType: "BULK_CARRIER",
    flag: "Indonesia",
    rankName: initialCrew.currentRank?.name || "",
    companyName: "",
    signOnDate: "",
    signOffDate: ""
  });

  // Request Document Update Modal
  const [showReqModal, setShowReqModal] = useState(false);
  const [reqDocIds, setReqDocIds] = useState([]);
  const [reqNote, setReqNote] = useState("");
  const [reqResult, setReqResult] = useState(null);

  const currentDocs = crew.documents.filter((d) => d.isCurrent);
  const archivedDocs = crew.documents.filter((d) => !d.isCurrent);
  const displayedDocs = showArchive ? crew.documents : currentDocs;

  async function handleSaveBiodata(e) {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch(`/api/crews/${crew.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal menyimpan biodata." });
        return;
      }
      setCrew((prev) => ({ ...prev, ...data.crew }));
      setFeedback({ type: "success", text: "Biodata Crew berhasil diperbarui." });
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleAddSeaService(e) {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch(`/api/crews/${crew.id}/sea-services`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(seaForm)
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal menambah riwayat layar." });
        return;
      }
      setCrew((prev) => ({
        ...prev,
        seaServices: [data.seaService, ...prev.seaServices]
      }));
      setSeaForm({
        vesselName: "",
        vesselType: "BULK_CARRIER",
        flag: "Indonesia",
        rankName: crew.currentRank?.name || "",
        companyName: "",
        signOnDate: "",
        signOffDate: ""
      });
      setFeedback({ type: "success", text: "Riwayat berlayar ditambahkan." });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteSeaService(serviceId) {
    const res = await fetch(`/api/crews/${crew.id}/sea-services?serviceId=${serviceId}`, {
      method: "DELETE"
    });
    if (res.ok) {
      setCrew((prev) => ({
        ...prev,
        seaServices: prev.seaServices.filter((s) => s.id !== serviceId)
      }));
    }
  }

  async function handleSendDocRequest(e) {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch(`/api/crews/${crew.id}/request-document-update`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentTypeIds: reqDocIds,
          staffRequestNote: reqNote
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal membuat link upload." });
        return;
      }
      setReqResult(data);
    } finally {
      setSaving(false);
    }
  }

  const initials = crew.fullName
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-4">
          <Link
            href="/crews"
            className="rounded-lg border border-slate-300 p-2 text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div
            className="flex h-14 w-14 items-center justify-center rounded-2xl text-lg font-bold text-white"
            style={{ backgroundColor: "var(--brand-primary)" }}
          >
            {initials}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-slate-400">
                {crew.crewCode}
              </span>
              {(crew.candidates || []).map((c) => (
                <Link
                  key={c.id}
                  href={`/recruitment/candidates/${c.id}`}
                  title={`Recruitment application${c.confirmedPrincipal?.name ? ` for ${c.confirmedPrincipal.name}` : ""}`}
                  className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-800 hover:bg-indigo-100"
                >
                  {c.candidateCode}
                </Link>
              ))}
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                {crew.operationalStatus}
              </span>
              {(crew.partnerLinks || []).map((link) => (
                <span
                  key={link.principalId}
                  className="rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800"
                >
                  {link.principal?.name || link.principalId}
                </span>
              ))}
              {crew.poolVisibility === "PARTNER_DEDICATED" && (
                <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                  Dedicated Partner
                </span>
              )}
            </div>
            <h1 className="text-xl font-bold text-slate-900">{crew.fullName}</h1>
            <p className="text-xs text-slate-600">
              {crew.currentRank?.name || "Tanpa Rank"} • {crew.phone}{" "}
              {crew.email ? `• ${crew.email}` : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={`https://wa.me/${String(crew.phone || "").replace(/[^0-9]/g, "")}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Chat WhatsApp</span>
          </a>

          {canManageAssignment && (
            <Link
              href={`/assignments?crewId=${crew.id}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100"
            >
              <Ship className="h-4 w-4" />
              <span>Jadwalkan Sign-On</span>
            </Link>
          )}

          {canRequestUpdate && (
            <button
              type="button"
              onClick={() => {
                setReqResult(null);
                setReqDocIds([]);
                setReqNote("");
                setShowReqModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white"
              style={{ backgroundColor: "var(--brand-primary)" }}
            >
              <Send className="h-4 w-4" />
              <span>Minta Update Dokumen</span>
            </button>
          )}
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

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { key: "docs", label: `Dokumen (${currentDocs.length})` },
          { key: "biodata", label: "Biodata & Custom Fields" },
          { key: "sea", label: `Riwayat Berlayar (${crew.seaServices.length})` },
          { key: "history", label: `Riwayat Submission (${initialSubmissions.length})` }
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setActiveTab(t.key)}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
              activeTab === t.key
                ? "text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
            style={activeTab === t.key ? { backgroundColor: "var(--brand-primary)" } : undefined}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === "docs" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">
              Dokumen Resmi Crew
            </h2>
            {archivedDocs.length > 0 && (
              <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showArchive}
                  onChange={(e) => setShowArchive(e.target.checked)}
                />
                <History className="h-3.5 w-3.5" />
                <span>Tampilkan Arsip Lama ({archivedDocs.length})</span>
              </label>
            )}
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Jenis Dokumen</th>
                  <th className="px-4 py-3">No. Sertifikat</th>
                  <th className="px-4 py-3">Terbit / Expired</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Preview</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayedDocs.map((doc) => (
                  <tr
                    key={doc.id}
                    className={doc.isCurrent ? "hover:bg-slate-50/60" : "bg-slate-50 text-slate-400"}
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">
                        {doc.documentType.name}
                        {!doc.isCurrent && (
                          <span className="ml-2 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-600">
                            Arsip Lama
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">
                        Diverifikasi oleh {doc.verifiedBy?.fullName || "Verifikator"}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{doc.docNumber || "-"}</td>
                    <td className="px-4 py-3 text-xs">
                      <div>
                        Terbit:{" "}
                        {doc.issueDate
                          ? new Date(doc.issueDate).toLocaleDateString("id-ID")
                          : "-"}
                      </div>
                      <div>
                        Exp:{" "}
                        {doc.expiryDate
                          ? new Date(doc.expiryDate).toLocaleDateString("id-ID")
                          : "Seumur Hidup"}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            EXP_BADGE[doc.expiryStatus] || "bg-slate-100"
                          }`}
                        >
                          {doc.expiryStatus}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          {doc.authenticityStatus}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {doc.previewUrl && (
                        <a
                          href={doc.previewUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Lihat</span>
                        </a>
                      )}
                    </td>
                  </tr>
                ))}
                {displayedDocs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                      Belum ada dokumen resmi untuk crew ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "biodata" && (
        <form
          onSubmit={handleSaveBiodata}
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Nama Lengkap *</label>
              <input
                type="text"
                required
                disabled={!canEdit}
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">No. WhatsApp *</label>
              <input
                type="text"
                required
                disabled={!canEdit}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Email</label>
              <input
                type="email"
                disabled={!canEdit}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Rank Utama</label>
              <select
                disabled={!canEdit}
                value={form.currentRankId}
                onChange={(e) => setForm({ ...form, currentRankId: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">-- Pilih Rank --</option>
                {ranks.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Status Operasional
              </label>
              <select
                disabled={!canEdit}
                value={form.operationalStatus}
                onChange={(e) => setForm({ ...form, operationalStatus: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="STANDBY">STANDBY</option>
                <option value="ASSIGNED">ASSIGNED</option>
                <option value="ONBOARD">ONBOARD</option>
                <option value="INACTIVE">INACTIVE</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">No. Passport</label>
              <input
                type="text"
                disabled={!canEdit}
                value={form.passportNo}
                onChange={(e) => setForm({ ...form, passportNo: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">No. Buku Pelaut</label>
              <input
                type="text"
                disabled={!canEdit}
                value={form.seamanBookNo}
                onChange={(e) => setForm({ ...form, seamanBookNo: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Tempat Lahir</label>
              <input
                type="text"
                disabled={!canEdit}
                value={form.birthPlace}
                onChange={(e) => setForm({ ...form, birthPlace: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Tanggal Lahir</label>
              <input
                type="date"
                disabled={!canEdit}
                value={form.birthDate}
                onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Kontak Darurat (Next of Kin)
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={form.nextOfKinName}
                onChange={(e) => setForm({ ...form, nextOfKinName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                No. HP Kontak Darurat
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={form.nextOfKinPhone}
                onChange={(e) => setForm({ ...form, nextOfKinPhone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">Alamat</label>
              <input
                type="text"
                disabled={!canEdit}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {customFieldsSchema.length > 0 && (
            <div className="border-t border-slate-100 pt-4">
              <h3 className="mb-3 text-sm font-bold text-slate-900">Custom Fields Klien</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {customFieldsSchema.map((cf) => {
                  const val = form.customData?.[cf.key] ?? "";
                  const setVal = (next) =>
                    setForm({
                      ...form,
                      customData: { ...form.customData, [cf.key]: next }
                    });

                  return (
                    <div key={cf.key}>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        {cf.label}
                        {cf.required && <span className="ml-1 text-red-500">*</span>}
                      </label>
                      {cf.type === "select" ? (
                        <select
                          disabled={!canEdit}
                          required={Boolean(cf.required)}
                          value={val}
                          onChange={(e) => setVal(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                          <option value="">-- Pilih --</option>
                          {(cf.options || []).map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : cf.type === "boolean" ? (
                        <select
                          disabled={!canEdit}
                          required={Boolean(cf.required)}
                          value={val}
                          onChange={(e) => setVal(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                          <option value="">-- Pilih --</option>
                          <option value="Ya">Ya</option>
                          <option value="Tidak">Tidak</option>
                        </select>
                      ) : (
                        <input
                          type={cf.type === "number" ? "number" : cf.type === "date" ? "date" : "text"}
                          disabled={!canEdit}
                          required={Boolean(cf.required)}
                          value={val}
                          onChange={(e) => setVal(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {canEdit && (
            <div className="pt-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white"
                style={{ backgroundColor: "var(--brand-primary)" }}
              >
                <Save className="h-4 w-4" />
                <span>{saving ? "Menyimpan..." : "Simpan Perubahan Biodata"}</span>
              </button>
            </div>
          )}
        </form>
      )}

      {activeTab === "sea" && (
        <div className="space-y-4">
          {canEdit && (
            <form
              onSubmit={handleAddSeaService}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
            >
              <h3 className="text-sm font-bold text-slate-900">Tambah Riwayat Berlayar</h3>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  placeholder="Nama Kapal *"
                  value={seaForm.vesselName}
                  onChange={(e) => setSeaForm({ ...seaForm, vesselName: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <select
                  value={seaForm.vesselType}
                  onChange={(e) => setSeaForm({ ...seaForm, vesselType: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {VESSEL_TYPES.map((vt) => (
                    <option key={vt.value} value={vt.value}>
                      {vt.label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Rank *"
                  value={seaForm.rankName}
                  onChange={(e) => setSeaForm({ ...seaForm, rankName: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder="Perusahaan / Principal"
                  value={seaForm.companyName}
                  onChange={(e) => setSeaForm({ ...seaForm, companyName: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="date"
                  required
                  value={seaForm.signOnDate}
                  onChange={(e) => setSeaForm({ ...seaForm, signOnDate: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="date"
                  value={seaForm.signOffDate}
                  onChange={(e) => setSeaForm({ ...seaForm, signOffDate: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white"
                style={{ backgroundColor: "var(--brand-primary)" }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Simpan Riwayat Layar</span>
              </button>
            </form>
          )}

          <div className="space-y-2">
            {crew.seaServices.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-center gap-3">
                  <Ship className="h-5 w-5 text-brand-primary" />
                  <div>
                    <div className="font-semibold text-sm text-slate-900">
                      {s.vesselName} ({s.rankName})
                    </div>
                    <div className="text-xs text-slate-500">
                      {s.vesselType} • {s.companyName || "-"} •{" "}
                      {new Date(s.signOnDate).toLocaleDateString("id-ID")} s/d{" "}
                      {s.signOffDate
                        ? new Date(s.signOffDate).toLocaleDateString("id-ID")
                        : "Sekarang"}
                    </div>
                  </div>
                </div>
                {canEdit && (
                  <button
                    onClick={() => handleDeleteSeaService(s.id)}
                    className="rounded p-1.5 text-red-500 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
            {crew.seaServices.length === 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
                Belum ada riwayat berlayar tercatat.
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === "history" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          {initialSubmissions.map((sub) => (
            <div
              key={sub.id}
              className="flex items-center justify-between border-b border-slate-100 pb-3 last:border-0 last:pb-0"
            >
              <div>
                <div className="font-mono text-xs font-bold text-slate-800">
                  {sub.submissionCode} • {sub.status}
                </div>
                <div className="text-xs text-slate-500">
                  Revisi #{sub.currentRevisionRound} •{" "}
                  {new Date(sub.updatedAt).toLocaleString("id-ID")}
                </div>
              </div>
              <Link
                href={`/verifications/${sub.id}`}
                className="text-xs font-semibold text-brand-primary underline"
              >
                Lihat Detail
              </Link>
            </div>
          ))}
          {initialSubmissions.length === 0 && (
            <p className="text-sm text-slate-500">Belum ada riwayat submission.</p>
          )}
        </div>
      )}

      {showReqModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">
              Minta Update / Upload Dokumen ke {crew.fullName}
            </h2>
            {reqResult ? (
              <div className="mt-4 space-y-4">
                <p className="text-xs text-slate-600">
                  Link upload khusus telah dibuat dan otomatis terhubung ke profil crew ini.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={reqResult.reuploadUrl}
                    className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => navigator.clipboard.writeText(reqResult.reuploadUrl)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Salin</span>
                  </button>
                </div>
                <div className="flex justify-between pt-2">
                  <a
                    href={reqResult.whatsappUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>Chat WhatsApp Manual</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setShowReqModal(false)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs text-slate-700"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSendDocRequest} className="mt-4 space-y-3">
                <div className="grid max-h-48 grid-cols-2 gap-2 overflow-y-auto rounded-lg border border-slate-200 p-3">
                  {documentTypes.map((dt) => {
                    const checked = reqDocIds.includes(dt.id);
                    return (
                      <label key={dt.id} className="flex items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setReqDocIds((prev) =>
                              checked ? prev.filter((id) => id !== dt.id) : [...prev, dt.id]
                            )
                          }
                        />
                        <span className="truncate">{dt.name}</span>
                      </label>
                    );
                  })}
                </div>
                <textarea
                  rows={2}
                  value={reqNote}
                  onChange={(e) => setReqNote(e.target.value)}
                  placeholder="Catatan tambahan untuk crew..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowReqModal(false)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={saving || reqDocIds.length === 0}
                    className="rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    style={{ backgroundColor: "var(--brand-primary)" }}
                  >
                    {saving ? "Membuat Link..." : "Buat Link Upload"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

