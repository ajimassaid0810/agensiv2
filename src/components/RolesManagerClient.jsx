"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Plus, Save, ShieldCheck, Trash2, Users } from "lucide-react";

export default function RolesManagerClient({ initialRoles, permissionModules }) {
  const router = useRouter();
  const [roles, setRoles] = useState(initialRoles);
  const [selectedId, setSelectedId] = useState(initialRoles[0]?.id || null);

  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedId) || null,
    [roles, selectedId]
  );

  const [draftName, setDraftName] = useState(selectedRole?.name || "");
  const [draftDesc, setDraftDesc] = useState(selectedRole?.description || "");
  const [draftActive, setDraftActive] = useState(selectedRole?.isActive ?? true);
  const [draftPerms, setDraftPerms] = useState(selectedRole?.permissionKeys || []);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCode, setNewCode] = useState("");
  const [newDesc, setNewDesc] = useState("");

  function selectRole(role) {
    setSelectedId(role.id);
    setDraftName(role.name);
    setDraftDesc(role.description || "");
    setDraftActive(role.isActive);
    setDraftPerms([...role.permissionKeys]);
    setFeedback({ type: "", text: "" });
  }

  function togglePermission(key) {
    setDraftPerms((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  }

  function toggleModuleAll(modulePerms) {
    const keys = modulePerms.map((p) => p.key);
    const allSelected = keys.every((k) => draftPerms.includes(k));
    if (allSelected) {
      setDraftPerms((prev) => prev.filter((k) => !keys.includes(k)));
    } else {
      setDraftPerms((prev) => Array.from(new Set([...prev, ...keys])));
    }
  }

  async function handleSaveRole() {
    if (!selectedRole) return;
    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch(`/api/settings/roles/${selectedRole.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draftName,
          description: draftDesc,
          isActive: draftActive,
          permissionKeys: draftPerms
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal menyimpan hak akses." });
        return;
      }
      setRoles((prev) => prev.map((r) => (r.id === data.role.id ? data.role : r)));
      setFeedback({
        type: "success",
        text: `Hak akses role '${data.role.name}' berhasil disimpan dan langsung aktif.`
      });
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Kesalahan jaringan saat menyimpan." });
    } finally {
      setSaving(false);
    }
  }

  async function handleCloneRole() {
    if (!selectedRole) return;
    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch(`/api/settings/roles/${selectedRole.id}/clone`, {
        method: "POST"
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal menduplikat role." });
        return;
      }
      setRoles((prev) => [...prev, data.role]);
      selectRole(data.role);
      setFeedback({ type: "success", text: `Role '${data.role.name}' berhasil dibuat.` });
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteRole() {
    if (!selectedRole || selectedRole.isSystem) return;
    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch(`/api/settings/roles/${selectedRole.id}`, {
        method: "DELETE"
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal menghapus role." });
        return;
      }
      const nextRoles = roles.filter((r) => r.id !== selectedRole.id);
      setRoles(nextRoles);
      if (nextRoles[0]) selectRole(nextRoles[0]);
      setFeedback({ type: "success", text: "Role berhasil dihapus." });
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateRole(e) {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch("/api/settings/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          code: newCode,
          description: newDesc,
          permissionKeys: ["dashboard:view"]
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal membuat role." });
        return;
      }
      setRoles((prev) => [...prev, data.role]);
      selectRole(data.role);
      setShowCreateModal(false);
      setNewName("");
      setNewCode("");
      setNewDesc("");
      setFeedback({
        type: "success",
        text: `Role '${data.role.name}' dibuat. Silakan centang izin akses di sebelah kanan.`
      });
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Pengaturan Role & Hak Akses (Dynamic RBAC)
          </h1>
          <p className="text-sm text-slate-600">
            Atur role custom dan centang izin per modul sesuai struktur tim perusahaan Anda.
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-95"
          style={{ backgroundColor: "var(--brand-primary)" }}
        >
          <Plus className="h-4 w-4" />
          <span>Buat Role Baru</span>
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

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-4">
          {roles.map((role) => {
            const isSelected = role.id === selectedId;
            return (
              <button
                key={role.id}
                onClick={() => selectRole(role)}
                className={`w-full rounded-xl border p-4 text-left transition ${
                  isSelected
                    ? "border-brand-primary bg-white ring-2 ring-brand-primary/20"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900">{role.name}</div>
                    <div className="text-[11px] font-mono text-slate-400">{role.code}</div>
                  </div>
                  <div className="flex gap-1">
                    {role.isSystem && (
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                        Sistem
                      </span>
                    )}
                    {!role.isActive && (
                      <span className="rounded bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                        Nonaktif
                      </span>
                    )}
                  </div>
                </div>
                <div className="mt-2.5 flex items-center gap-4 text-xs text-slate-500">
                  <span className="flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {role.permissionKeys.length} izin
                  </span>
                  <span className="flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" />
                    {role.userCount} user
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-8">
          {selectedRole ? (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{selectedRole.name}</h2>
                  <p className="text-xs text-slate-500">
                    Kode: <span className="font-mono">{selectedRole.code}</span> •{" "}
                    {draftPerms.length} izin dipilih
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCloneRole}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Duplikat</span>
                  </button>
                  {!selectedRole.isSystem && (
                    <button
                      type="button"
                      onClick={handleDeleteRole}
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Hapus</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSaveRole}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
                    style={{ backgroundColor: "var(--brand-primary)" }}
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{saving ? "Menyimpan..." : "Simpan Hak Akses"}</span>
                  </button>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Nama Role
                  </label>
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex items-end">
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={draftActive}
                      disabled={selectedRole.isSystem}
                      onChange={(e) => setDraftActive(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    <span>Role Aktif {selectedRole.isSystem ? "(Sistem Terkunci)" : ""}</span>
                  </label>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Deskripsi Tugas Role
                  </label>
                  <input
                    type="text"
                    value={draftDesc}
                    onChange={(e) => setDraftDesc(e.target.value)}
                    placeholder="Contoh: Bertanggung jawab memverifikasi berkas awal pelaut"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  Matrix Hak Akses per Modul
                </h3>
                {permissionModules.map((mod) => {
                  const modKeys = mod.permissions.map((p) => p.key);
                  const checkedCount = modKeys.filter((k) => draftPerms.includes(k)).length;
                  const allChecked = checkedCount === modKeys.length;

                  return (
                    <div
                      key={mod.module}
                      className="rounded-lg border border-slate-200 bg-slate-50/60 p-4"
                    >
                      <div className="mb-3 flex items-center justify-between">
                        <div>
                          <div className="text-sm font-semibold text-slate-800">
                            {mod.module}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {checkedCount} dari {modKeys.length} izin aktif
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleModuleAll(mod.permissions)}
                          className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          {allChecked ? "Kosongkan Modul" : "Pilih Semua"}
                        </button>
                      </div>

                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {mod.permissions.map((perm) => {
                          const checked = draftPerms.includes(perm.key);
                          return (
                            <label
                              key={perm.key}
                              className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 transition ${
                                checked
                                  ? "border-brand-primary/40 bg-white"
                                  : "border-slate-200 bg-white/60"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => togglePermission(perm.key)}
                                className="mt-0.5 h-4 w-4 rounded border-slate-300"
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-slate-800">
                                  {perm.label}
                                </div>
                                {perm.description && (
                                  <div className="text-[11px] text-slate-500">
                                    {perm.description}
                                  </div>
                                )}
                                <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                                  {perm.key}
                                </div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Belum ada role tersedia. Klik &ldquo;Buat Role Baru&rdquo; untuk memulai.
            </div>
          )}
        </div>
      </div>

      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">Buat Role Custom Baru</h2>
            <form onSubmit={handleCreateRole} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Nama Role *
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Contoh: Document Officer"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Kode Role (Opsional)
                </label>
                <input
                  type="text"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  placeholder="DOC_OFFICER"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Deskripsi
                </label>
                <input
                  type="text"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Tugas singkat role ini"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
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
                  {saving ? "Membuat..." : "Buat Role"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

