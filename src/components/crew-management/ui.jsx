"use client";

import { useEffect } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, FileDown, FileSpreadsheet, Search, X } from "lucide-react";

export const inputCls =
  "w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-[#17243A] outline-none placeholder:text-slate-400 focus:border-[#17803A] focus:ring-2 focus:ring-[#17803A]/20 disabled:bg-slate-50 disabled:text-slate-500";

export const btnPrimary =
  "inline-flex items-center gap-1.5 rounded-md bg-[#17803A] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#0F6A2F] disabled:opacity-60";
export const btnSecondary =
  "inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#17243A] transition hover:border-[#17803A]/50 hover:text-[#17803A] disabled:opacity-60";
export const btnLink = "text-[11px] font-medium text-[#17803A] hover:underline";

export function PageHeader({ title, description, actions }) {
  return (
    <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-base font-semibold text-[#17243A]">{title}</h1>
        {description && <p className="text-xs text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder, className = "sm:w-64" }) {
  return (
    <div className={`relative w-full ${className}`}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onChange("")}
        placeholder={placeholder}
        aria-label={placeholder}
        className={`${inputCls} pl-8 pr-7 [&::-webkit-search-cancel-button]:hidden`}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="absolute right-1 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export function FilterSelect({ label, value, onChange, options }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
      className={`${inputCls.replace("w-full ", "")} w-auto min-w-[140px] pr-7`}
    >
      <option value="">All {label}</option>
      {options.map((o) => {
        const opt = typeof o === "string" ? { value: o, label: o } : o;
        return (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        );
      })}
    </select>
  );
}

export function ExportButtons({ dataset, params }) {
  const href = (format) => {
    const q = new URLSearchParams({ dataset, format });
    for (const [k, v] of Object.entries(params || {})) if (v) q.set(k, v);
    return `/api/crew-management/export?${q.toString()}`;
  };
  return (
    <>
      <a href={href("xlsx")} className={btnSecondary} title="Export the filtered list to Excel">
        <FileSpreadsheet className="h-3.5 w-3.5" />
        Excel
      </a>
      <a href={href("pdf")} className={btnSecondary} title="Export the filtered list to PDF">
        <FileDown className="h-3.5 w-3.5" />
        PDF
      </a>
    </>
  );
}

/** Table shell: sticky header with sortable columns, alternating rows, horizontal scroll. */
export function DataTable({ columns, rows, sort, onSort, renderRow, empty, startIndex = 0 }) {
  return (
    <div className="max-h-[620px] overflow-auto">
      <table className="min-w-full border-collapse text-left text-xs">
        <thead className="sticky top-0 z-10 bg-[#F4F7F5] text-[11px] font-semibold text-[#17243A]">
          <tr>
            {columns.map((c) => {
              const active = sort?.key === c.key;
              const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
              return (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
                  className={`whitespace-nowrap border-b border-slate-300 px-3 py-2 ${c.align === "right" ? "text-right" : ""}`}
                >
                  {c.sortable === false || !onSort ? (
                    c.label
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSort(c.key)}
                      className={`inline-flex items-center gap-1 hover:text-[#17803A] ${active ? "text-[#17803A]" : ""}`}
                    >
                      {c.label}
                      <Icon className={`h-3 w-3 ${active ? "" : "text-slate-400"}`} />
                    </button>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="text-[#17243A]">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-3 py-10 text-center text-slate-500">
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((r, i) => renderRow(r, startIndex + i, i % 2 ? "bg-slate-50/60" : "bg-white"))
          )}
        </tbody>
      </table>
    </div>
  );
}

export const tdCls = "whitespace-nowrap px-3 py-1.5";

export function Pagination({ page, pageSize, total, onPage, onPageSize }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex flex-col gap-2 border-t border-slate-200 px-4 py-2 text-[11px] text-slate-500 sm:flex-row sm:items-center sm:justify-between">
      <span>
        Showing {from}–{to} of {total}
      </span>
      <div className="flex items-center gap-2">
        <select
          value={pageSize}
          onChange={(e) => onPageSize(Number(e.target.value))}
          aria-label="Rows per page"
          className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px]"
        >
          {[25, 50, 100].map((n) => (
            <option key={n} value={n}>
              {n} / page
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => onPage(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
          className="rounded border border-slate-300 p-0.5 disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        <span>
          Page {page} of {pages}
        </span>
        <button
          type="button"
          onClick={() => onPage(page + 1)}
          disabled={page >= pages}
          aria-label="Next page"
          className="rounded border border-slate-300 p-0.5 disabled:opacity-40"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

const BADGE_TONE = {
  green: "border-emerald-200 bg-emerald-50 text-emerald-700",
  blue: "border-blue-200 bg-blue-50 text-blue-700",
  amber: "border-amber-200 bg-amber-50 text-amber-800",
  orange: "border-orange-200 bg-orange-50 text-orange-700",
  red: "border-red-200 bg-red-50 text-red-700",
  slate: "border-slate-200 bg-slate-100 text-slate-600"
};

export function Badge({ tone = "slate", children, title }) {
  return (
    <span
      title={title}
      className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium leading-none ${BADGE_TONE[tone]}`}
    >
      {children}
    </span>
  );
}

export const EMPLOYMENT_TONE = { ONBOARD: "blue", ASSIGNED: "amber", STANDBY: "green", INACTIVE: "slate" };
export const SERVICE_TONE = { ONBOARD: "blue", READY_TO_SIGN_ON: "amber", PLANNED: "slate", SIGNED_OFF: "green", CANCELLED: "red" };
export const EXPIRY_META = {
  EXPIRED: { label: "Expired", tone: "red" },
  CRITICAL: { label: "Critical", tone: "orange" },
  WARNING: { label: "Expiring Soon", tone: "amber" },
  SAFE: { label: "Valid", tone: "green" },
  NO_EXPIRY: { label: "Valid", tone: "green" },
  NOT_AVAILABLE: { label: "Not Available", tone: "slate" }
};

export function Modal({ title, onClose, children, footer, wide = false }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#17243A]/40 p-4 sm:p-8" role="dialog" aria-modal="true" aria-label={title}>
      <div className={`w-full ${wide ? "max-w-3xl" : "max-w-lg"} rounded-[10px] border border-slate-200 bg-white shadow-xl`}>
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5">
          <h2 className="text-sm font-semibold text-[#17243A]">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto px-4 py-3">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-slate-200 px-4 py-2.5">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, required, children, span = 1 }) {
  return (
    <label className={`block ${span === 2 ? "sm:col-span-2" : ""}`}>
      <span className="mb-1 block text-[11px] font-medium text-slate-600">
        {label}
        {required && <span className="text-red-500"> *</span>}
      </span>
      {children}
    </label>
  );
}

export function ErrorBox({ message }) {
  if (!message) return null;
  return (
    <div role="alert" className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
      {message}
    </div>
  );
}

export function toDateInput(iso) {
  return iso ? String(iso).slice(0, 10) : "";
}

// Some shared APIs predate this module and answer in Indonesian; show them in English.
const API_ERROR_EN = [
  [/nama lengkap dan nomor (whatsapp|hp) wajib/i, "Full name and phone number are required."],
  [/tidak memiliki akses/i, "You do not have access to the selected Ship Owner."],
  [/business partner tidak valid/i, "The selected Ship Owner is not valid."],
  [/tidak ditemukan/i, "Crew record not found or outside this workspace."],
  [/tenant tidak aktif/i, "Your organization account is not active."],
  [/gagal/i, "The request could not be completed. Please try again."],
  [/forbidden|akses ditolak|tidak diizinkan|akses khusus/i, "You do not have permission to perform this action."],
  [/sesi tidak valid/i, "Your session has expired. Please sign in again."]
];

export function englishError(message, fallback = "The request could not be completed. Please try again.") {
  if (!message) return fallback;
  for (const [re, en] of API_ERROR_EN) if (re.test(message)) return en;
  return message;
}

/** JSON request helper: returns { ok, data, error }. */
export async function sendJson(url, method, body) {
  try {
    const res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = res.status === 403 && !data?.error ? "You do not have permission to perform this action." : data?.error;
      return { ok: false, data, error: englishError(msg) };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, data: null, error: "Network error. Please check your connection and try again." };
  }
}
