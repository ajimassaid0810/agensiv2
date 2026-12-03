"use client";

import { useState } from "react";
import { Loader2, Search, X } from "lucide-react";
import { badgeClass } from "@/lib/recruitment-stages";

export const inputCls =
  "w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[13px] text-[#17243A] focus:border-bringas focus:outline-none focus:ring-2 focus:ring-bringas/20";
export const labelCls = "mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500";

export function fmtDate(d, time = false) {
  if (!d) return "-";
  const opts = { day: "2-digit", month: "short", year: "numeric" };
  if (time) Object.assign(opts, { hour: "2-digit", minute: "2-digit" });
  return new Date(d).toLocaleString("en-GB", opts);
}

export function toDateInput(d) {
  if (!d) return "";
  const x = new Date(d);
  return Number.isNaN(x.getTime()) ? "" : x.toISOString().slice(0, 10);
}

export function Badge({ value, labels }) {
  if (!value) return <span className="text-slate-400">-</span>;
  return (
    <span className={`inline-flex whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-semibold ${badgeClass(value)}`}>
      {labels?.[value] || value.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}
    </span>
  );
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-lg font-bold text-[#17243A]">{title}</h1>
        {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function Button({ tone = "primary", size = "md", className = "", children, ...rest }) {
  const tones = {
    primary: "bg-bringas text-white hover:bg-bringas-hover",
    navy: "bg-[#17243A] text-white hover:bg-[#0f1828]",
    danger: "bg-red-600 text-white hover:bg-red-700",
    outline: "border border-slate-300 bg-white text-[#17243A] hover:bg-slate-50",
    soft: "bg-bringas-soft text-bringas-dark hover:bg-[#d9eedd]",
    whatsapp: "bg-[#25D366] text-white hover:bg-[#1eb957]"
  };
  const sizes = { sm: "px-2 py-1 text-[11px]", md: "px-3 py-1.5 text-xs" };
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex items-center justify-center gap-1.5 rounded-md font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${tones[tone]} ${sizes[size]} ${className}`}
    >
      {children}
    </button>
  );
}

/** Compact action links for the table's far-right Action column. */
export function RowActions({ actions }) {
  return (
    <div className="flex flex-wrap justify-end gap-1">
      {actions.filter(Boolean).map((a) => (
        <button
          key={a.label}
          type="button"
          onClick={a.onClick}
          title={a.title || a.label}
          className={`rounded px-1.5 py-0.5 text-[11px] font-semibold transition ${
            a.tone === "danger"
              ? "text-red-600 hover:bg-red-50"
              : a.tone === "primary"
                ? "bg-bringas text-white hover:bg-bringas-hover"
                : "text-bringas-dark hover:bg-bringas-soft"
          }`}
        >
          {a.label}
        </button>
      ))}
    </div>
  );
}

export function Modal({ title, subtitle, onClose, children, footer, wide = false }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:items-center" role="dialog" aria-modal="true">
      <div className={`w-full ${wide ? "max-w-3xl" : "max-w-lg"} rounded-lg bg-white shadow-xl`}>
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-3">
          <div>
            <h2 className="text-sm font-bold text-[#17243A]">{title}</h2>
            {subtitle && <p className="text-[11px] text-slate-500">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, children, span = 1 }) {
  return (
    <div className={span === 2 ? "sm:col-span-2" : span === 3 ? "sm:col-span-3" : ""}>
      <label className={labelCls}>{label}</label>
      {children}
    </div>
  );
}

export function Select({ value, onChange, options, placeholder, ...rest }) {
  return (
    <select className={inputCls} value={value ?? ""} onChange={(e) => onChange(e.target.value)} {...rest}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export const toOptions = (obj) => Object.entries(obj).map(([value, label]) => ({ value, label }));

export function Alert({ msg }) {
  if (!msg?.text) return null;
  return (
    <div role="alert" className={`mb-3 rounded-md px-3 py-2 text-xs ${msg.type === "error" ? "bg-red-50 text-red-700" : "bg-bringas-soft text-bringas-dark"}`}>
      {msg.text}
    </div>
  );
}

/** Filters above the table: search + position + nationality + status + registration date. */
export function FilterBar({ filters, setFilters, onApply, ranks, nationalities, statusOptions, statusLabel = "Status", extra }) {
  const set = (k) => (v) => setFilters({ ...filters, [k]: v });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onApply();
      }}
      className="mb-3 grid gap-2 rounded-lg border border-slate-200 bg-white p-2.5 sm:grid-cols-3 lg:grid-cols-7"
    >
      <div className="relative sm:col-span-3 lg:col-span-2">
        <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
        <input
          className={`${inputCls} pl-8`}
          placeholder="Search name or Candidate ID"
          value={filters.search}
          onChange={(e) => set("search")(e.target.value)}
        />
      </div>
      <Select value={filters.rankId} onChange={set("rankId")} placeholder="All positions" options={ranks.map((r) => ({ value: r.id, label: r.name }))} />
      <Select value={filters.nationality} onChange={set("nationality")} placeholder="All nationalities" options={nationalities.map((n) => ({ value: n, label: n }))} />
      {statusOptions ? (
        <Select value={filters.status} onChange={set("status")} placeholder={`All ${statusLabel.toLowerCase()}`} options={statusOptions} />
      ) : (
        extra || <span />
      )}
      <div className="flex gap-1">
        <input type="date" className={inputCls} value={filters.from} onChange={(e) => set("from")(e.target.value)} title="Registered from" />
        <input type="date" className={inputCls} value={filters.to} onChange={(e) => set("to")(e.target.value)} title="Registered to" />
      </div>
      <div className="flex gap-1">
        <Button type="submit" className="flex-1">
          Apply
        </Button>
        <Button
          tone="outline"
          onClick={() => {
            const empty = Object.fromEntries(Object.keys(filters).map((k) => [k, ""]));
            setFilters(empty);
            onApply(empty);
          }}
        >
          Reset
        </Button>
      </div>
    </form>
  );
}

export function DataTable({ columns, rows, loading, empty = "No candidates found.", rowKey = (r) => r.id }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="min-w-full text-[12.5px]">
        <thead className="border-b border-slate-200 bg-[#F3F6F4] text-left text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={`whitespace-nowrap px-3 py-2 ${c.align === "right" ? "text-right" : ""}`}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {loading ? (
            <tr>
              <td colSpan={columns.length} className="px-3 py-8 text-center text-slate-400">
                <Loader2 className="mx-auto h-4 w-4 animate-spin" />
              </td>
            </tr>
          ) : rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-3 py-8 text-center text-slate-400">
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((r) => (
              <tr key={rowKey(r)} className="hover:bg-[#F7FBF8]">
                {columns.map((c) => (
                  <td key={c.key} className={`px-3 py-1.5 align-middle ${c.align === "right" ? "text-right" : ""} ${c.nowrap !== false ? "whitespace-nowrap" : ""}`}>
                    {c.render ? c.render(r) : r[c.key] ?? "-"}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

/** Small JSON POST/PATCH helper with busy + message state. */
export function useApi() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ type: "", text: "" });
  async function call(url, method, body) {
    setBusy(true);
    setMsg({ type: "", text: "" });
    try {
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMsg({ type: "error", text: data.error || "Request failed." });
        return null;
      }
      return data;
    } catch {
      setMsg({ type: "error", text: "Unable to reach the server." });
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { busy, msg, setMsg, call };
}

/** Builds a query string from non-empty filter values. */
export function qs(obj) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(obj)) if (v) p.set(k, v);
  return p.toString();
}
