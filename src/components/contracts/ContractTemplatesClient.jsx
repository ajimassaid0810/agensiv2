"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { DownloadCloud, Eye, FileText, Plus, Save, Star, Trash2 } from "lucide-react";
import { DEFAULT_SEA_HTML_TEMPLATE, PLACEHOLDER_GROUPS } from "@/lib/contract-defaults";

export default function ContractTemplatesClient({
  initialTemplates,
  principals,
  customFields = []
}) {
  const router = useRouter();
  const textareaRef = useRef(null);
  const [templates, setTemplates] = useState(initialTemplates);
  const [selectedId, setSelectedId] = useState(initialTemplates[0]?.id || null);

  const selected = templates.find((t) => t.id === selectedId) || null;
  const [draft, setDraft] = useState(() =>
    selected
      ? {
          name: selected.name,
          principalId: selected.principalId || "",
          paperSize: selected.paperSize || "A4",
          isDefault: selected.isDefault,
          htmlContent: selected.htmlContent || DEFAULT_SEA_HTML_TEMPLATE
        }
      : {
          name: "",
          principalId: "",
          paperSize: "A4",
          isDefault: false,
          htmlContent: DEFAULT_SEA_HTML_TEMPLATE
        }
  );

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });
  const [previewHtml, setPreviewHtml] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPrincipalId, setNewPrincipalId] = useState("");

  function selectTemplate(t) {
    setSelectedId(t.id);
    setDraft({
      name: t.name,
      principalId: t.principalId || "",
      paperSize: t.paperSize || "A4",
      isDefault: t.isDefault,
      htmlContent: t.htmlContent || DEFAULT_SEA_HTML_TEMPLATE
    });
    setFeedback({ type: "", text: "" });
  }

  function insertPlaceholder(placeholder) {
    const el = textareaRef.current;
    if (!el) {
      setDraft((prev) => ({ ...prev, htmlContent: `${prev.htmlContent} ${placeholder}` }));
      return;
    }
    const start = el.selectionStart ?? draft.htmlContent.length;
    const end = el.selectionEnd ?? draft.htmlContent.length;
    const next =
      draft.htmlContent.slice(0, start) + placeholder + draft.htmlContent.slice(end);
    setDraft((prev) => ({ ...prev, htmlContent: next }));
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + placeholder.length, start + placeholder.length);
    }, 0);
  }

  async function handleLoadDefault() {
    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch("/api/contracts/templates/seed-default", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        setTemplates((prev) => [...prev, data.template]);
        selectTemplate(data.template);
        setFeedback({ type: "success", text: "Template Standar PKL/SEA berhasil dimuat." });
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateTemplate(e) {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch("/api/contracts/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          principalId: newPrincipalId || null,
          isDefault: templates.length === 0,
          htmlContent: DEFAULT_SEA_HTML_TEMPLATE
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal membuat template." });
        return;
      }
      setTemplates((prev) => [...prev, data.template]);
      selectTemplate(data.template);
      setShowCreateModal(false);
      setNewName("");
      setNewPrincipalId("");
      setFeedback({ type: "success", text: `Template '${data.template.name}' dibuat.` });
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveTemplate() {
    if (!selected) return;
    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch(`/api/contracts/templates/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draft.name,
          principalId: draft.principalId || null,
          paperSize: draft.paperSize,
          isDefault: draft.isDefault,
          htmlContent: draft.htmlContent
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal menyimpan template." });
        return;
      }
      setTemplates((prev) =>
        prev.map((t) => {
          if (t.id === data.template.id) return data.template;
          return data.template.isDefault ? { ...t, isDefault: false } : t;
        })
      );
      setFeedback({ type: "success", text: "Template kontrak berhasil disimpan." });
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handlePreview() {
    if (!selected) return;
    const res = await fetch(`/api/contracts/templates/${selected.id}/preview`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ htmlContent: draft.htmlContent })
    });
    const data = await res.json();
    if (res.ok) setPreviewHtml(data.renderedHtml);
  }

  async function handleDelete() {
    if (!selected) return;
    const res = await fetch(`/api/contracts/templates/${selected.id}`, { method: "DELETE" });
    if (res.ok) {
      const next = templates.filter((t) => t.id !== selected.id);
      setTemplates(next);
      if (next[0]) selectTemplate(next[0]);
      else setSelectedId(null);
      router.refresh();
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Master Template Kontrak (PKL / SEA)
          </h1>
          <p className="text-sm text-slate-600">
            Susun template kontrak dinamis dengan variabel otomatis per klien atau per Principal.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleLoadDefault}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <DownloadCloud className="h-4 w-4" />
            <span>Muat Template Standar SEA</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white shadow-sm"
            style={{ backgroundColor: "var(--brand-primary)" }}
          >
            <Plus className="h-4 w-4" />
            <span>Buat Template Baru</span>
          </button>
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

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-3">
          {templates.map((t) => (
            <button
              key={t.id}
              onClick={() => selectTemplate(t)}
              className={`w-full rounded-xl border p-3.5 text-left transition ${
                t.id === selectedId
                  ? "border-brand-primary bg-white ring-2 ring-brand-primary/20"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="font-semibold text-sm text-slate-900">{t.name}</div>
                {t.isDefault && (
                  <Star className="h-4 w-4 shrink-0 fill-amber-400 text-amber-500" />
                )}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {t.principal ? `Principal: ${t.principal.name}` : "Standar Umum Agensi"} •{" "}
                {t.paperSize}
              </div>
            </button>
          ))}
          {templates.length === 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 text-center text-xs text-slate-500">
              Belum ada template. Klik &ldquo;Muat Template Standar SEA&rdquo;.
            </div>
          )}
        </div>

        <div className="lg:col-span-9">
          {selected ? (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <FileText className="h-5 w-5 text-brand-primary" />
                  <span>Editor Template Kontrak</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handlePreview}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Preview Contoh</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Hapus</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveTemplate}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold text-white"
                    style={{ backgroundColor: "var(--brand-primary)" }}
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{saving ? "Menyimpan..." : "Simpan Template"}</span>
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Nama Template
                  </label>
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Khusus Principal
                  </label>
                  <select
                    value={draft.principalId}
                    onChange={(e) => setDraft({ ...draft, principalId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">Umum (Semua Principal)</option>
                    {principals.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Kertas</label>
                  <select
                    value={draft.paperSize}
                    onChange={(e) => setDraft({ ...draft, paperSize: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="A4">A4</option>
                    <option value="LETTER">LETTER</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={draft.isDefault}
                  onChange={(e) => setDraft({ ...draft, isDefault: e.target.checked })}
                />
                <span>Jadikan Template Default Perusahaan</span>
              </label>

              <div className="grid gap-4 lg:grid-cols-12">
                <div className="lg:col-span-8">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Isi HTML Template (Mendukung tag &lt;h1&gt;, &lt;h2&gt;, &lt;p&gt;, &lt;li&gt;, &lt;hr /&gt;, &lt;strong&gt;)
                  </label>
                  <textarea
                    ref={textareaRef}
                    rows={16}
                    value={draft.htmlContent}
                    onChange={(e) => setDraft({ ...draft, htmlContent: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs leading-relaxed"
                  />
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 lg:col-span-4 space-y-3 max-h-[380px] overflow-y-auto">
                  <div className="text-xs font-bold text-slate-800">
                    Variabel Dinamis (Klik untuk Sisip)
                  </div>
                  {PLACEHOLDER_GROUPS.map((grp) => (
                    <div key={grp.group} className="space-y-1">
                      <div className="text-[11px] font-semibold text-slate-500">{grp.group}</div>
                      <div className="flex flex-wrap gap-1">
                        {grp.keys.map((key) => (
                          <button
                            key={key}
                            type="button"
                            onClick={() => insertPlaceholder(key)}
                            className="rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-[10px] text-slate-700 hover:border-brand-primary hover:bg-sky-50"
                          >
                            {key}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                  {customFields.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold text-slate-500">
                        Custom Fields Klien
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {customFields.map((cf) => {
                          const ph = `{{crew.custom.${cf.key}}}`;
                          return (
                            <button
                              key={ph}
                              type="button"
                              onClick={() => insertPlaceholder(ph)}
                              title={cf.label}
                              className="rounded border border-sky-200 bg-white px-2 py-0.5 font-mono text-[10px] text-sky-800 hover:bg-sky-50"
                            >
                              {ph}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">Buat Template Kontrak Baru</h2>
            <form onSubmit={handleCreateTemplate} className="mt-4 space-y-3">
              <input
                type="text"
                required
                placeholder="Nama Template (misal: SEA Tanker Principal A) *"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={newPrincipalId}
                onChange={(e) => setNewPrincipalId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Umum (Semua Principal)</option>
                {principals.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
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
                  Buat Template
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {previewHtml !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="font-bold text-slate-900">Preview Kontrak (Data Contoh)</h2>
              <button
                type="button"
                onClick={() => setPreviewHtml(null)}
                className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium"
              >
                Tutup
              </button>
            </div>
            <div
              className="prose prose-sm max-w-none overflow-y-auto p-6 text-slate-800"
              dangerouslySetInnerHTML={{ __html: previewHtml }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

