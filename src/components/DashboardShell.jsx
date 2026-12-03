"use client";

import { useState } from "react";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { usePathname, useRouter } from "next/navigation";
import {
  Briefcase,
  Building2,
  CalendarClock,
  CheckSquare,
  Database,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Palette,
  ShieldCheck,
  SlidersHorizontal,
  UserPlus,
  Users,
  X
} from "lucide-react";

const NAV_GROUPS = [
  {
    title: "Workspace",
    items: [
      { href: "/partners", label: "Partner Hub", icon: Briefcase, perm: null, active: true },
      { href: "/", label: "Dashboard", icon: LayoutDashboard, perm: "dashboard:view", active: true }
    ]
  },
  {
    title: "Operasional Harian",
    items: [
      { href: "/recruitment", label: "Rekrutmen Kandidat", icon: UserPlus, perm: "recruitment:view", active: true },
      { href: "/verifications", label: "Antrean Verifikasi", icon: CheckSquare, perm: "verification:view", active: true },
      { href: "/crews", label: "Master Crew", icon: Users, perm: "crew:view", active: true },
      { href: "/monitoring/expiry", label: "Monitor Expired", icon: CalendarClock, perm: "expiry:view", active: true },
      { href: "/crew-scheduling", label: "Crew Scheduling", icon: CalendarClock, perm: "assignment:view", active: true },
      { href: "/assignments", label: "Sign-On & Gate", icon: FileCheck2, perm: "assignment:view", active: true }
    ]
  },
  {
    title: "Dokumen & Laporan",
    items: [
      { href: "/contracts/templates", label: "Template Kontrak", icon: FileText, perm: "contract_template:manage", active: true },
      { href: "/reports", label: "One-Export Report", icon: FileSpreadsheet, perm: "report:view", active: true }
    ]
  },
  {
    title: "Pengaturan & Master",
    items: [
      { href: "/master/document-types", label: "Master Data", icon: Database, perm: "master:view", active: true },
      { href: "/settings/roles", label: "Role & Hak Akses", icon: ShieldCheck, perm: "settings:roles_manage", active: true },
      { href: "/settings/users", label: "Manajemen User", icon: Users, perm: "settings:users_manage", active: true },
      { href: "/settings/customization", label: "Customisasi Klien", icon: SlidersHorizontal, perm: "settings:custom_fields", active: true },
      { href: "/settings/branding", label: "Branding White-Label", icon: Palette, perm: "settings:branding", active: true }
    ]
  }
];

