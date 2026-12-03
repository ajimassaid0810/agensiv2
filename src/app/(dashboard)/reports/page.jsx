import { redirect } from "next/navigation";
import ReportsCenterClient from "@/components/reports/ReportsCenterClient";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasPermission } from "@/lib/rbac";
import { fetchReportDataset, REPORT_TYPES } from "@/lib/reports";

export default async function ReportsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasPermission(session, "report:view")) redirect("/");

  const initialReportType = "CREW_LIST";

  const [dataset, ranks, presets, recentJobs] = session.tenantId
    ? await Promise.all([
        fetchReportDataset({ session, reportType: initialReportType, filters: {} }),
        prisma.rank.findMany({
          where: { tenantId: session.tenantId, isActive: true },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          select: { id: true, code: true, name: true }
        }),
        prisma.reportPreset.findMany({
          where: { tenantId: session.tenantId, reportType: initialReportType },
          orderBy: { createdAt: "desc" }
        }),
        prisma.exportJob.findMany({
          where: { tenantId: session.tenantId },
          orderBy: { createdAt: "desc" },
          take: 15,
          include: { requestedBy: { select: { fullName: true } } }
        })
      ])
    : [{ availableColumns: [], rows: [], summary: {} }, [], [], []];

  return (
    <ReportsCenterClient
      reportTypes={REPORT_TYPES}
      initialReportType={initialReportType}
      initialColumns={dataset.availableColumns || []}
      initialRows={dataset.rows || []}
      initialSummary={dataset.summary || {}}
      initialPresets={presets}
      initialJobs={recentJobs}
      accessiblePartners={session.accessiblePartners || []}
      ranks={ranks}
      canExport={hasPermission(session, "report:export")}
      canManagePresets={hasPermission(session, "report:manage_presets")}
    />
  );
}

