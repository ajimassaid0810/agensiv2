import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { logAudit, requirePermissionApi } from "@/lib/rbac";
import {
  fetchReportDataset,
  generateCsvBuffer,
  generateExcelBuffer,
  generateReportPdfBuffer,
  REPORT_TYPES,
  resolveSelectedColumns
} from "@/lib/reports";
import { saveUploadedFile } from "@/lib/storage";

export async function POST(request) {
  const { error, session } = await requirePermissionApi("report:export");
  if (error) return error;

  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const reportType = String(body?.reportType || "CREW_LIST");
    const format = ["XLSX", "CSV", "PDF"].includes(String(body?.format || "").toUpperCase())
      ? String(body.format).toUpperCase()
      : "XLSX";
    const filters = typeof body?.filters === "object" && body.filters ? body.filters : {};
    const selectedColumnKeys = Array.isArray(body?.selectedColumns) ? body.selectedColumns : [];

    const dataset = await fetchReportDataset({ session, reportType, filters });
    if (dataset.errorStatus) {
      return NextResponse.json({ error: dataset.errorMsg }, { status: dataset.errorStatus });
    }

    const columns = resolveSelectedColumns(dataset.availableColumns, selectedColumnKeys);
    const meta = REPORT_TYPES.find((r) => r.key === dataset.reportType);
    const title = meta?.label || dataset.reportType;

    const appName = session.tenant?.settings?.appName || session.tenant?.name || "CMS Crewing";
    const tenantName = session.tenant?.name || "Crewing Agency";
    const primaryColor = session.tenant?.settings?.primaryColor || "#0F4C81";
    const partnerLabel = filters?.principalId
      ? session.accessiblePartners?.find((p) => p.id === filters.principalId)?.name ||
        "Partner Terpilih"
      : session.activePartner?.name ||
        `Semua Partner (${session.accessiblePartners?.length || 0})`;

    let buffer;
    let ext;
    let contentType;

    if (format === "PDF") {
      buffer = await generateReportPdfBuffer({
        rows: dataset.rows,
        columns,
        title,
        tenantName,
        appName,
        primaryColor,
        partnerLabel
      });
      ext = "pdf";
      contentType = "application/pdf";
    } else if (format === "CSV") {
      buffer = generateCsvBuffer({ rows: dataset.rows, columns });
      ext = "csv";
      contentType = "text/csv; charset=utf-8";
    } else {
      buffer = await generateExcelBuffer({
        rows: dataset.rows,
        columns,
        title,
        tenantName,
        appName,
        primaryColor,
        partnerLabel
      });
      ext = "xlsx";
      contentType =
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    }

    const dateTag = new Date().toISOString().slice(0, 10);
    const fileName = `${dataset.reportType.toLowerCase()}-${dateTag}.${ext}`;
    const storageKey = await saveUploadedFile({
      buffer,
      tenantId: session.tenantId,
      submissionId: "exports",
      ext
    });

    const job = await prisma.exportJob.create({
      data: {
        tenantId: session.tenantId,
        requestedByUserId: session.user.id,
        reportType: dataset.reportType,
        format,
        filtersJson: JSON.stringify(filters),
        selectedColumnsJson: JSON.stringify(columns.map((c) => c.key)),
        fileStorageKey: storageKey,
        fileName,
        rowCount: dataset.rows.length,
        status: "READY"
      }
    });

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "REPORT_EXPORTED",
      entityType: "ExportJob",
      entityId: job.id,
      metadata: {
        reportType: dataset.reportType,
        format,
        rowCount: dataset.rows.length
      }
    });

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "X-Export-Job-Id": job.id
      }
    });
  } catch (err) {
    console.error("Export report error:", err);
    return NextResponse.json({ error: "Gagal mengekspor laporan." }, { status: 500 });
  }
}

