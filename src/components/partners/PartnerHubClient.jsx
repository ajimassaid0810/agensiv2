"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BRAND } from "@/lib/brand";
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck,
  ClipboardCheck,
  ExternalLink,
  FileWarning,
  Lock,
  Ship,
  UserPlus,
  Users
} from "lucide-react";

const AUTO_REFRESH_MS = 60_000;
const COMPANY_LOGO = BRAND.logo;
const RECRUITMENT_NAME = `Recruitment Crew ${BRAND.name}`;

/**
 * Main Menu — Ship Owner Selection.
 * Every entry is a compact card: logo on top, name below, summary row, status badges, actions.
 */
export default function PartnerHubClient({
  partners = [],
  recruitment = null,
  canUseAllMode = false,
  activePartnerId = null,
  tenantCode = null,
  isSuperadmin = false
}) {
  const router = useRouter();
  const [openingId, setOpeningId] = useState(null);
  const [error, setError] = useState("");

  // Keep statistics current: refresh when the tab regains focus and periodically.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = setInterval(refresh, AUTO_REFRESH_MS);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [router]);

  async function openWorkspace(partnerId, destination = "/") {
    if (openingId) return;
    setError("");
    setOpeningId(partnerId);
    try {
      const res = await fetch("/api/partners/select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ partnerId })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Unable to open this workspace.");
        setOpeningId(null);
        return;
      }
      router.push(destination);
      router.refresh();
    } catch {
      setError("Unable to connect to the server. Please try again.");
      setOpeningId(null);
    }
  }

  // Candidates pipeline when permitted; otherwise the document verification queue.
  const recruitmentHref = recruitment?.canViewCandidates ? "/recruitment" : "/verifications";

  function openRecruitment() {
    if (openingId) return;
    // Recruitment spans all Ship Owners when the user is allowed to; otherwise go straight in.
    if (canUseAllMode) {
      openWorkspace("ALL", recruitmentHref);
    } else {
      setOpeningId("RECRUITMENT");
      router.push(recruitmentHref);
    }
  }

  const applyBase = tenantCode ? `/apply/${encodeURIComponent(tenantCode)}/upload` : null;

  return (
    <div>
      <h1 className="mb-4 text-base font-semibold tracking-tight text-[#17243A]">Select Ship Owner</h1>

      {error && (
        <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {partners.length === 0 ? (
        <div className="rounded-[10px] border border-dashed border-slate-300 bg-white p-10 text-center">
          <Ship className="mx-auto h-7 w-7 text-slate-300" />
          <p className="mt-2 text-sm text-slate-500">No Ship Owners have been registered yet.</p>
          {isSuperadmin && (
            <Link
              href="/admin/tenants"
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#17803A] hover:underline"
            >
              Go to Platform Administration
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      ) : (
        <CardGrid>
          {partners.map((partner) => {
            const locked = !partner.hasAccess;
            const s = partner.stats || {};
            const v = (n) => (locked ? "–" : Number(n) || 0);
            return (
              <EntityCard
                key={partner.id}
                logoUrl={partner.logoUrl}
                name={partner.name}
                locked={locked}
                active={activePartnerId === partner.id}
                grayscale={locked}
                summary={[
                  { icon: Ship, label: "Vessels", value: v(s.vesselCount) },
                  { icon: Users, label: "Onboard", value: v(s.onboardCrewCount) },
                  { icon: CalendarCheck, label: "Sign-On", value: v(s.plannedSignOnCount) }
                ]}
                badges={[
                  {
                    icon: ClipboardCheck,
                    count: v(s.pendingVerifications),
                    label: "Pending Verification",
                    tone: !locked && s.pendingVerifications > 0 ? "amber" : "neutral"
                  },
                  {
                    icon: AlertTriangle,
                    count: v(s.expiringAlertsCount),
                    label: "Critical Documents",
                    tone: !locked && s.expiringAlertsCount > 0 ? "red" : "neutral"
                  }
                ]}
                portalHref={
                  applyBase && !locked
                    ? `${applyBase}?partner=${encodeURIComponent(partner.code || partner.id)}`
                    : null
                }
                portalTitle={`Open the application portal for ${partner.name}`}
                actionLabel={openingId === partner.id ? "Opening..." : "Open Workspace"}
                actionDisabled={Boolean(openingId)}
                onAction={() => openWorkspace(partner.id)}
              />
            );
          })}
        </CardGrid>
      )}

      {/* Recruitment — below all Ship Owners, same card format */}
      {recruitment && (
        <div className="mt-3">
          <CardGrid>
            <EntityCard
              logoUrl={COMPANY_LOGO}
              name={RECRUITMENT_NAME}
              accent
              summary={[
                { icon: UserPlus, label: "Applicants", value: recruitment.newApplicants || 0 },
                { icon: Users, label: "Crew Pool", value: recruitment.crewPool || 0 },
                { icon: Ship, label: "Total Crew", value: recruitment.totalCrew || 0 }
              ]}
              badges={[
                {
                  icon: ClipboardCheck,
                  count: recruitment.pendingVerification || 0,
                  label: "Pending Verification",
                  tone: recruitment.pendingVerification > 0 ? "amber" : "neutral"
                },
                {
                  icon: FileWarning,
                  count: recruitment.needReupload || 0,
                  label: "Need Re-upload",
                  tone: recruitment.needReupload > 0 ? "red" : "neutral"
                }
              ]}
              portalHref={applyBase}
              portalTitle="Open the general crew application portal"
              actionLabel={
                openingId === "RECRUITMENT" || openingId === "ALL" ? "Opening..." : "Open Recruitment"
              }
              actionDisabled={Boolean(openingId)}
              onAction={openRecruitment}
            />
          </CardGrid>
        </div>
      )}
    </div>
  );
}

function CardGrid({ children }) {
  return <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">{children}</div>;
}

function EntityCard({
  logoUrl,
  name,
  locked = false,
  active = false,
  grayscale = false,
  accent = false,
  summary,
  badges,
  portalHref,
  portalTitle,
  actionLabel,
  actionDisabled,
  onAction
}) {
  return (
    <article
      className={`flex h-full flex-col rounded-[10px] border bg-white p-3 shadow-[0_1px_2px_rgba(23,36,58,0.06)] transition hover:shadow-[0_4px_12px_rgba(23,36,58,0.08)] ${
        active
          ? "border-[#17803A] ring-1 ring-[#17803A]"
          : accent
            ? "border-[#17803A]/40"
            : "border-slate-200"
      }`}
    >
      {/* Logo on top, name below */}
      <div className="flex flex-col items-center text-center">
        <div className="flex h-14 w-full items-center justify-center rounded-md bg-white px-2">
          {logoUrl ? (
            <img
              src={logoUrl}
              alt={name}
              loading="lazy"
              decoding="async"
              className={`max-h-12 max-w-[85%] object-contain ${grayscale ? "opacity-60 grayscale" : ""}`}
            />
          ) : (
            <Ship className="h-7 w-7 text-slate-300" />
          )}
        </div>
        <h2
          className="mt-1.5 w-full truncate text-[13px] font-semibold leading-tight text-[#17243A]"
          title={name}
        >
          {name}
        </h2>
        {locked && (
          <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-slate-400">
            <Lock className="h-2.5 w-2.5" />
            No Access
          </span>
        )}
      </div>

      {/* Summary row */}
      <div className="mt-2.5 grid grid-cols-3 divide-x divide-slate-200 rounded-md border border-slate-100 bg-slate-50 py-1.5">
        {summary.map((item) => (
          <div key={item.label} className="px-1 text-center">
            <div className="flex items-center justify-center gap-1 text-[10px] font-medium text-slate-500">
              <item.icon className="h-2.5 w-2.5 text-slate-400" />
              {item.label}
            </div>
            <div className="mt-0.5 text-sm font-semibold leading-none text-[#17243A]">{item.value}</div>
          </div>
        ))}
      </div>

      {/* Status badges */}
      <div className="mb-2.5 mt-2 flex flex-wrap justify-center gap-1">
        {badges.map((b) => (
          <span
            key={b.label}
            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium leading-none ${BADGE_TONES[b.tone]}`}
          >
            <b.icon className="h-2.5 w-2.5" />
            <span className="font-semibold">{b.count}</span>
            {b.label}
          </span>
        ))}
      </div>

      {/* Actions */}
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
        {portalHref ? (
          <a
            href={portalHref}
            target="_blank"
            rel="noopener noreferrer"
            title={portalTitle}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 transition hover:text-[#17243A]"
          >
            <ExternalLink className="h-3 w-3" />
            Portal Link
          </a>
        ) : (
          <span className="inline-flex cursor-not-allowed items-center gap-1 text-[11px] font-medium text-slate-300">
            <ExternalLink className="h-3 w-3" />
            Portal Link
          </span>
        )}

        {locked ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
            <Lock className="h-3 w-3" />
            No Access
          </span>
        ) : (
          <button
            type="button"
            onClick={onAction}
            disabled={actionDisabled}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#17803A] transition hover:text-[#0F6A2F] disabled:opacity-60"
          >
            {actionLabel}
            <ArrowRight className="h-3 w-3" />
          </button>
        )}
      </div>
    </article>
  );
}

const BADGE_TONES = {
  neutral: "border-slate-200 bg-slate-50 text-slate-600",
  amber: "border-amber-200 bg-amber-50 text-amber-800",
  red: "border-red-200 bg-red-50 text-red-700"
};
