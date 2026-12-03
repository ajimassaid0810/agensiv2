"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Globe,
  Palette,
  Plus,
  Save,
  ShieldAlert,
  SlidersHorizontal,
  Trash2
} from "lucide-react";

const FIELD_TYPES = [
  { value: "text", label: "Text" },
  { value: "number", label: "Number" },
  { value: "date", label: "Date" },
  { value: "select", label: "Dropdown Options" },
  { value: "boolean", label: "Yes / No" }
];

export default function ClientCustomizationClient({
  initialSettings,
  initialCustomFields = [],
  canEditBranding = false,
  canEditCustomFields = false
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState(
    canEditCustomFields ? "fields" : "branding"
  );

  // Branding & Domain state
  const [branding, setBranding] = useState({
    appName: initialSettings?.appName || "CMS Crewing 1 Pintu",
    logoUrl: initialSettings?.logoUrl || "",
    letterheadLogoUrl: initialSettings?.letterheadLogoUrl || "",
    customDomain: initialSettings?.customDomain || "",
    primaryColor: initialSettings?.primaryColor || "#0F4C81",
    secondaryColor: initialSettings?.secondaryColor || "#0EA5E9"
  });

  // Policy & Numbering rules state
  const [rules, setRules] = useState({
    expiryWarningDays: initialSettings?.expiryWarningDays ?? 90,
    expiryCriticalDays: initialSettings?.expiryCriticalDays ?? 30,
    strictSignonGate: initialSettings?.strictSignonGate ?? true,
    sharedCrewPoolEnabled: initialSettings?.sharedCrewPoolEnabled ?? true,
    crewCodePrefix: initialSettings?.crewCodePrefix || "CRW",
    contractNumberPrefix: initialSettings?.contractNumberPrefix || "SEA"
  });

  // Dynamic Custom Fields Builder state
  const [fields, setFields] = useState(initialCustomFields);
  const [newField, setNewField] = useState({
    label: "",
    key: "",
    entity: "CREW",
    type: "text",
    options: "",
    required: false
  });

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  function handleLabelChange(labelVal) {
    const suggestedKey = labelVal
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
    setNewField((prev) => ({
      ...prev,
      label: labelVal,
      key: prev.keyManual ? prev.key : suggestedKey
    }));
  }

  function handleAddCustomField(e) {
    e.preventDefault();
    const label = newField.label.trim();
    const rawKey = (newField.key || label)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, "_")
      .replace(/^_+|_+$/g, "");

    if (!label || !rawKey) {
      setFeedback({ type: "error", text: "Label dan key field wajib diisi." });
      return;
    }

    if (fields.some((f) => f.entity === newField.entity && f.key === rawKey)) {
      setFeedback({
        type: "error",
        text: `Field '${rawKey}' pada entitas ${newField.entity} sudah ada.`
      });
      return;
    }

    const options =
      newField.type === "select"
        ? newField.options
            .split(",")
            .map((o) => o.trim())
            .filter(Boolean)
        : [];

    if (newField.type === "select" && options.length === 0) {
      setFeedback({
        type: "error",
        text: "Masukkan minimal 1 opsi dropdown (pisahkan dengan koma)."
      });
      return;
    }

    const created = {
      key: rawKey,
      label,
      entity: newField.entity,
      type: newField.type,
      options,
      required: newField.required
    };

    const nextFields = [...fields, created];
    setFields(nextFields);
    setNewField({
      label: "",
      key: "",
      entity: newField.entity,
      type: "text",
      options: "",
      required: false
    });
    saveCustomization({ customFieldsSchema: nextFields }, `Field '${label}' ditambahkan dan disimpan.`);
  }

  function handleRemoveField(entity, key) {
    const nextFields = fields.filter((f) => !(f.entity === entity && f.key === key));
    setFields(nextFields);
    saveCustomization({ customFieldsSchema: nextFields }, `Field '${key}' dihapus.`);
  }

  async function saveCustomization(payload, successMsg) {
    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch("/api/settings/customization", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal menyimpan customisasi." });
        return;
      }
      if (Array.isArray(data.customFields)) {
        setFields(data.customFields);
      }
      setFeedback({ type: "success", text: successMsg || "Pengaturan berhasil disimpan." });
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">
          Customisasi Klien &amp; White-Label Penuh
        </h1>
        <p className="text-sm text-slate-600">
          Konfigurasi branding, domain, custom fields dinamis (Crew, Kontrak &amp; Export), serta aturan operasional klien tanpa ubah kode inti.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {canEditCustomFields && (
          <button
            type="button"
            onClick={() => setActiveTab("fields")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium transition ${
              activeTab === "fields"
                ? "text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
            style={activeTab === "fields" ? { backgroundColor: "var(--brand-primary)" } : undefined}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>Dynamic Custom Fields ({fields.length})</span>
          </button>
        )}
        {canEditBranding && (
          <>
            <button
              type="button"
              onClick={() => setActiveTab("branding")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium transition ${
                activeTab === "branding"
                  ? "text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
              style={
                activeTab === "branding" ? { backgroundColor: "var(--brand-primary)" } : undefined
              }
            >
              <Palette className="h-4 w-4" />
              <span>White-Label &amp; Custom Domain</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("rules")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium transition ${
                activeTab === "rules"
                  ? "text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
              style={activeTab === "rules" ? { backgroundColor: "var(--brand-primary)" } : undefined}
            >
              <ShieldAlert className="h-4 w-4" />
              <span>Aturan Bisnis &amp; Penomoran</span>
            </button>
          </>
        )}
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

      {/* TAB 1: DYNAMIC CUSTOM FIELDS */}
      {activeTab === "fields" && canEditCustomFields && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
            <h2 className="text-base font-bold text-slate-900">Tambah Custom Field Baru</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Field bertipe CREW otomatis tampil di Profil Crew, Placeholder Kontrak{" "}
              <code className="rounded bg-slate-100 px-1">{"{{crew.custom.<key>}}"}</code>, dan Pilihan Kolom Export Excel.
            </p>

            <form onSubmit={handleAddCustomField} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Label Field *
                </label>
                <input
                  type="text"
                  required
                  value={newField.label}
                  onChange={(e) => handleLabelChange(e.target.value)}
                  placeholder="Contoh: Ukuran Wearpack / Golongan Darah"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Key Variabel *
                  </label>
                  <input
                    type="text"
                    required
                    value={newField.key}
                    onChange={(e) =>
                      setNewField({ ...newField, key: e.target.value, keyManual: true })
                    }
                    placeholder="wearpack_size"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Entitas</label>
                  <select
                    value={newField.entity}
                    onChange={(e) => setNewField({ ...newField, entity: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="CREW">Profil Crew</option>
                    <option value="DOCUMENT">Dokumen Crew</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Tipe Input</label>
                <select
                  value={newField.type}
                  onChange={(e) => setNewField({ ...newField, type: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {FIELD_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              {newField.type === "select" && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Opsi Dropdown (Pisahkan dengan koma) *
                  </label>
                  <input
                    type="text"
                    required
                    value={newField.options}
                    onChange={(e) => setNewField({ ...newField, options: e.target.value })}
                    placeholder="Contoh: M, L, XL, XXL"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              )}

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={newField.required}
                  onChange={(e) => setNewField({ ...newField, required: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300"
                />
                <span>Tandai sebagai wajib diisi staff</span>
              </label>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                style={{ backgroundColor: "var(--brand-primary)" }}
              >
                <Plus className="h-4 w-4" />
                <span>{saving ? "Menyimpan..." : "Tambah & Simpan Field"}</span>
              </button>
            </form>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
            <h2 className="text-base font-bold text-slate-900">
              Daftar Custom Fields Aktif ({fields.length})
            </h2>
            <div className="mt-3 space-y-2.5">
              {fields.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
                  Belum ada custom field yang didefinisikan. Tambahkan di form sebelah kiri sesuai permintaan klien (misal Ukuran Baju, Nama Bank Rekening, Golongan Darah).
                </div>
              ) : (
                fields.map((f) => (
                  <div
                    key={`${f.entity}:${f.key}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900 text-sm">{f.label}</span>
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                          {f.entity}
                        </span>
                        <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800">
                          {f.type}
                        </span>
                        {f.required && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            Wajib
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        Placeholder:{" "}
                        <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] border border-slate-200">
                          {`{{${f.entity === "DOCUMENT" ? "doc" : "crew"}.custom.${f.key}}}`}
                        </code>
                        {f.type === "select" && f.options?.length > 0 && (
                          <span className="ml-2">Opsi: {f.options.join(", ")}</span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveField(f.entity, f.key)}
                      className="rounded-lg border border-red-200 bg-white p-2 text-red-600 hover:bg-red-50"
                      title="Hapus Field"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: BRANDING & CUSTOM DOMAIN */}
      {activeTab === "branding" && canEditBranding && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveCustomization(branding, "Pengaturan White-Label & Domain berhasil disimpan.");
          }}
          className="max-w-3xl space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Nama Aplikasi / Header *
              </label>
              <input
                type="text"
                required
                value={branding.appName}
                onChange={(e) => setBranding({ ...branding, appName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                URL Logo Sidebar &amp; Login
              </label>
              <input
                type="url"
                value={branding.logoUrl}
                onChange={(e) => setBranding({ ...branding, logoUrl: e.target.value })}
                placeholder="https://example.com/logo.png"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                URL Logo Kop Surat PDF / Laporan
              </label>
              <input
                type="url"
                value={branding.letterheadLogoUrl}
                onChange={(e) =>
                  setBranding({ ...branding, letterheadLogoUrl: e.target.value })
                }
                placeholder="https://example.com/letterhead.png"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Warna Primer
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={branding.primaryColor}
                  onChange={(e) => setBranding({ ...branding, primaryColor: e.target.value })}
                  className="h-10 w-12 cursor-pointer rounded border border-slate-300 p-0.5"
                />
                <input
                  type="text"
                  value={branding.primaryColor}
                  onChange={(e) => setBranding({ ...branding, primaryColor: e.target.value })}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Warna Sekunder
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={branding.secondaryColor}
                  onChange={(e) => setBranding({ ...branding, secondaryColor: e.target.value })}
                  className="h-10 w-12 cursor-pointer rounded border border-slate-300 p-0.5"
                />
                <input
                  type="text"
                  value={branding.secondaryColor}
                  onChange={(e) => setBranding({ ...branding, secondaryColor: e.target.value })}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Custom Domain White-Label (Opsional)
              </label>
              <div className="relative">
                <Globe className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={branding.customDomain}
                  onChange={(e) => setBranding({ ...branding, customDomain: e.target.value })}
                  placeholder="crewing.perusahaanklien.com"
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm font-mono"
                />
              </div>
              <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                <strong>Panduan DNS CNAME:</strong> Arahkan DNS record bertipe{" "}
                <code className="rounded bg-white px-1 font-mono">CNAME</code> dari domain klien
                Anda (misal{" "}
                <code className="rounded bg-white px-1 font-mono">
                  {branding.customDomain || "crewing.namaklien.com"}
                </code>
                ) ke host platform Anda agar sistem otomatis mengenali branding tenant berdasarkan
                header <code className="rounded bg-white px-1 font-mono">Host</code>.
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white"
            style={{ backgroundColor: "var(--brand-primary)" }}
          >
            <Save className="h-4 w-4" />
            <span>{saving ? "Menyimpan..." : "Simpan Branding & Domain"}</span>
          </button>
        </form>
      )}

      {/* TAB 3: POLICY TUNING & NUMBERING */}
      {activeTab === "rules" && canEditBranding && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveCustomization(rules, "Aturan bisnis & format penomoran berhasil disimpan.");
          }}
          className="max-w-3xl space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Ambang Alert Warning (Hari sebelum Expired)
              </label>
              <input
                type="number"
                min={7}
                max={365}
                value={rules.expiryWarningDays}
                onChange={(e) =>
                  setRules({ ...rules, expiryWarningDays: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Ambang Alert Critical (Hari sebelum Expired)
              </label>
              <input
                type="number"
                min={1}
                max={180}
                value={rules.expiryCriticalDays}
                onChange={(e) =>
                  setRules({ ...rules, expiryCriticalDays: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Prefix Kode Crew (Otomatis)
              </label>
              <input
                type="text"
                maxLength={8}
                value={rules.crewCodePrefix}
                onChange={(e) =>
                  setRules({ ...rules, crewCodePrefix: e.target.value.toUpperCase() })
                }
                placeholder="CRW"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Contoh output: <code>{rules.crewCodePrefix || "CRW"}-0001</code>
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Prefix Nomor Kontrak PKL / SEA
              </label>
              <input
                type="text"
                maxLength={8}
                value={rules.contractNumberPrefix}
                onChange={(e) =>
                  setRules({ ...rules, contractNumberPrefix: e.target.value.toUpperCase() })
                }
                placeholder="SEA"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Contoh output: <code>{rules.contractNumberPrefix || "SEA"}/KNT/2026/11/0001</code>
              </p>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={rules.strictSignonGate}
                onChange={(e) =>
                  setRules({ ...rules, strictSignonGate: e.target.checked })
                }
                className="mt-1 h-4 w-4 rounded border-slate-300"
              />
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Aktifkan Strict Sign-On Document Gate
                </div>
                <p className="text-xs text-slate-600">
                  Jika aktif, sistem menolak perubahan status ke ONBOARD atau penerbitan kontrak jika sertifikat wajib belum lengkap (kecuali di-override Manager).
                </p>
              </div>
            </label>

            <label className="flex items-start gap-3 cursor-pointer border-t border-slate-200 pt-3">
              <input
                type="checkbox"
                checked={rules.sharedCrewPoolEnabled}
                onChange={(e) =>
                  setRules({ ...rules, sharedCrewPoolEnabled: e.target.checked })
                }
                className="mt-1 h-4 w-4 rounded border-slate-300"
              />
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Aktifkan Shared Crew Pool Agensi (Standby Lintas Partner)
                </div>
                <p className="text-xs text-slate-600">
                  Crew STANDBY bertanda Agency Pool dapat dilihat dan direkrut antar Business Partner oleh PIC terkait.
                </p>
              </div>
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white"
            style={{ backgroundColor: "var(--brand-primary)" }}
          >
            <Save className="h-4 w-4" />
            <span>{saving ? "Menyimpan..." : "Simpan Aturan & Penomoran"}</span>
          </button>
        </form>
      )}
    </div>
  );
}

