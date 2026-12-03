"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  CalendarClock,
  Check,
  ChevronDown,
  Crown,
  Database,
  FileCheck2,
  HeartHandshake,
  History,
  LayoutDashboard,
  LayoutGrid,
  Loader2,
  Plane,
  Settings,
  Ship,
  Stethoscope,
  UserPlus,
  UserRound,
  Users,
  Wallet
} from "lucide-react";
import { BrandHeaderBar, BrandIdentity, UserMenu, useDismiss } from "@/components/brand/BrandHeader";
import { findActiveMenu, isTabActive, resolveWorkspaceMenus } from "@/lib/workspace-nav";

const MENU_ICONS = {
  dashboard: LayoutDashboard,
  recruitment: UserPlus,
  crew: Users,
  operations: CalendarClock,
  visa: Plane,
  medical: Stethoscope,
  documents: FileCheck2,
  finance: Wallet,
  reports: BarChart3,
  settings: Settings
};

const SUBMENU_ICONS = {
  database: Database,
  profile: UserRound,
  family: HeartHandshake,
  service: History
};

/** Current Ship Owner with a dropdown to switch to another accessible Ship Owner. */
function ShipOwnerSelector({ shipOwner, partners }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState(null);
  const [error, setError] = useState("");
  const ref = useDismiss(open, setOpen);

  async function select(partner) {
    if (partner.id === shipOwner.id) return setOpen(false);
    setSwitching(partner.id);
    setError("");
    try {
      const res = await fetch("/api/partners/select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ partnerId: partner.id })
      });
      if (!res.ok) throw new Error();
      setOpen(false);
      router.push("/");
      router.refresh();
    } catch {
      setError("Unable to open this Ship Owner workspace.");
    } finally {
      setSwitching(null);
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title="Current Ship Owner"
        className="flex max-w-[260px] items-center gap-2 rounded-full bg-white py-1.5 pl-3 pr-2.5 text-left shadow-sm ring-1 ring-black/5 transition hover:bg-bringas-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <Crown className="h-4 w-4 shrink-0 text-bringas" />
        <span className="truncate text-xs font-semibold text-[#17243A]">{shipOwner.name}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-[#17243A] transition ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="absolute right-0 top-full z-40 mt-2 w-72 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
          <div className="border-b border-slate-100 px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Switch Ship Owner
          </div>
          <ul role="listbox" aria-label="Ship Owners" className="max-h-72 overflow-y-auto py-1">
            {partners.map((p) => {
              const current = p.id === shipOwner.id;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={current}
                    onClick={() => select(p)}
                    disabled={Boolean(switching)}
                    className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs transition disabled:opacity-60 ${
                      current ? "bg-bringas-soft font-semibold text-bringas-dark" : "text-[#17243A] hover:bg-slate-50"
                    }`}
                  >
                    {p.logoUrl ? (
                      <img src={p.logoUrl} alt="" className="h-6 w-10 shrink-0 object-contain" />
                    ) : (
                      <Ship className="h-4 w-10 shrink-0 text-slate-400" />
                    )}
                    <span className="flex-1 truncate">{p.name}</span>
                    {switching === p.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-bringas" />
                    ) : (
                      current && <Check className="h-3.5 w-3.5 text-bringas" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          {error && <div className="px-3 pb-2 text-[11px] text-red-600">{error}</div>}
          <Link
            href="/partners"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 border-t border-slate-100 px-3 py-2 text-xs font-medium text-bringas hover:bg-bringas-soft"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Back to Main Menu
          </Link>
        </div>
      )}
    </div>
  );
}

/**
 * Ship Owner workspace with the BringAs header and a full-width, single-row horizontal
 * navigation (no sidebar). Used for Ship Owners listed in HORIZONTAL_NAV_WORKSPACES.
 */
export default function ShipOwnerWorkspaceShell({ brandingVars, shipOwner, partners, user, permissions, isSuperadmin, children }) {
  const pathname = usePathname();

  const menus = useMemo(() => resolveWorkspaceMenus({ permissions, isSuperadmin }), [permissions, isSuperadmin]);
  const activeMenu = findActiveMenu(menus, pathname);

  return (
    <div style={brandingVars} className="flex min-h-screen flex-col bg-[#F6F8F7]">
      {/* BringAs header */}
      <BrandHeaderBar className="z-30">
        <BrandIdentity />
        <div className="flex shrink-0 items-center gap-3 sm:gap-4">
          <ShipOwnerSelector shipOwner={shipOwner} partners={partners} />
          <UserMenu user={user} />
        </div>
      </BrandHeaderBar>

      {/* Full-width, single-row horizontal navigation (scrolls horizontally when narrow) */}
      <nav aria-label="Workspace navigation" className="sticky top-0 z-20 border-b border-slate-200 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        <ul className="flex w-full overflow-x-auto">
          {menus.map((menu) => {
            const Icon = MENU_ICONS[menu.key];
            const isActive = activeMenu?.key === menu.key;
            const base =
              "flex h-full min-w-[120px] flex-col items-center justify-center gap-1 whitespace-nowrap border-b-[3px] px-2 pb-1.5 pt-2.5 text-[11px] font-semibold transition";

            return (
              <li key={menu.key} className="flex-1">
                {menu.enabled ? (
                  <Link
                    href={menu.href}
                    aria-current={isActive ? "page" : undefined}
                    className={`${base} ${
                      isActive
                        ? "border-bringas bg-bringas-soft text-bringas-dark"
                        : "border-transparent text-[#17243A] hover:bg-slate-50 hover:text-bringas-dark"
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px] text-bringas" strokeWidth={1.8} />
                    {menu.label}
                  </Link>
                ) : (
                  <span
                    className={`${base} cursor-not-allowed border-transparent text-slate-300`}
                    title="You do not have permission to open this menu"
                  >
                    <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
                    {menu.label}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      <main className="flex-1 px-4 py-5 sm:px-6">
        {/* Vertical submenu (one item per row), below the main navigation and above the content */}
        {activeMenu?.submenu === "vertical" && (
          <nav
            aria-label={`${activeMenu.label} submenu`}
            className="mb-4 w-full overflow-hidden rounded-[10px] border border-slate-200 bg-white sm:max-w-xs"
          >
            <ul className="divide-y divide-slate-100">
              {activeMenu.tabs.map((tab) => {
                const active = isTabActive(tab, pathname);
                const Icon = SUBMENU_ICONS[tab.key] || Users;
                return (
                  <li key={tab.href}>
                    <Link
                      href={tab.href}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-2.5 border-l-[3px] px-3 py-2 text-xs font-medium transition ${
                        active
                          ? "border-bringas bg-bringas-soft text-bringas-dark"
                          : "border-transparent text-[#17243A] hover:bg-slate-50 hover:text-bringas-dark"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0 text-bringas" />
                      {tab.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}

        {/* Sub-pages of the active menu */}
        {activeMenu && activeMenu.submenu !== "vertical" && activeMenu.tabs.length > 1 && (
          <div className="mb-4 flex gap-1 overflow-x-auto border-b border-slate-200">
            {activeMenu.tabs.map((tab) => {
              const active = isTabActive(tab, pathname);
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={`-mb-px whitespace-nowrap border-b-2 px-3 py-1.5 text-xs font-medium transition ${
                    active ? "border-bringas text-bringas-dark" : "border-transparent text-slate-500 hover:text-[#17243A]"
                  }`}
                >
                  {tab.label}
                </Link>
              );
            })}
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
