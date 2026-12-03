import { BRAND } from "@/lib/brand";
import { NextResponse } from "next/server";
import PDFDocument from "pdfkit";
import { getCrewDatabase, getServiceHistory } from "@/lib/crew-management";
import {
  CREW_DB_COLUMNS,
  SERVICE_COLUMNS,
  filterCrewDatabase,
  filterServiceHistory,
  sortRows,
  toExportRows
} from "@/lib/crew-management-filters";
import { hasPermission, logAudit, requirePermissionApi } from "@/lib/rbac";
import { generateExcelBuffer } from "@/lib/reports";

const DATASETS = {
  database: {
    title: "Crew Database",
    columns: CREW_DB_COLUMNS,
    load: (session) => getCrewDatabase(session),
    filter: filterCrewDatabase,
    filterKeys: ["q", "rank", "nationality", "status", "vessel"],
    defaultSort: { key: "crewCode", dir: "asc" }
  },
  service: {
    title: "Service History",
    columns: SERVICE_COLUMNS,
    load: (session) => getServiceHistory(session),
    filter: filterServiceHistory,
    filterKeys: ["q", "crewId", "vessel", "position", "status"],
    defaultSort: { key: "signOnDate", dir: "desc" }
  }
};

/** Landscape PDF table that fits every column (A3 when the table is wide). */
function renderPdf({ title, subtitle, columns, rows }) {
  return new Promise((resolve, reject) => {
    const size = columns.length > 12 ? "A3" : "A4";
    const doc = new PDFDocument({ size, layout: "landscape", margin: 28, bufferPages: true });
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const left = 28;
    const width = doc.page.width - 56;
    // Narrow "No." column, the rest share the remaining width
    const noWidth = 26;
    const colWidth = (width - noWidth) / (columns.length - 1);
    const xOf = (i) => (i === 0 ? left : left + noWidth + (i - 1) * colWidth);
    const wOf = (i) => (i === 0 ? noWidth : colWidth);

    function header() {
      doc.rect(left, 22, width, 3).fill("#17803A");
      doc.fillColor("#17243A").font("Helvetica-Bold").fontSize(12).text(title, left, 32, { width });
      doc.fillColor("#64748B").font("Helvetica").fontSize(8).text(subtitle, left, 48, { width });
      const y = 66;
      doc.rect(left, y, width, 18).fill("#0B5A33");
      doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(7);
      columns.forEach((c, i) => doc.text(c.label, xOf(i) + 3, y + 5, { width: wOf(i) - 6, height: 10, ellipsis: true }));
      doc.y = y + 20;
    }

    header();
    if (rows.length === 0) {
      doc.fillColor("#64748B").font("Helvetica").fontSize(9).text("No records.", left, doc.y + 6);
    }
    rows.forEach((r, idx) => {
      if (doc.y > doc.page.height - 44) {
        doc.addPage({ size, layout: "landscape", margin: 28 });
        header();
      }
      const y = doc.y;
      if (idx % 2 === 1) doc.rect(left, y, width, 16).fill("#F4F7F5");
      doc.fillColor("#17243A").font("Helvetica").fontSize(7);
      columns.forEach((c, i) =>
        doc.text(String(r[c.key] ?? ""), xOf(i) + 3, y + 4, { width: wOf(i) - 6, height: 10, ellipsis: true })
      );
      doc.y = y + 16;
    });

    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i += 1) {
      doc.switchToPage(i);
      doc.fillColor("#94A3B8").fontSize(7).text(`Page ${i + 1} of ${range.count}`, left, doc.page.height - 22, {
        width,
        align: "right",
        lineBreak: false
      });
    }
    doc.end();
  });
}

export async function GET(request) {
  const { error, session } = await requirePermissionApi("crew:view");
  if (error) return error;
  if (!hasPermission(session, "report:export")) {
    return NextResponse.json({ error: "Permission required: report:export" }, { status: 403 });
  }
  if (!session.tenantId || !session.activePartnerId) {
    return NextResponse.json({ error: "Open a Ship Owner workspace first." }, { status: 400 });
  }

  const params = new URL(request.url).searchParams;
  const ds = DATASETS[params.get("dataset")];
  if (!ds) return NextResponse.json({ error: "Unknown dataset." }, { status: 400 });
  const format = params.get("format") === "pdf" ? "pdf" : "xlsx";

  const filters = Object.fromEntries(ds.filterKeys.map((k) => [k, params.get(k) || ""]));
  const sortKey = ds.columns.some((c) => c.key === params.get("sort")) ? params.get("sort") : ds.defaultSort.key;
  const sortDir = params.get("dir") === "desc" || params.get("dir") === "asc" ? params.get("dir") : ds.defaultSort.dir;

  const rows = sortRows(ds.filter(await ds.load(session), filters), sortKey, sortDir);
  const columns = [{ key: "no", label: "No." }, ...ds.columns.map(({ key, label }) => ({ key, label }))];
  const exportRows = toExportRows(rows, ds.columns);

  const ownerName = session.activePartner?.name || "All Ship Owners";
  const companyName = BRAND.name;
  const title = `${ownerName} — ${ds.title}`;
  const stamp = new Date().toISOString().slice(0, 10);
  const fileBase = `${ds.title.replace(/\s+/g, "-")}_${(session.activePartner?.code || "all").replace(/[^a-z0-9-]/gi, "")}_${stamp}`;

  let buffer;
  let contentType;
  if (format === "pdf") {
    buffer = await renderPdf({
      title,
      subtitle: `${companyName} · ${BRAND.appName} · Exported ${new Date().toLocaleString("en-GB")} · ${rows.length} records`,
      columns,
      rows: exportRows
    });
    contentType = "application/pdf";
  } else {
    buffer = await generateExcelBuffer({
      rows: exportRows,
      columns,
      title: ds.title,
      tenantName: companyName,
      appName: BRAND.appName,
      primaryColor: "#0B5A33",
      partnerLabel: ownerName
    });
    contentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  }

  await logAudit({
    tenantId: session.tenantId,
    actorUserId: session.user.id,
    action: "CREW_MANAGEMENT_EXPORTED",
    entityType: "Principal",
    entityId: session.activePartnerId,
    metadata: { dataset: params.get("dataset"), format, rows: rows.length, filters }
  });

  return new NextResponse(buffer, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${fileBase}.${format}"`,
      "Cache-Control": "no-store"
    }
  });
}
