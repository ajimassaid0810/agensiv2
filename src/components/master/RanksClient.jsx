"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Edit3, Plus, Search } from "lucide-react";
import { RANK_DEPARTMENTS } from "@/lib/master-constants";
import MasterSubNav from "./MasterSubNav";

const DEPT_LABELS = Object.fromEntries(RANK_DEPARTMENTS.map((d) => [d.value, d.label]));

export default function RanksClient({ initialRanks, canManage }) {
  const router = useRouter();
  const [ranks, setRanks] = useState(initialRanks);
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const [modalMode, setModalMode] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    code: "",
    name: "",
    department: "DECK",
    sortOrder: 100,
    isActive: true
  });

  const filtered = ranks.filter((r) => {
    const matchText =
      r.name.toLowerCase().includes(search.toLowerCase()) ||
      r.code.toLowerCase().includes(search.toLowerCase());
    const matchDept = deptFilter === "ALL" || r.department === deptFilter;
    return matchText && matchDept;
  });

  function openCreate() {
    setModalMode("create");
    setEditingId(null);
    setForm({ code: "", name: "", department: "DECK", sortOrder: 100, isActive: true });
  }

  function openEdit(rank) {
    setModalMode("edit");
    setEditingId(rank.id);
    setForm({
      code: rank.code,
      name: rank.name,
      department: rank.department,
      sortOrder: rank.sortOrder,
      isActive: rank.isActive
    });
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const url = modalMode === "edit" ? `/api/master/ranks/${editingId}` : "/api/master/ranks";
      const res = await fetch(url, {
        method: modalMode === "edit" ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal menyimpan rank." });
        return;
      }

      if (modalMode === "edit") {
        setRanks((prev) => prev.map((r) => (r.id === data.rank.id ? data.rank : r)));
        setFeedback({ type: "success", text: `Rank '${data.rank.name}' diperbarui.` });
      } else {
        setRanks((prev) => [...prev, data.rank].sort((a, b) => a.sortOrder - b.sortOrder));
        setFeedback({ type: "success", text: `Rank '${data.rank.name}' ditambahkan.` });
      }
      setModalMode(null);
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
          <h1 className="text-xl font-bold text-slate-900">Master Rank / Jabatan Pelaut</h1>
          <p className="text-sm text-slate-600">
            Kelola daftar jabatan per departemen (Deck, Engine, Catering) beserta urutan hierarki.
          </p>
        </div>
        {canManage && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-95"
            style={{ backgroundColor: "var(--brand-primary)" }}
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Rank</span>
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

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama atau kode rank (Master, CO, AB...)"
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="ALL">Semua Departemen</option>
          {RANK_DEPARTMENTS.map((d) => (
            <option key={d.value} value={d.value}>
              {d.label}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Urutan</th>
                <th className="px-4 py-3">Jabatan / Rank</th>
                <th className="px-4 py-3">Departemen</th>
                <th className="px-4 py-3">Status</th>
                {canManage && <th className="px-4 py-3 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((rank) => (
                <tr key={rank.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">
                    #{rank.sortOrder}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{rank.name}</div>
                    <div className="font-mono text-xs text-slate-400">{rank.code}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">
                    {DEPT_LABELS[rank.department] || rank.department}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        rank.isActive
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-red-100 text-red-700"
                      }`}
                    >
                      {rank.isActive ? "Aktif" : "Nonaktif"}
                    </span>
                  </td>
                  {canManage && (
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => openEdit(rank)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">
              {modalMode === "edit" ? "Edit Rank" : "Tambah Rank Baru"}
            </h2>
            <form onSubmit={handleSave} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Nama Rank *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Contoh: Cadet Deck"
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
                    placeholder="CADET_DECK"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Departemen</label>
                  <select
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {RANK_DEPARTMENTS.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Urutan</label>
                  <input
                    type="number"
                    value={form.sortOrder}
                    onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {modalMode === "edit" && (
                <label className="flex items-center gap-2 pt-1 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  />
                  <span>Rank Aktif</span>
                </label>
              )}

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

