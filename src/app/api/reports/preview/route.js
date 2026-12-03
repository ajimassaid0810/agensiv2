import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requirePermissionApi } from "@/lib/rbac";
import { fetchReportDataset } from "@/lib/reports";

export async function GET(request) {
  const { error, session } = await requirePermissionApi("report:view");
  if (error) return error;

  if (!session.tenantId) {
    return NextResponse.json({
      availableColumns: [],
      rows: [],
      summary: {},
      presets: [],
      recentJobs: []
    });
  }

  const { searchParams } = new URL(request.url);
  const reportType = searchParams.get("reportType") || "CREW_LIST";
  const filters = {
    principalId: searchParams.get("principalId") || "",
    rankId: searchParams.get("rankId") || "",
    status: searchParams.get("status") || "",
    expiryBucket: searchParams.get("expiryBucket") || "ALL",
    dateFrom: searchParams.get("dateFrom") || "",
    dateTo: searchParams.get("dateTo") || "",
    search: searchParams.get("search") || ""
  };

  const [dataset, presets, recentJobs] = await Promise.all([
    fetchReportDataset({ session, reportType, filters }),
    prisma.reportPreset.findMany({
      where: { tenantId: session.tenantId, reportType },
      orderBy: { createdAt: "desc" }
    }),
    prisma.exportJob.findMany({
      where: { tenantId: session.tenantId },
      orderBy: { createdAt: "desc" },
      take: 15,
      include: {
        requestedBy: { select: { fullName: true } }
      }
    })
  ]);

  if (dataset.errorStatus) {
    return NextResponse.json({ error: dataset.errorMsg }, { status: dataset.errorStatus });
  }

  return NextResponse.json({
    ...dataset,
    presets,
    recentJobs
  });
}

