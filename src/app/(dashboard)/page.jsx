import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertTriangle,
  Anchor,
  ArrowRight,
  Briefcase,
  Building2,
  CalendarClock,
  CheckSquare,
  FileCheck2,
  Layers,
  Ship,
  Users
} from "lucide-react";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { daysUntilDate } from "@/lib/expiry";
import {
  buildAssignmentWhere,
  buildCrewWhere,
  buildSubmissionWhere,
  buildVesselWhere
} from "@/lib/partner-scope";
import { hasPermission } from "@/lib/rbac";
import OnboardDashboardClient from "@/components/workspace/OnboardDashboardClient";
import { getOnboardDashboard } from "@/lib/onboard-dashboard";
import { usesHorizontalNav } from "@/lib/workspace-nav";

export default async function DashboardHomePage() {
  const session = await getSession();
  if (!session) redirect("/login");

  // Force partner-first selection right after login unless already active
  if (!session.activePartnerId) {
    redirect("/partners");
  }

  // Ship Owner workspaces with the horizontal layout use the onboard dashboard.
  if (usesHorizontalNav(session.activePartner)) {
    const data = await getOnboardDashboard(session);
    return (
      <div className="space-y-4">
        <h1 className="text-lg font-semibold text-[#17243A]">Dashboard</h1>
        <OnboardDashboardClient data={data} canOpenCrew={hasPermission(session, "crew:view")} />
      </div>
    );
  }

  const tenantId = session.tenantId;
  const crewWhere = buildCrewWhere(session);
  const vesselWhere = buildVesselWhere(session);
  const submissionWhere = buildSubmissionWhere(session);
  const assignmentWhere = buildAssignmentWhere(session);

  let stats = {
    totalCrew: 0,
    onboardCrew: 0,
    standbyCrew: 0,
    vessels: 0,
    pendingSubmissions: 0,
    plannedAssignments: 0,
    blockedAssignments: 0,
    urgentDocs: 0
  };
  let actionSubmissions = [];
  let actionBlocked = [];
  let actionExpiring = [];

  if (tenantId) {
    const [
      totalCrew,
      onboardCrew,
      standbyCrew,
      vessels,
      pendingSubmissions,
      plannedAssignments,
      blockedAssignments,
      urgentDocsCount,
      subRows,
      blockedRows,
      expiringRows
    ] = await Promise.all([
      prisma.crewProfile.count({
        where: { AND: [{ tenantId }, crewWhere] }
      }),
      prisma.crewProfile.count({
        where: { AND: [{ tenantId }, crewWhere, { operationalStatus: "ONBOARD" }] }
      }),
      prisma.crewProfile.count({
        where: { AND: [{ tenantId }, crewWhere, { operationalStatus: "STANDBY" }] }
      }),
      prisma.vessel.count({
        where: { AND: [{ tenantId }, vesselWhere, { isActive: true }] }
      }),
      prisma.documentSubmission.count({
        where: {
          AND: [
            { tenantId },
            submissionWhere,
            { status: { in: ["PENDING_REVIEW", "PENDING_OCR"] } }
          ]
        }
      }),
      prisma.assignment.count({
        where: {
          AND: [
            { tenantId },
            assignmentWhere,
            { status: { in: ["PLANNED", "READY_TO_SIGN_ON"] } }
          ]
        }
      }),
      prisma.assignment.count({
        where: {
          AND: [
            { tenantId },
            assignmentWhere,
            { status: { in: ["PLANNED", "READY_TO_SIGN_ON"] } },
            { readinessStatus: "INCOMPLETE" }
          ]
        }
      }),
      prisma.crewDocument.count({
        where: {
          tenantId,
          isCurrent: true,
          expiryStatus: { in: ["EXPIRED", "CRITICAL"] },
          crew: crewWhere
        }
      }),
      prisma.documentSubmission.findMany({
        where: {
          AND: [
            { tenantId },
            submissionWhere,
            { status: { in: ["PENDING_REVIEW", "PENDING_OCR"] } }
          ]
        },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          submissionCode: true,
          applicantName: true,
          status: true,
          createdAt: true,
          rank: { select: { name: true, code: true } },
          targetPrincipal: { select: { name: true } }
        }
      }),
      prisma.assignment.findMany({
        where: {
          AND: [
            { tenantId },
            assignmentWhere,
            { status: { in: ["PLANNED", "READY_TO_SIGN_ON"] } },
            { readinessStatus: "INCOMPLETE" }
          ]
        },
        orderBy: { plannedSignOnDate: "asc" },
        take: 5,
        select: {
          id: true,
          assignmentCode: true,
          plannedSignOnDate: true,
          readinessScorePct: true,
          crew: { select: { id: true, fullName: true } },
          vessel: { select: { name: true, principal: { select: { name: true } } } },
          rank: { select: { code: true } }
        }
      }),
      prisma.crewDocument.findMany({
        where: {
          tenantId,
          isCurrent: true,
          expiryDate: { not: null },
          expiryStatus: { in: ["EXPIRED", "CRITICAL"] },
          crew: crewWhere
        },
        orderBy: { expiryDate: "asc" },
        take: 5,
        select: {
          id: true,
          expiryDate: true,
          expiryStatus: true,
          documentType: { select: { name: true } },
          crew: {
            select: {
              id: true,
              fullName: true,
              operationalStatus: true,
              currentRank: { select: { code: true } }
            }
          }
        }
      })
    ]);

    stats = {
      totalCrew,
      onboardCrew,
      standbyCrew,
      vessels,
      pendingSubmissions,
      plannedAssignments,
      blockedAssignments,
      urgentDocs: urgentDocsCount
    };
    actionSubmissions = subRows;
    actionBlocked = blockedRows;
    const now = new Date();
    actionExpiring = expiringRows.map((d) => ({
      ...d,
      daysRemaining: daysUntilDate(d.expiryDate, now)
    }));
  }

  const isAllMode = session.activePartnerId === "ALL";
  const partnerTitle = isAllMode
    ? `Mode Gabungan (${session.accessiblePartners.length} Business Partner Saya)`
    : session.activePartner?.name || "Business Partner Aktif";

  return (
    <div className="space-y-6">
      {/* Workspace Context Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-white"
                style={{ backgroundColor: "var(--brand-primary)" }}
              >
                {isAllMode ? (
                  <Layers className="h-3.5 w-3.5" />
                ) : (
                  <Building2 className="h-3.5 w-3.5" />
                )}
                Workspace Aktif: {partnerTitle}
              </span>
              {session.activePartner?.country && (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                  {session.activePartner.country}
                </span>
              )}
            </div>
            <h1 className="mt-2 text-2xl font-bold text-slate-900">
              Daily Action Board
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Prioritas operasional hari ini untuk{" "}
              <span className="font-semibold text-slate-800">{partnerTitle}</span> —{" "}
              {session.tenant?.settings?.appName || session.tenant?.name}.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href="/partners"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 transition"
            >
              <Briefcase className="h-4 w-4" />
              <span>Ganti Partner</span>
            </Link>
            {hasPermission(session, "crew:view") && (
              <Link
                href="/crews"
                className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-95 transition"
                style={{ backgroundColor: "var(--brand-primary)" }}
              >
                <Users className="h-4 w-4" />
                <span>Master Crew</span>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* 4 Action-Oriented KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/verifications"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-amber-300 transition"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Menunggu Verifikasi</span>
            <CheckSquare className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {stats.pendingSubmissions}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Antrean berkas upload mandiri
          </div>
        </Link>

        <Link
          href="/assignments"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-rose-300 transition"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Sign-On Terganjal Gate</span>
            <FileCheck2 className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {stats.blockedAssignments}
            <span className="ml-1.5 text-sm font-normal text-slate-400">
              / {stats.plannedAssignments} planned
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Kurang dokumen / sertifikat wajib
          </div>
        </Link>

        <Link
          href="/monitoring/expiry"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-orange-300 transition"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Dokumen Kritis / Expired</span>
            <CalendarClock className="h-4 w-4 text-orange-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {stats.urgentDocs}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Expired atau sisa &lt;= 30 hari
          </div>
        </Link>

        <Link
          href="/crews"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-sky-300 transition"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Crew &amp; Kapal Terkait</span>
            <Ship className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {stats.onboardCrew}{" "}
            <span className="text-sm font-normal text-slate-500">
              onboard / {stats.totalCrew} crew
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {stats.standbyCrew} standby • {stats.vessels} kapal aktif
          </div>
        </Link>
      </div>

      {/* Daily Action Queues */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Queue 1: Pending Verifications */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-sm font-bold text-slate-900">
              1. Perlu Verifikasi Hari Ini
            </h2>
            <Link
              href="/verifications"
              className="text-xs font-semibold text-sky-700 hover:underline"
            >
              Semua →
            </Link>
          </div>
          <div className="mt-3 space-y-2.5">
            {actionSubmissions.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                Antrean verifikasi untuk partner ini bersih.
              </p>
            ) : (
              actionSubmissions.map((s) => (
                <Link
                  key={s.id}
                  href={`/verifications/${s.id}`}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5 hover:border-sky-300 hover:bg-sky-50/40 transition"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-slate-900">
                      {s.applicantName}
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      {s.submissionCode} • {s.rank?.code || "-"}
                      {s.targetPrincipal?.name ? ` • ${s.targetPrincipal.name}` : " • Unassigned"}
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                </Link>
              ))
            )}
          </div>
        </div>

        {/* Queue 2: Blocked Sign-On Gate */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-sm font-bold text-slate-900">
              2. Sign-On Terganjal Dokumen
            </h2>
            <Link
              href="/assignments"
              className="text-xs font-semibold text-sky-700 hover:underline"
            >
              Semua →
            </Link>
          </div>
          <div className="mt-3 space-y-2.5">
            {actionBlocked.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                Tidak ada rencana sign-on yang terganjal gate.
              </p>
            ) : (
              actionBlocked.map((a) => (
                <Link
                  key={a.id}
                  href={`/assignments/${a.id}`}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5 hover:border-amber-300 hover:bg-amber-50/40 transition"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-slate-900">
                      {a.crew.fullName} ({a.rank.code})
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      {a.vessel.name} • Kesiapan {a.readinessScorePct}%
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                    {a.readinessScorePct}%
                  </span>
                </Link>
              ))
            )}
          </div>
        </div>

        {/* Queue 3: Urgent Expiry */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-sm font-bold text-slate-900">
              3. Dokumen Expired / Kritis
            </h2>
            <Link
              href="/monitoring/expiry"
              className="text-xs font-semibold text-sky-700 hover:underline"
            >
              Semua →
            </Link>
          </div>
          <div className="mt-3 space-y-2.5">
            {actionExpiring.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                Seluruh sertifikat crew aman di atas ambang kritis.
              </p>
            ) : (
              actionExpiring.map((d) => (
                <Link
                  key={d.id}
                  href={`/crews/${d.crew.id}`}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5 hover:border-orange-300 hover:bg-orange-50/40 transition"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-slate-900">
                      {d.crew.fullName} — {d.documentType.name}
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      Status: {d.crew.operationalStatus} ({d.crew.currentRank?.code || "-"})
                    </div>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      d.daysRemaining <= 0
                        ? "bg-red-100 text-red-700"
                        : "bg-orange-100 text-orange-800"
                    }`}
                  >
                    <AlertTriangle className="h-3 w-3" />
                    {d.daysRemaining <= 0 ? "EXPIRED" : `${d.daysRemaining}h`}
                  </span>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Subtle Tenant Footer Note */}
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <Anchor className="h-3.5 w-3.5" />
        <span>
          Tampilan operasional otomatis difilter mengikuti Business Partner aktif di Topbar.
        </span>
      </div>
    </div>
  );
}
