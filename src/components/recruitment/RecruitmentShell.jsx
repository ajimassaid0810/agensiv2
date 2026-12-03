"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, BarChart3, ClipboardCheck, Menu, Ship, Users, X } from "lucide-react";
import { BrandHeaderBar, BrandIdentity, UserMenu } from "@/components/brand/BrandHeader";

function NavItem({ href, label, icon: Icon, logoUrl, active, onClick }) {
  return (
    <li>
      <Link
        href={href}
        onClick={onClick}
        aria-current={active ? "page" : undefined}
        className={`group relative flex items-center gap-2.5 rounded-md px-3 py-[7px] text-[12.5px] font-medium transition ${
          active ? "bg-bringas text-white shadow-sm" : "text-[#17243A] hover:bg-bringas-soft hover:text-bringas-dark"
        }`}
      >
        {active && <span aria-hidden="true" className="absolute -left-2 top-1.5 bottom-1.5 w-[3px] rounded-r bg-bringas-light" />}
        {logoUrl ? (
          <span className={`flex h-4 w-4 shrink-0 items-center justify-center overflow-hidden rounded-sm ${active ? "bg-white" : ""}`}>
            <img src={logoUrl} alt="" className="h-4 w-4 object-contain" />
          </span>
        ) : (
          <Icon className={`h-4 w-4 shrink-0 ${active ? "text-white" : "text-bringas"}`} />
        )}
        <span className="truncate">{label}</span>
      </Link>
    </li>
  );
}

export default function RecruitmentShell({ brandingVars, shipOwners, user, children }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const is = (p, exact = false) => (exact ? pathname === p : pathname === p || pathname.startsWith(p + "/"));
  const close = () => setOpen(false);

  const nav = (
    <nav aria-label="Recruitment navigation" className="flex h-full flex-col">
      <div className="px-4 pb-2 pt-4 text-[10px] font-bold uppercase tracking-wider text-slate-400">Recruitment</div>
      <ul className="space-y-0.5 px-2">
        <NavItem href="/recruitment" label="Recruitment Overview" icon={BarChart3} active={is("/recruitment", true)} onClick={close} />
        <NavItem
          href="/recruitment/candidates"
          label="Candidate Database"
          icon={Users}
          active={pathname === "/recruitment/candidates"}
          onClick={close}
        />
        <NavItem href="/recruitment/screened" label="Screened Candidates" icon={ClipboardCheck} active={is("/recruitment/screened")} onClick={close} />
      </ul>
      <div className="px-4 pb-2 pt-4 text-[10px] font-bold uppercase tracking-wider text-slate-400">Ship Owner Candidates</div>
      <ul className="space-y-0.5 px-2">
        {shipOwners.map((so) => (
          <NavItem
            key={so.id}
            href={`/recruitment/ship-owners/${so.id}`}
            label={`${so.name} Candidates`}
            icon={Ship}
            logoUrl={so.logoUrl}
            active={is(`/recruitment/ship-owners/${so.id}`)}
            onClick={close}
          />
        ))}
        {shipOwners.length === 0 && <li className="px-3 py-1 text-[11px] text-slate-400">No Ship Owners available.</li>}
      </ul>
      <div className="mt-auto border-t border-slate-100 p-2">
        <Link href="/partners" className="flex items-center gap-2 rounded-md px-3 py-2 text-[12px] font-medium text-slate-500 hover:bg-bringas-soft hover:text-bringas-dark">
          <ArrowLeft className="h-4 w-4" /> Back to Main Menu
        </Link>
      </div>
    </nav>
  );

  return (
    <div style={brandingVars} className="flex min-h-screen flex-col bg-[#F6F8F7] text-[#17243A]">
      <BrandHeaderBar className="z-30">
        <div className="flex items-center gap-2">
          <button type="button" className="rounded p-1 text-white lg:hidden" onClick={() => setOpen(true)} aria-label="Open navigation">
            <Menu className="h-5 w-5" />
          </button>
          <BrandIdentity title="Recruitment Management System" />
        </div>
        <UserMenu user={user} />
      </BrandHeaderBar>

      <div className="flex flex-1">
        <aside className="sticky top-0 hidden h-[calc(100vh-3.5rem)] w-60 shrink-0 overflow-y-auto border-r border-slate-200 bg-white lg:block">{nav}</aside>
        {open && (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <div className="absolute inset-0 bg-slate-900/40" onClick={close} />
            <aside className="relative h-full w-64 overflow-y-auto bg-white shadow-xl">
              <button type="button" onClick={close} className="absolute right-2 top-2 rounded p-1 text-slate-400" aria-label="Close navigation">
                <X className="h-4 w-4" />
              </button>
              {nav}
            </aside>
          </div>
        )}
        <main className="min-w-0 flex-1 p-4 sm:p-5">{children}</main>
      </div>
    </div>
  );
}
