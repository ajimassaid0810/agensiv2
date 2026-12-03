"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightLeft, Building2, Plus } from "lucide-react";

export default function TenantsAdminClient({ initialTenants, activeTenantId }) {
  const router = useRouter();
  const [tenants, setTenants] = useState(initialTenants);
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const [onboardingSummary, setOnboardingSummary] = useState(null);

  const [form, setForm] = useState({
    name: "",
    code: "",
    appName: "",
    logoUrl: "",
    primaryColor: "#0F4C81",
    secondaryColor: "#0EA5E9",
    adminName: "",
    adminEmail: "",
    adminPassword: "",
    seedMasterDefaults: true,
    seedDemoSample: false
  });

  async function handleCreateTenant(e) {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch("/api/admin/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal membuat tenant." });
        return;
      }
      setTenants((prev) => [{ ...data.tenant, _count: { users: 1, roles: 4 } }, ...prev]);
      setShowCreate(false);
      setOnboardingSummary(data.onboardingSummary || null);
      setFeedback({
        type: "success",
        text: `Tenant '${data.tenant.name}' berhasil di-onboarding dengan 4 role RBAC & admin.`
      });
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function switchContext(tenantId) {
    await fetch("/api/admin/tenants/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tenantId })
    });
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Kelola Klien / Tenant (White-Label)</h1>
          <p className="text-sm text-slate-600">
            Buat perusahaan klien baru yang langsung memiliki pengaturan tema dan 4 role RBAC bawaan.
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white"
          style={{ backgroundColor: "var(--brand-primary)" }}
        >
          <Plus className="h-4 w-4" />
          <span>Tambah Klien Baru</span>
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

      {onboardingSummary && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-xs text-sky-900 space-y-1">
          <div className="font-bold text-sm">Wizard Onboarding Selesai — Siap Digunakan</div>
          <div>
            Email Admin Klien: <code className="rounded bg-white px-1.5 py-0.5 font-mono">{onboardingSummary.adminEmail}</code>
          </div>
          <div>
            Link Portal Upload Awal Crew:{" "}
            <code className="rounded bg-white px-1.5 py-0.5 font-mono">
              {onboardingSummary.portalUploadPath}
            </code>
          </div>
          <div>
            Master Data STCW: <strong>{onboardingSummary.seedMasterDefaults ? "Dimuat" : "Kosong"}</strong>{" "}
            • Data Demo Partner &amp; Crew:{" "}
            <strong>{onboardingSummary.seedDemoSample ? "Dimuat" : "Tidak"}</strong>
          </div>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {tenants.map((t) => {
          const isCurrent = t.id === activeTenantId;
          return (
            <div
              key={t.id}
              className={`rounded-xl border bg-white p-5 shadow-sm ${
                isCurrent ? "border-brand-primary ring-2 ring-brand-primary/20" : "border-slate-200"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-white"
                    style={{ backgroundColor: t.settings?.primaryColor || "#0F4C81" }}
                  >
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-semibold text-slate-900">{t.name}</h2>
                    <p className="text-xs text-slate-500">
                      Kode: <span className="font-mono">{t.code}</span> • {t._count?.users ?? 0} user •{" "}
                      {t._count?.roles ?? 0} role
                    </p>
                  </div>
                </div>
                {isCurrent ? (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                    Sedang Aktif
                  </span>
                ) : (
                  <button
                    onClick={() => switchContext(t.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" />
                    <span>Kelola</span>
                  </button>
                )}
              </div>
              <div className="mt-3 text-xs text-slate-500">
                Link Login White-Label:{" "}
                <span className="font-mono text-slate-700">/login?tenant={t.code}</span>
              </div>
            </div>
          );
        })}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">Wizard Onboarding Klien Baru</h2>
            <form onSubmit={handleCreateTenant} className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Nama Perusahaan *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="PT Pelayaran Bahari"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Kode Singkat *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    placeholder="bahari"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Nama Aplikasi White-Label
                  </label>
                  <input
                    type="text"
                    value={form.appName}
                    onChange={(e) => setForm({ ...form, appName: e.target.value })}
                    placeholder="Bahari Crewing CMS"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Warna Primer
                  </label>
                  <input
                    type="color"
                    value={form.primaryColor}
                    onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
                    className="h-9 w-full cursor-pointer rounded-lg border border-slate-300 p-1"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Warna Sekunder
                  </label>
                  <input
                    type="color"
                    value={form.secondaryColor}
                    onChange={(e) => setForm({ ...form, secondaryColor: e.target.value })}
                    className="h-9 w-full cursor-pointer rounded-lg border border-slate-300 p-1"
                  />
                </div>
              </div>

              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                <label className="flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.seedMasterDefaults}
                    onChange={(e) =>
                      setForm({ ...form, seedMasterDefaults: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <span>Muat Data Master STCW (Rank, Jenis Dokumen &amp; Template SEA Default)</span>
                </label>
                <label className="flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.seedDemoSample}
                    onChange={(e) => setForm({ ...form, seedDemoSample: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <span>Buat Demo Sandbox Data Contoh (2 Business Partner, Kapal &amp; 1 Crew)</span>
                </label>
              </div>

              <div className="border-t border-slate-100 pt-2">
                <div className="mb-2 text-xs font-semibold text-slate-700">
                  Akun Client Admin Pertama
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    placeholder="Nama Admin *"
                    value={form.adminName}
                    onChange={(e) => setForm({ ...form, adminName: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="email"
                    required
                    placeholder="Email Admin *"
                    value={form.adminEmail}
                    onChange={(e) => setForm({ ...form, adminEmail: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Password Awal (min 6 karakter) *"
                  value={form.adminPassword}
                  onChange={(e) => setForm({ ...form, adminPassword: e.target.value })}
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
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
                  {saving ? "Menyimpan..." : "Buat Tenant"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

