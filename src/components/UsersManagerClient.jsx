"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Edit3, Plus, Search } from "lucide-react";

export default function UsersManagerClient({
  initialUsers,
  availableRoles,
  availablePrincipals = []
}) {
  const router = useRouter();
  const [users, setUsers] = useState(initialUsers);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");

  const [showCreate, setShowCreate] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    password: "",
    roleId: availableRoles[0]?.id || "",
    isActive: true,
    partnerAccessMode: "ALL_PARTNERS",
    partnerIds: []
  });

  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      u.fullName.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase());
    const matchesRole = roleFilter === "ALL" || u.roleId === roleFilter;
    return matchesSearch && matchesRole;
  });

  function openCreate() {
    setForm({
      fullName: "",
      email: "",
      password: "",
      roleId: availableRoles[0]?.id || "",
      isActive: true,
      partnerAccessMode: "ALL_PARTNERS",
      partnerIds: []
    });
    setShowCreate(true);
    setFeedback({ type: "", text: "" });
  }

  function openEdit(user) {
    setForm({
      fullName: user.fullName,
      email: user.email,
      password: "",
      roleId: user.roleId || availableRoles[0]?.id || "",
      isActive: user.isActive,
      partnerAccessMode: user.partnerAccessMode || "ALL_PARTNERS",
      partnerIds: (user.partnerAccesses || []).map((pa) => pa.principalId)
    });
    setEditingUser(user);
    setFeedback({ type: "", text: "" });
  }

  function togglePartnerSelection(principalId) {
    setForm((prev) => {
      const exists = prev.partnerIds.includes(principalId);
      return {
        ...prev,
        partnerIds: exists
          ? prev.partnerIds.filter((id) => id !== principalId)
          : [...prev.partnerIds, principalId]
      };
    });
  }

  async function handleCreateSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch("/api/settings/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal menambah user." });
        return;
      }
      setUsers((prev) => [data.user, ...prev]);
      setShowCreate(false);
      setFeedback({ type: "success", text: `User '${data.user.fullName}' berhasil ditambahkan.` });
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleEditSubmit(e) {
    e.preventDefault();
    if (!editingUser) return;
    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const payload = {
        fullName: form.fullName,
        roleId: form.roleId,
        isActive: form.isActive,
        partnerAccessMode: form.partnerAccessMode,
        partnerIds: form.partnerIds
      };
      if (form.password) payload.password = form.password;

      const res = await fetch(`/api/settings/users/${editingUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal memperbarui user." });
        return;
      }
      setUsers((prev) => prev.map((u) => (u.id === data.user.id ? data.user : u)));
      setEditingUser(null);
      setFeedback({ type: "success", text: `User '${data.user.fullName}' berhasil diperbarui.` });
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Manajemen User & Penugasan Role</h1>
          <p className="text-sm text-slate-600">
            Kelola akun staff dan assign role dinamis yang sudah diatur di Pengaturan Role.
          </p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-95"
          style={{ backgroundColor: "var(--brand-primary)" }}
        >
          <Plus className="h-4 w-4" />
          <span>Tambah User</span>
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

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama atau email..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="ALL">Semua Role</option>
          {availableRoles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Nama &amp; Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Akses Business Partner</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Login Terakhir</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{u.fullName}</div>
                    <div className="text-xs text-slate-500">{u.email}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-800">
                      {u.role?.name || "Tanpa Role"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {u.partnerAccessMode !== "SELECTED_PARTNERS" ? (
                      <span className="inline-flex rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                        Semua Partner
                      </span>
                    ) : (u.partnerAccesses || []).length === 0 ? (
                      <span className="inline-flex rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                        0 Partner (Terkunci)
                      </span>
                    ) : (
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {u.partnerAccesses.map((pa) => (
                          <span
                            key={pa.principalId}
                            className="inline-flex rounded-full bg-sky-50 border border-sky-200 px-2 py-0.5 text-[11px] font-medium text-sky-800"
                          >
                            {pa.principal?.name || pa.principalId}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {u.isActive ? (
                      <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                        Aktif
                      </span>
                    ) : (
                      <span className="inline-flex rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                        Nonaktif
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {u.lastLoginAt
                      ? new Date(u.lastLoginAt).toLocaleString("id-ID")
                      : "Belum pernah"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => openEdit(u)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                  </td>
                </tr>
              ))}
              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                    Tidak ada user sesuai filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {(showCreate || editingUser) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">
              {editingUser ? "Edit User, Role & Akses Partner" : "Tambah User Baru"}
            </h2>
            <form
              onSubmit={editingUser ? handleEditSubmit : handleCreateSubmit}
              className="mt-4 space-y-3"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Nama Lengkap *
                </label>
                <input
                  type="text"
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {!editingUser && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {editingUser ? "Password Baru (Kosongkan jika tetap)" : "Password *"}
                </label>
                <input
                  type="password"
                  required={!editingUser}
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Role (RBAC) *
                </label>
                <select
                  required
                  value={form.roleId}
                  onChange={(e) => setForm({ ...form, roleId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {availableRoles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                <div className="text-xs font-semibold text-slate-800">
                  Cakupan Business Partner (Principal)
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label
                    className={`flex items-start gap-2 rounded-lg border p-2.5 text-xs cursor-pointer transition ${
                      form.partnerAccessMode === "ALL_PARTNERS"
                        ? "border-sky-500 bg-sky-50 text-sky-900"
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    <input
                      type="radio"
                      name="partnerAccessMode"
                      value="ALL_PARTNERS"
                      checked={form.partnerAccessMode === "ALL_PARTNERS"}
                      onChange={() =>
                        setForm({ ...form, partnerAccessMode: "ALL_PARTNERS" })
                      }
                      className="mt-0.5"
                    />
                    <div>
                      <div className="font-semibold">Semua Partner</div>
                      <div className="text-[11px] opacity-80">
                        Dapat mengakses seluruh principal agensi.
                      </div>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-2 rounded-lg border p-2.5 text-xs cursor-pointer transition ${
                      form.partnerAccessMode === "SELECTED_PARTNERS"
                        ? "border-sky-500 bg-sky-50 text-sky-900"
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    <input
                      type="radio"
                      name="partnerAccessMode"
                      value="SELECTED_PARTNERS"
                      checked={form.partnerAccessMode === "SELECTED_PARTNERS"}
                      onChange={() =>
                        setForm({ ...form, partnerAccessMode: "SELECTED_PARTNERS" })
                      }
                      className="mt-0.5"
                    />
                    <div>
                      <div className="font-semibold">Partner Tertentu</div>
                      <div className="text-[11px] opacity-80">
                        Hanya bisa mengklik partner yang dicentang.
                      </div>
                    </div>
                  </label>
                </div>

                {form.partnerAccessMode === "SELECTED_PARTNERS" && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] font-medium text-slate-600">
                      Pilih Business Partner yang boleh dibuka user ini ({form.partnerIds.length} dipilih):
                    </div>
                    {availablePrincipals.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-300 bg-white p-2.5 text-xs text-slate-500">
                        Belum ada Principal aktif di perusahaan ini.
                      </div>
                    ) : (
                      <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2">
                        {availablePrincipals.map((p) => (
                          <label
                            key={p.id}
                            className="flex items-center justify-between gap-2 rounded px-2 py-1.5 text-xs hover:bg-slate-50 cursor-pointer"
                          >
                            <span className="flex items-center gap-2 font-medium text-slate-800">
                              <input
                                type="checkbox"
                                checked={form.partnerIds.includes(p.id)}
                                onChange={() => togglePartnerSelection(p.id)}
                                className="h-3.5 w-3.5 rounded border-slate-300"
                              />
                              <span>{p.name}</span>
                            </span>
                            <span className="text-[11px] text-slate-400">{p.country}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {editingUser && (
                <label className="flex items-center gap-2 pt-1 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <span>Akun Aktif</span>
                </label>
              )}

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreate(false);
                    setEditingUser(null);
                  }}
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

