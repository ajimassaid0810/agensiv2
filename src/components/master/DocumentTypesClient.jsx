"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { DownloadCloud, Edit3, Plus, Search, ShieldCheck } from "lucide-react";
import { DOCUMENT_CATEGORIES } from "@/lib/master-constants";
import MasterSubNav from "./MasterSubNav";

const CATEGORY_LABELS = Object.fromEntries(
  DOCUMENT_CATEGORIES.map((c) => [c.value, c.label])
);

export default function DocumentTypesClient({ initialDocs, canManage }) {
  const router = useRouter();
  const [docs, setDocs] = useState(initialDocs);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const [modalMode, setModalMode] = useState(null); // "create" | "edit"
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    code: "",
    name: "",
    category: "CERTIFICATE_COP",
    hasExpiry: true,
    supportsAuthenticityCheck: true,
    verificationPortalUrl: "",
    isActive: true
  });

  const filtered = docs.filter((d) => {
    const matchText =
      d.name.toLowerCase().includes(search.toLowerCase()) ||
      d.code.toLowerCase().includes(search.toLowerCase());
    const matchCat = categoryFilter === "ALL" || d.category === categoryFilter;
    return matchText && matchCat;
  });

  function openCreate() {
    setModalMode("create");
    setEditingId(null);
    setForm({
      code: "",
      name: "",
      category: "CERTIFICATE_COP",
      hasExpiry: true,
      supportsAuthenticityCheck: true,
      verificationPortalUrl: "",
      isActive: true
    });
  }

  function openEdit(doc) {
    setModalMode("edit");
    setEditingId(doc.id);
    setForm({
      code: doc.code,
      name: doc.name,
      category: doc.category,
      hasExpiry: doc.hasExpiry,
      supportsAuthenticityCheck: doc.supportsAuthenticityCheck,
      verificationPortalUrl: doc.verificationPortalUrl || "",
      isActive: doc.isActive
    });
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const url =
        modalMode === "edit"
          ? `/api/master/document-types/${editingId}`
          : "/api/master/document-types";
      const res = await fetch(url, {
        method: modalMode === "edit" ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal menyimpan dokumen." });
        return;
      }

      if (modalMode === "edit") {
        setDocs((prev) => prev.map((d) => (d.id === data.documentType.id ? data.documentType : d)));
        setFeedback({ type: "success", text: `Jenis dokumen '${data.documentType.name}' diperbarui.` });
      } else {
        setDocs((prev) => [...prev, data.documentType]);
        setFeedback({ type: "success", text: `Jenis dokumen '${data.documentType.name}' ditambahkan.` });
      }
      setModalMode(null);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(doc, field) {
    if (!canManage) return;
    const res = await fetch(`/api/master/document-types/${doc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: !doc[field] })
    });
    const data = await res.json();
    if (res.ok) {
      setDocs((prev) => prev.map((d) => (d.id === data.documentType.id ? data.documentType : d)));
    }
  }

  async function handleLoadDefaults() {
    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch("/api/master/document-types/seed-defaults", {
        method: "POST"
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal memuat standar STCW." });
        return;
      }
      setDocs(data.documentTypes);
      setFeedback({
        type: "success",
        text: `Standar STCW dimuat: +${data.addedDocuments} dokumen & +${data.addedRanks} rank baru.`
      });
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <MasterSubNav />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Master Jenis Dokumen Pelaut</h1>
          <p className="text-sm text-slate-600">
            Atur daftar sertifikat/dokumen, status masa berlaku, dan cek keaslian sesuai kebutuhan klien.
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleLoadDefaults}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <DownloadCloud className="h-4 w-4" />
              <span>Muat Standar STCW</span>
            </button>
            <button
              onClick={openCreate}
              className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-95"
              style={{ backgroundColor: "var(--brand-primary)" }}
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Dokumen</span>
            </button>
          </div>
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

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama atau kode dokumen (BST, COC, Passport...)"
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="ALL">Semua Kategori</option>
          {DOCUMENT_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Dokumen</th>
                <th className="px-4 py-3">Kategori</th>
                <th className="px-4 py-3">Wajib Expired</th>
                <th className="px-4 py-3">Cek Keaslian</th>
                <th className="px-4 py-3">Status</th>
                {canManage && <th className="px-4 py-3 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((doc) => (
                <tr key={doc.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{doc.name}</div>
                    <div className="font-mono text-xs text-slate-400">{doc.code}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">
                    {CATEGORY_LABELS[doc.category] || doc.category}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled={!canManage}
                      onClick={() => handleToggle(doc, "hasExpiry")}
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        doc.hasExpiry
                          ? "bg-amber-100 text-amber-800"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {doc.hasExpiry ? "Ada Expired" : "Seumur Hidup"}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled={!canManage}
                      onClick={() => handleToggle(doc, "supportsAuthenticityCheck")}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        doc.supportsAuthenticityCheck
                          ? "bg-sky-100 text-sky-800"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      <ShieldCheck className="h-3 w-3" />
                      <span>{doc.supportsAuthenticityCheck ? "Auto/Portal" : "Manual"}</span>
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        doc.isActive
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-red-100 text-red-700"
                      }`}
                    >
                      {doc.isActive ? "Aktif" : "Nonaktif"}
                    </span>
                  </td>
                  {canManage && (
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => openEdit(doc)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                    Tidak ada jenis dokumen yang cocok.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">
              {modalMode === "edit" ? "Edit Jenis Dokumen" : "Tambah Jenis Dokumen"}
            </h2>
            <form onSubmit={handleSave} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Nama Dokumen *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Contoh: Bridge Resource Management (BRM)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {modalMode === "create" && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Kode Singkat (Opsional)
                  </label>
                  <input
                    type="text"
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    placeholder="BRM"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Kategori</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {DOCUMENT_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Link Portal Verifikasi Resmi (Opsional)
                </label>
                <input
                  type="url"
                  value={form.verificationPortalUrl}
                  onChange={(e) => setForm({ ...form, verificationPortalUrl: e.target.value })}
                  placeholder="https://pelaut.dephub.go.id/"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-2 pt-1 text-sm text-slate-700">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.hasExpiry}
                    onChange={(e) => setForm({ ...form, hasExpiry: e.target.checked })}
                  />
                  <span>Memiliki Tanggal Expired</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.supportsAuthenticityCheck}
                    onChange={(e) =>
                      setForm({ ...form, supportsAuthenticityCheck: e.target.checked })
                    }
                  />
                  <span>Aktifkan Cek Keaslian</span>
                </label>
                {modalMode === "edit" && (
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    />
                    <span>Dokumen Aktif</span>
                  </label>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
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
                  {saving ? "Menyimpan..." : "Simpan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

