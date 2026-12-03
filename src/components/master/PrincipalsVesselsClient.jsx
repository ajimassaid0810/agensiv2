"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, Edit3, Plus, Ship, Trash2 } from "lucide-react";
import { VESSEL_TYPES } from "@/lib/master-constants";
import MasterSubNav from "./MasterSubNav";

const VESSEL_TYPE_LABELS = Object.fromEntries(VESSEL_TYPES.map((v) => [v.value, v.label]));

export default function PrincipalsVesselsClient({ initialPrincipals, canManage }) {
  const router = useRouter();
  const [principals, setPrincipals] = useState(initialPrincipals);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const [principalModal, setPrincipalModal] = useState(null); // null | { mode, id }
  const [principalForm, setPrincipalForm] = useState({
    name: "",
    country: "Indonesia",
    picName: "",
    picEmail: "",
    picPhone: "",
    isActive: true
  });

  const [vesselModal, setVesselModal] = useState(null); // null | { mode, id, principalId }
  const [vesselForm, setVesselForm] = useState({
    principalId: "",
    name: "",
    imoNumber: "",
    vesselType: "BULK_CARRIER",
    flag: "Indonesia",
    isActive: true
  });

  function openCreatePrincipal() {
    setPrincipalForm({
      name: "",
      country: "Indonesia",
      picName: "",
      picEmail: "",
      picPhone: "",
      isActive: true
    });
    setPrincipalModal({ mode: "create" });
  }

  function openEditPrincipal(p) {
    setPrincipalForm({
      name: p.name,
      country: p.country,
      picName: p.picName || "",
      picEmail: p.picEmail || "",
      picPhone: p.picPhone || "",
      isActive: p.isActive
    });
    setPrincipalModal({ mode: "edit", id: p.id });
  }

  function openCreateVessel(principalId) {
    setVesselForm({
      principalId,
      name: "",
      imoNumber: "",
      vesselType: "BULK_CARRIER",
      flag: "Indonesia",
      isActive: true
    });
    setVesselModal({ mode: "create", principalId });
  }

  function openEditVessel(v) {
    setVesselForm({
      principalId: v.principalId,
      name: v.name,
      imoNumber: v.imoNumber || "",
      vesselType: v.vesselType,
      flag: v.flag,
      isActive: v.isActive
    });
    setVesselModal({ mode: "edit", id: v.id, principalId: v.principalId });
  }

  async function savePrincipal(e) {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const isEdit = principalModal.mode === "edit";
      const res = await fetch(
        isEdit ? `/api/master/principals/${principalModal.id}` : "/api/master/principals",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(principalForm)
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal menyimpan principal." });
        return;
      }
      if (isEdit) {
        setPrincipals((prev) =>
          prev.map((p) => (p.id === data.principal.id ? data.principal : p))
        );
      } else {
        setPrincipals((prev) => [...prev, data.principal]);
      }
      setPrincipalModal(null);
      setFeedback({ type: "success", text: `Principal '${data.principal.name}' disimpan.` });
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function saveVessel(e) {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const isEdit = vesselModal.mode === "edit";
      const res = await fetch(
        isEdit ? `/api/master/vessels/${vesselModal.id}` : "/api/master/vessels",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(vesselForm)
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal menyimpan kapal." });
        return;
      }
      setPrincipals((prev) =>
        prev.map((p) => {
          if (p.id !== data.vessel.principalId) return p;
          const nextVessels = isEdit
            ? p.vessels.map((v) => (v.id === data.vessel.id ? data.vessel : v))
            : [...p.vessels, data.vessel];
          return { ...p, vessels: nextVessels };
        })
      );
      setVesselModal(null);
      setFeedback({ type: "success", text: `Kapal '${data.vessel.name}' disimpan.` });
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function deleteVessel(vessel) {
    const res = await fetch(`/api/master/vessels/${vessel.id}`, { method: "DELETE" });
    if (res.ok) {
      setPrincipals((prev) =>
        prev.map((p) =>
          p.id === vessel.principalId
            ? { ...p, vessels: p.vessels.filter((v) => v.id !== vessel.id) }
            : p
        )
      );
      router.refresh();
    }
  }

  return (
    <div className="space-y-4">
      <MasterSubNav />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Master Principal & Kapal (Vessels)</h1>
          <p className="text-sm text-slate-600">
            Kelola pemilik kapal (Principal) beserta daftar kapal yang dioperasikan.
          </p>
        </div>
        {canManage && (
          <button
            onClick={openCreatePrincipal}
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-95"
            style={{ backgroundColor: "var(--brand-primary)" }}
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Principal</span>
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

      <div className="space-y-4">
        {principals.map((p) => (
          <div
            key={p.id}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-start gap-3">
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-lg text-white"
                  style={{ backgroundColor: "var(--brand-primary)" }}
                >
                  <Building2 className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-bold text-slate-900">{p.name}</h2>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                      {p.country}
                    </span>
                    {!p.isActive && (
                      <span className="rounded bg-red-100 px-2 py-0.5 text-[11px] text-red-700">
                        Nonaktif
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    PIC: {p.picName || "-"} {p.picPhone ? `• ${p.picPhone}` : ""}{" "}
                    {p.picEmail ? `• ${p.picEmail}` : ""}
                  </p>
                </div>
              </div>

              {canManage && (
                <div className="flex gap-2">
                  <button
                    onClick={() => openEditPrincipal(p)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Edit Principal</span>
                  </button>
                  <button
                    onClick={() => openCreateVessel(p.id)}
                    className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
                    style={{ backgroundColor: "var(--brand-primary)" }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Tambah Kapal</span>
                  </button>
                </div>
              )}
            </div>

            {p.vessels.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada kapal terdaftar untuk principal ini.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {p.vessels.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-start justify-between rounded-lg border border-slate-200 bg-slate-50/70 p-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-semibold text-sm text-slate-900">
                        <Ship className="h-4 w-4 text-brand-primary shrink-0" />
                        <span className="truncate">{v.name}</span>
                      </div>
                      <div className="mt-1 text-xs text-slate-600">
                        {VESSEL_TYPE_LABELS[v.vesselType] || v.vesselType} • Bendera {v.flag}
                      </div>
                      {v.imoNumber && (
                        <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                          IMO: {v.imoNumber}
                        </div>
                      )}
                    </div>

                    {canManage && (
                      <div className="flex gap-1">
                        <button
                          onClick={() => openEditVessel(v)}
                          className="rounded p-1 text-slate-500 hover:bg-white hover:text-slate-800"
                          title="Edit kapal"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => deleteVessel(v)}
                          className="rounded p-1 text-red-500 hover:bg-white"
                          title="Hapus kapal"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}

        {principals.length === 0 && (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Belum ada principal terdaftar.
          </div>
        )}
      </div>

      {principalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">
              {principalModal.mode === "edit" ? "Edit Principal" : "Tambah Principal Baru"}
            </h2>
            <form onSubmit={savePrincipal} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Nama Perusahaan Principal *
                </label>
                <input
                  type="text"
                  required
                  value={principalForm.name}
                  onChange={(e) => setPrincipalForm({ ...principalForm, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Negara</label>
                  <input
                    type="text"
                    value={principalForm.country}
                    onChange={(e) => setPrincipalForm({ ...principalForm, country: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Nama PIC</label>
                  <input
                    type="text"
                    value={principalForm.picName}
                    onChange={(e) => setPrincipalForm({ ...principalForm, picName: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Email PIC</label>
                  <input
                    type="email"
                    value={principalForm.picEmail}
                    onChange={(e) =>
                      setPrincipalForm({ ...principalForm, picEmail: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Telepon PIC</label>
                  <input
                    type="text"
                    value={principalForm.picPhone}
                    onChange={(e) =>
                      setPrincipalForm({ ...principalForm, picPhone: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setPrincipalModal(null)}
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

      {vesselModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">
              {vesselModal.mode === "edit" ? "Edit Kapal" : "Tambah Kapal Baru"}
            </h2>
            <form onSubmit={saveVessel} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Nama Kapal *</label>
                <input
                  type="text"
                  required
                  value={vesselForm.name}
                  onChange={(e) => setVesselForm({ ...vesselForm, name: e.target.value })}
                  placeholder="MV. Nusantara Jaya"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Tipe Kapal</label>
                <select
                  value={vesselForm.vesselType}
                  onChange={(e) => setVesselForm({ ...vesselForm, vesselType: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {VESSEL_TYPES.map((vt) => (
                    <option key={vt.value} value={vt.value}>
                      {vt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Nomor IMO</label>
                  <input
                    type="text"
                    value={vesselForm.imoNumber}
                    onChange={(e) => setVesselForm({ ...vesselForm, imoNumber: e.target.value })}
                    placeholder="9451234"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Bendera</label>
                  <input
                    type="text"
                    value={vesselForm.flag}
                    onChange={(e) => setVesselForm({ ...vesselForm, flag: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setVesselModal(null)}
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

