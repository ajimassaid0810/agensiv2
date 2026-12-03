"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, LogOut, UserRound } from "lucide-react";
import { BRAND } from "@/lib/brand";

/** BringAs identity block for the dark green header: mark + name | system title. */
export function BrandIdentity({ title = BRAND.appName }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="flex h-9 w-11 shrink-0 items-center justify-center rounded-lg bg-white shadow-sm">
        <img src={BRAND.mark} alt="" className="h-6 w-auto" />
      </span>
      <span className="text-[22px] font-bold leading-none tracking-tight text-white">{BRAND.name}</span>
      <span aria-hidden="true" className="mx-1.5 hidden h-8 w-px bg-white/30 lg:block" />
      <div className="hidden min-w-0 lg:block">
        <div className="truncate text-[13px] font-bold uppercase leading-tight tracking-wide text-white">
          {title}
        </div>
        <div className="truncate text-[10px] font-medium text-white/75">{BRAND.name}</div>
      </div>
    </div>
  );
}

/** Dark green header bar with subtle tonal variation. */
export function BrandHeaderBar({ children, className = "" }) {
  return (
    <header
      className={`relative overflow-visible border-b border-bringas-darker bg-gradient-to-r from-bringas-darker via-bringas-dark to-bringas ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-1/2 bg-[radial-gradient(ellipse_at_right,rgba(124,198,42,0.18),transparent_65%)]"
      />
      <div className="relative flex h-14 items-center justify-between gap-4 px-4 sm:px-6">{children}</div>
    </header>
  );
}

/** Close a dropdown on outside click or Escape. */
export function useDismiss(open, setOpen) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, setOpen]);
  return ref;
}

/** User profile (name + role) with a dropdown holding Sign Out. */
export function UserMenu({ user }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const ref = useDismiss(open, setOpen);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  return (
    <div ref={ref} className="relative flex items-center border-l border-white/25 pl-3 sm:pl-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2 rounded-md py-1 pl-1 pr-1.5 text-left transition hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/90 text-bringas-dark">
          <UserRound className="h-5 w-5" />
        </span>
        <span className="hidden min-w-0 md:block">
          <span className="block max-w-[150px] truncate text-[13px] font-semibold leading-tight text-white">{user.fullName}</span>
          <span className="block max-w-[150px] truncate text-[10px] text-white/75">{user.roleName}</span>
        </span>
        <ChevronDown className={`h-4 w-4 text-white/85 transition ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div role="menu" className="absolute right-0 top-full z-40 mt-2 w-56 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
          <div className="border-b border-slate-100 px-3 py-2">
            <div className="truncate text-xs font-semibold text-[#17243A]">{user.fullName}</div>
            {user.email && <div className="truncate text-[11px] text-slate-500">{user.email}</div>}
            {user.roleName && <div className="mt-0.5 truncate text-[10px] font-medium text-bringas">{user.roleName}</div>}
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={handleSignOut}
            disabled={signingOut}
            className="flex w-full items-center gap-2 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-60"
          >
            <LogOut className="h-3.5 w-3.5" />
            {signingOut ? "Signing out..." : "Sign Out"}
          </button>
        </div>
      )}
    </div>
  );
}
