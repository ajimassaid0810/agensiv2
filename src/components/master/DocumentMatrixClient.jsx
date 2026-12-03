"use client";

import { useEffect, useState } from "react";
import { Copy, Save } from "lucide-react";
import { VESSEL_TYPES } from "@/lib/master-constants";
import MasterSubNav from "./MasterSubNav";

export default function DocumentMatrixClient({
  ranks,
  principals,
  documentTypes,
  canManageMatrix
}) {
  const [principalId, setPrincipalId] = useState("");
  const [vesselType, setVesselType] = useState("");
  const [rankId, setRankId] = useState(ranks[0]?.id || "");

  // Map<docTypeId, { selected: boolean, isMandatory: boolean, minValidityDays: number }>
  const [rulesMap, setRulesMap] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const [showCopyModal, setShowCopyModal] = useState(false);
  const [copySourceRankId, setCopySourceRankId] = useState(ranks[0]?.id || "");
  const [copySourcePrincipalId, setCopySourcePrincipalId] = useState("");
  const [copySourceVesselType, setCopySourceVesselType] = useState("");

  async function loadMatrix(pId, vType, rId) {
    if (!rId) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (pId) qs.set("principalId", pId);
      if (vType) qs.set("vesselType", vType);
      qs.set("rankId", rId);

      const res = await fetch(`/api/master/document-matrices?${qs.toString()}`);
      const data = await res.json();
      const nextMap = {};
      for (const item of data.items || []) {
        nextMap[item.documentTypeId] = {
          selected: true,
          isMandatory: item.isMandatory,
          minValidityDays: item.minValidityDays
        };
      }
      setRulesMap(nextMap);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMatrix(principalId, vesselType, rankId);
  }, [principalId, vesselType, rankId]);

  function toggleDoc(docId) {
    if (!canManageMatrix) return;
    setRulesMap((prev) => {
      if (prev[docId]?.selected) {
        const clone = { ...prev };
        delete clone[docId];
        return clone;
      }
      return {
        ...prev,
        [docId]: {
          selected: true,
          isMandatory: true,
          minValidityDays: 180
        }
      };
    });
  }

  function updateDocRule(docId, patch) {
    if (!canManageMatrix) return;
    setRulesMap((prev) => ({
      ...prev,
      [docId]: {
        ...(prev[docId] || { selected: true, isMandatory: true, minValidityDays: 180 }),
        ...patch
      }
    }));
  }

  async function handleSave() {
    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const rules = Object.entries(rulesMap)
        .filter(([, val]) => val?.selected)
        .map(([documentTypeId, val]) => ({
          documentTypeId,
          isMandatory: val.isMandatory,
          minValidityDays: Number(val.minValidityDays ?? 180)
        }));

      const res = await fetch("/api/master/document-matrices", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          principalId: principalId || null,
          vesselType: vesselType || null,
          rankId,
          rules
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal menyimpan matrix." });
        return;
      }
      setFeedback({
        type: "success",
        text: `Matrix disimpan (${data.items.length} dokumen untuk kombinasi ini).`
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyMatrix(e) {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch("/api/master/document-matrices/copy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceRankId: copySourceRankId,
          sourcePrincipalId: copySourcePrincipalId || null,
          sourceVesselType: copySourceVesselType || null,
          targetRankId: rankId,
          targetPrincipalId: principalId || null,
          targetVesselType: vesselType || null
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal menyalin matrix." });
        return;
      }
      const nextMap = {};
      for (const item of data.items || []) {
        nextMap[item.documentTypeId] = {
          selected: true,
          isMandatory: item.isMandatory,
          minValidityDays: item.minValidityDays
        };
      }
      setRulesMap(nextMap);
      setShowCopyModal(false);
      setFeedback({
        type: "success",
        text: `Berhasil menyalin ${data.items.length} aturan dokumen.`
      });
    } finally {
      setSaving(false);
    }
  }

  const selectedCount = Object.values(rulesMap).filter((v) => v?.selected).length;

  return (
    <div className="space-y-4">
      <MasterSubNav />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Document Matrix Builder (Syarat Sign-On)
          </h1>
          <p className="text-sm text-slate-600">
            Tentukan dokumen wajib beserta minimal sisa masa berlaku per Principal, Tipe Kapal, dan Rank.
          </p>
        </div>

        {canManageMatrix && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowCopyModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Copy className="h-4 w-4" />
              <span>Copy dari Rank Lain</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !rankId}
              className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-60"
              style={{ backgroundColor: "var(--brand-primary)" }}
            >
              <Save className="h-4 w-4" />
              <span>{saving ? "Menyimpan..." : `Simpan Matrix (${selectedCount})`}</span>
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

      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">Principal</label>
          <select
            value={principalId}
            onChange={(e) => setPrincipalId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Semua Principal (Standar Umum)</option>
            {principals.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">Tipe Kapal</label>
          <select
            value={vesselType}
            onChange={(e) => setVesselType(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Semua Tipe Kapal</option>
            {VESSEL_TYPES.map((vt) => (
              <option key={vt.value} value={vt.value}>
                {vt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">Rank / Jabatan</label>
          <select
            value={rankId}
            onChange={(e) => setRankId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold"
          >
            {ranks.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} ({r.code})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat aturan matrix...</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {documentTypes.map((doc) => {
              const rule = rulesMap[doc.id];
              const isChecked = Boolean(rule?.selected);

              return (
                <div
                  key={doc.id}
                  className={`flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${
                    isChecked ? "bg-sky-50/40" : ""
                  }`}
                >
                  <label className="flex cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      disabled={!canManageMatrix}
                      onChange={() => toggleDoc(doc.id)}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{doc.name}</div>
                      <div className="text-xs text-slate-400 font-mono">
                        {doc.code} • {doc.hasExpiry ? "Ada Expired" : "Seumur Hidup"}
                      </div>
                    </div>
                  </label>

                  {isChecked && (
                    <div className="flex flex-wrap items-center gap-3 pl-7 sm:pl-0">
                      <select
                        value={rule.isMandatory ? "MANDATORY" : "OPTIONAL"}
                        disabled={!canManageMatrix}
                        onChange={(e) =>
                          updateDocRule(doc.id, { isMandatory: e.target.value === "MANDATORY" })
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                      >
                        <option value="MANDATORY">Wajib Sign-On</option>
                        <option value="OPTIONAL">Opsional / Tambahan</option>
                      </select>

                      {doc.hasExpiry && (
                        <div className="flex items-center gap-1.5 text-xs text-slate-600">
                          <span>Min. berlaku</span>
                          <input
                            type="number"
                            min={0}
                            disabled={!canManageMatrix}
                            value={rule.minValidityDays}
                            onChange={(e) =>
                              updateDocRule(doc.id, {
                                minValidityDays: Number(e.target.value)
                              })
                            }
                            className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                          />
                          <span>hari</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showCopyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">Copy Matrix dari Sumber</h2>
            <p className="mt-1 text-xs text-slate-500">
              Menyalin aturan dokumen ke target yang sedang dibuka saat ini.
            </p>
            <form onSubmit={handleCopyMatrix} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Sumber Principal
                </label>
                <select
                  value={copySourcePrincipalId}
                  onChange={(e) => setCopySourcePrincipalId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Semua Principal</option>
                  {principals.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Sumber Tipe Kapal
                </label>
                <select
                  value={copySourceVesselType}
                  onChange={(e) => setCopySourceVesselType(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Semua Tipe Kapal</option>
                  {VESSEL_TYPES.map((vt) => (
                    <option key={vt.value} value={vt.value}>
                      {vt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Sumber Rank *
                </label>
                <select
                  required
                  value={copySourceRankId}
                  onChange={(e) => setCopySourceRankId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {ranks.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.code})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowCopyModal(false)}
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
                  {saving ? "Menyalin..." : "Salin Matrix"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

