"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Save } from "lucide-react";

export default function BrandingFormClient({ initialSettings }) {
  const router = useRouter();
  const [appName, setAppName] = useState(initialSettings?.appName || "CMS Crewing 1 Pintu");
  const [logoUrl, setLogoUrl] = useState(initialSettings?.logoUrl || "");
  const [primaryColor, setPrimaryColor] = useState(initialSettings?.primaryColor || "#0F4C81");
  const [secondaryColor, setSecondaryColor] = useState(initialSettings?.secondaryColor || "#0EA5E9");
  const [sharedCrewPoolEnabled, setSharedCrewPoolEnabled] = useState(
    initialSettings?.sharedCrewPoolEnabled ?? true
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch("/api/settings/branding", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appName,
          logoUrl,
          primaryColor,
          secondaryColor,
          sharedCrewPoolEnabled
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal memperbarui branding." });
        return;
      }
      setFeedback({ type: "success", text: "Branding white-label berhasil diperbarui!" });
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Branding White-Label Klien</h1>
        <p className="text-sm text-slate-600">
          Ubah nama aplikasi, logo, dan warna utama perusahaan secara langsung.
        </p>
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

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Nama Aplikasi / Header *
          </label>
          <input
            type="text"
            required
            value={appName}
            onChange={(e) => setAppName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            URL Logo Perusahaan (Opsional)
          </label>
          <input
            type="url"
            value={logoUrl}
            onChange={(e) => setLogoUrl(e.target.value)}
            placeholder="https://example.com/logo.png"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Warna Primer
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                className="h-10 w-12 cursor-pointer rounded border border-slate-300 p-0.5"
              />
              <input
                type="text"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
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
                value={secondaryColor}
                onChange={(e) => setSecondaryColor(e.target.value)}
                className="h-10 w-12 cursor-pointer rounded border border-slate-300 p-0.5"
              />
              <input
                type="text"
                value={secondaryColor}
                onChange={(e) => setSecondaryColor(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={sharedCrewPoolEnabled}
              onChange={(e) => setSharedCrewPoolEnabled(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300"
            />
            <div>
              <div className="text-sm font-semibold text-slate-900">
                Aktifkan Shared Crew Pool Agensi (Standby Lintas Partner)
              </div>
              <p className="mt-0.5 text-xs text-slate-600">
                Jika aktif, crew berstatus STANDBY dengan visibilitas &ldquo;Agency Pool&rdquo; dapat
                dilihat dan direkrut ke kapal Business Partner mana saja oleh PIC yang berwenang.
                Nonaktifkan untuk mengisolasi crew 100% hanya per Business Partner terkait.
              </p>
            </div>
          </label>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white hover:opacity-95"
            style={{ backgroundColor: "var(--brand-primary)" }}
          >
            <Save className="h-4 w-4" />
            <span>{saving ? "Menyimpan..." : "Simpan Branding"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}

