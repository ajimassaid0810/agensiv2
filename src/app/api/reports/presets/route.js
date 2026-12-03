import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { logAudit, requirePermissionApi } from "@/lib/rbac";

export async function GET(request) {
  const { error, session } = await requirePermissionApi("report:view");
  if (error) return error;

  if (!session.tenantId) return NextResponse.json({ presets: [] });

  const { searchParams } = new URL(request.url);
  const reportType = searchParams.get("reportType");

  const presets = await prisma.reportPreset.findMany({
    where: {
      tenantId: session.tenantId,
      ...(reportType ? { reportType } : {})
    },
    orderBy: { createdAt: "desc" }
  });

  return NextResponse.json({ presets });
}

export async function POST(request) {
  const { error, session } = await requirePermissionApi("report:manage_presets");
  if (error) return error;

  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const name = String(body?.name || "").trim();
    const reportType = String(body?.reportType || "CREW_LIST");
    const selectedColumns = Array.isArray(body?.selectedColumns)
      ? body.selectedColumns.map(String)
      : [];
    const defaultFilters =
      typeof body?.defaultFilters === "object" && body.defaultFilters ? body.defaultFilters : {};

    if (!name) {
      return NextResponse.json({ error: "Nama preset laporan wajib diisi." }, { status: 400 });
    }

    const preset = await prisma.reportPreset.create({
      data: {
        tenantId: session.tenantId,
        name,
        reportType,
        selectedColumnsJson: JSON.stringify(selectedColumns),
        defaultFiltersJson: JSON.stringify(defaultFilters),
        createdByUserId: session.user.id
      }
    });

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "REPORT_PRESET_CREATED",
      entityType: "ReportPreset",
      entityId: preset.id,
      metadata: { name, reportType }
    });

    return NextResponse.json({ preset }, { status: 201 });
  } catch (err) {
    console.error("Create report preset error:", err);
    return NextResponse.json({ error: "Gagal menyimpan preset laporan." }, { status: 500 });
  }
}