export default function DashboardShell({
  session,
  allTenants = [],
  brandingVars,
  children
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [switchingPartner, setSwitchingPartner] = useState(false);

  const perms = session.permissions || [];
  const isSuperadmin = Boolean(session.user?.isPlatformSuperadmin);
  const accessiblePartners = session.accessiblePartners || [];
  const canUseAllMode =
    session.allowedPrincipalIds === "ALL" ||
    (accessiblePartners.length > 1 && perms.includes("partner:view_all"));

  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) => !item.perm || isSuperadmin || perms.includes(item.perm)
    )
  })).filter((group) => group.items.length > 0);

  async function handleLogout() {
    setLoggingOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  async function handleSwitchTenant(tenantId) {
    await fetch("/api/admin/tenants/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tenantId })
    });
    router.push("/partners");
    router.refresh();
  }

  async function handleSwitchPartner(partnerId) {
    if (!partnerId) return;
    setSwitchingPartner(true);
    try {
      const res = await fetch("/api/partners/select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ partnerId })
      });
      if (res.ok) {
        if (pathname === "/partners") {
          router.push("/");
        }
        router.refresh();
      }
    } finally {
      setSwitchingPartner(false);
    }
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-bringas-darker text-slate-100">
      <div className="flex items-center gap-2.5 border-b border-white/10 bg-gradient-to-r from-bringas-darker via-bringas-dark to-bringas px-4 py-4">
        <span className="flex h-9 w-11 shrink-0 items-center justify-center rounded-lg bg-white shadow-sm">
          <img src={BRAND.mark} alt="" className="h-6 w-auto" />
        </span>
        <div className="min-w-0">
          <div className="truncate text-base font-bold leading-tight text-white">{BRAND.name}</div>
          <div className="truncate text-[10px] font-semibold uppercase tracking-wide text-white/80">
            {BRAND.appName}
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {visibleGroups.map((group) => (
          <div key={group.title} className="space-y-1">
            <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {group.title}
            </div>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isCurrent =
                item.href === "/"
                  ? pathname === "/"
                  : item.href === "/partners"
                    ? pathname.startsWith("/partners")
                    : item.href.startsWith("/master")
                      ? pathname.startsWith("/master")
                      : pathname.startsWith(item.href);

              if (!item.active) {
                return (
                  <div
                    key={item.href}
                    className="flex items-center justify-between rounded-lg px-3 py-2 text-xs text-slate-400/80"
                    title={`Akan dibangun di ${item.badge}`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </span>
                    <span className="rounded bg-black/20 px-1.5 py-0.5 text-[10px] text-slate-400">
                      {item.badge}
                    </span>
                  </div>
                );
              }

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isCurrent
                      ? "bg-white/15 text-white"
                      : "text-slate-300 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        ))}

        {isSuperadmin && (
          <div className="mt-4 border-t border-white/10 pt-4">
            <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Platform Superadmin
            </div>
            <Link
              href="/admin/tenants"
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                pathname.startsWith("/admin/tenants")
                  ? "bg-white/15 text-white"
                  : "text-slate-300 hover:bg-white/5 hover:text-white"
              }`}
            >
              <Building2 className="h-4 w-4 shrink-0" />
              <span>Kelola Klien / Tenant</span>
            </Link>
          </div>
        )}
      </nav>

      <div className="border-t border-white/10 p-3">
        <button
          onClick={handleLogout}
          disabled={loggingOut}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-300 hover:bg-red-500/20 hover:text-red-200 transition"
        >
          <LogOut className="h-4 w-4" />
          <span>{loggingOut ? "Keluar..." : "Keluar"}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div style={brandingVars} className="flex min-h-screen bg-slate-50">
      <aside className="hidden w-64 shrink-0 md:block">{sidebarContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="w-64">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-900/50"
            onClick={() => setMobileOpen(false)}
          >
            <button
              className="m-3 rounded-lg bg-white p-2 text-slate-700"
              onClick={() => setMobileOpen(false)}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-1 flex-col min-w-0">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 md:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden lg:block truncate text-sm font-semibold text-slate-800">
              {BRAND.name} · {BRAND.appName}
            </div>
            {session.tenantId && (
              <div className="flex items-center gap-2">
                <select
                  value={session.activePartnerId || ""}
                  onChange={(e) => handleSwitchPartner(e.target.value)}
                  disabled={switchingPartner}
                  className="max-w-[240px] rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-bringas focus:outline-none disabled:opacity-60"
                  title="Pindah Workspace Business Partner"
                >
                  {!session.activePartnerId && (
                    <option value="" disabled>
                      — Pilih Business Partner —
                    </option>
                  )}
                  {canUseAllMode && accessiblePartners.length > 0 && (
                    <option value="ALL">
                      Semua Partner Saya ({accessiblePartners.length})
                    </option>
                  )}
                  {accessiblePartners.map((p) => (
                    <option key={p.id} value={p.id}>
                      Partner: {p.name}
                    </option>
                  ))}
                </select>
                <Link
                  href="/partners"
                  className={`hidden sm:inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                    pathname.startsWith("/partners")
                      ? "border-bringas/40 bg-bringas-soft text-bringas-dark"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                  title="Buka Partner Hub untuk melihat semua partner agensi"
                >
                  <Briefcase className="h-3.5 w-3.5" />
                  <span>Partner Hub</span>
                </Link>
              </div>
            )}
            {isSuperadmin && allTenants.length > 0 && (
              <select
                value={session.tenantId || ""}
                onChange={(e) => handleSwitchTenant(e.target.value)}
                className="rounded-md border border-slate-300 bg-slate-50 px-2 py-1 text-xs text-slate-700"
                title="Pindah Tenant Aktif"
              >
                {allTenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    Tenant: {t.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-3">
            <span
              className="hidden sm:inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold text-white"
              style={{ backgroundColor: "var(--brand-primary)" }}
            >
              {session.user.roleName}
            </span>
            <div className="text-right">
              <div className="text-xs font-semibold text-slate-800">
                {session.user.fullName}
              </div>
              <div className="text-[11px] text-slate-500">{session.user.email}</div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}

