"use client";

import { useState } from "react";
import Link from "next/link";
import { FINAL_STATUS, STAGES, STAGE_ORDER } from "@/lib/recruitment-stages";
import { Button, Field, PageHeader, Select, inputCls, qs } from "./ui";

const EMPTY = { from: "", to: "", rankId: "", nationality: "", principalId: "", stage: "" };

const TILES = [
  { key: "total", label: "Total Candidates", href: "/recruitment/candidates" },
  { key: "pendingScreening", label: "Pending Screening", href: "/recruitment/candidates" },
  { key: "screened", label: "Screened Candidates", href: "/recruitment/screened" },
  { key: "internalPassed", label: "Passed Internal Interview" },
  { key: "submitted", label: "Submitted to Ship Owners" },
  { key: "soPassed", label: "Passed Ship Owner Interview" },
  { key: "pendingDocs", label: "Pending Documents" },
  { key: "ready", label: "Ready for Transfer" },
  { key: "transferred", label: "Transferred to Ship Owners", accent: true },
  { key: "rejected", label: "Rejected", muted: true }
];

export default function RecruitmentOverviewClient({ initial, ranks, nationalities, shipOwners }) {
  const [data, setData] = useState(initial);
  const [f, setF] = useState(EMPTY);
  const [loading, setLoading] = useState(false);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));

  async function load(next = f) {
    setLoading(true);
    try {
      const res = await fetch(`/api/recruitment/overview?${qs(next)}`);
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }

  const maxStage = Math.max(1, ...Object.values(data.byStage));

  return (
    <div>
      <PageHeader title="Recruitment Overview" subtitle="Live counts from the candidate database" />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          load();
        }}
        className="mb-3 grid gap-2 rounded-lg border border-slate-200 bg-white p-2.5 sm:grid-cols-3 lg:grid-cols-7"
      >
        <Field label="From"><input type="date" className={inputCls} value={f.from} onChange={(e) => set("from")(e.target.value)} /></Field>
        <Field label="To"><input type="date" className={inputCls} value={f.to} onChange={(e) => set("to")(e.target.value)} /></Field>
        <Field label="Position"><Select value={f.rankId} onChange={set("rankId")} placeholder="All positions" options={ranks.map((r) => ({ value: r.id, label: r.name }))} /></Field>
        <Field label="Nationality"><Select value={f.nationality} onChange={set("nationality")} placeholder="All" options={nationalities.map((n) => ({ value: n, label: n }))} /></Field>
        <Field label="Ship Owner"><Select value={f.principalId} onChange={set("principalId")} placeholder="All Ship Owners" options={shipOwners.map((s) => ({ value: s.id, label: s.name }))} /></Field>
        <Field label="Recruitment Status"><Select value={f.stage} onChange={set("stage")} placeholder="All" options={Object.entries(FINAL_STATUS).map(([value, label]) => ({ value, label }))} /></Field>
        <div className="flex items-end gap-2">
          <Button type="submit" disabled={loading}>{loading ? "Loading…" : "Apply"}</Button>
          <Button tone="outline" onClick={() => { setF(EMPTY); load(EMPTY); }}>Reset</Button>
        </div>
      </form>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {TILES.map((t) => {
          const body = (
            <div className={`h-full rounded-lg border p-3 ${t.accent ? "border-bringas bg-bringas-soft" : "border-slate-200 bg-white"}`}>
              <div className={`text-2xl font-bold ${t.muted ? "text-slate-500" : t.accent ? "text-bringas-dark" : "text-[#17243A]"}`}>{data.stats[t.key] ?? 0}</div>
              <div className="text-[11.5px] font-semibold text-slate-500">{t.label}</div>
            </div>
          );
          return t.href ? <Link key={t.key} href={t.href} className="hover:opacity-90">{body}</Link> : <div key={t.key}>{body}</div>;
        })}
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="mb-2 text-[13px] font-bold text-[#17243A]">Candidates by Stage</h2>
          <ul className="space-y-1.5">
            {[...STAGE_ORDER, "REJECTED"].map((k) => {
              const n = data.byStage[k] || 0;
              return (
                <li key={k} className="grid grid-cols-[150px_1fr_36px] items-center gap-2 text-[12px]">
                  <span className="text-slate-600">{STAGES[k] || FINAL_STATUS[k] || k}</span>
                  <span className="h-2 overflow-hidden rounded bg-slate-100">
                    <span className={`block h-full ${k === "REJECTED" ? "bg-slate-400" : "bg-bringas"}`} style={{ width: `${(n / maxStage) * 100}%` }} />
                  </span>
                  <span className="text-right font-semibold tabular-nums text-[#17243A]">{n}</span>
                </li>
              );
            })}
          </ul>
        </section>
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="mb-2 text-[13px] font-bold text-[#17243A]">Candidates by Ship Owner</h2>
          <table className="min-w-full text-[12px]">
            <tbody className="divide-y divide-slate-100">
              {shipOwners.map((s) => (
                <tr key={s.id}>
                  <td className="py-1.5"><Link href={`/recruitment/ship-owners/${s.id}`} className="font-semibold text-[#17243A] hover:underline">{s.name}</Link></td>
                  <td className="py-1.5 text-right font-semibold tabular-nums">{data.byOwner[s.id] || 0}</td>
                </tr>
              ))}
              <tr>
                <td className="py-1.5 text-slate-500">No Ship Owner proposed yet</td>
                <td className="py-1.5 text-right font-semibold tabular-nums">{data.byOwner.UNASSIGNED || 0}</td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
