import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requirePermissionApi } from "@/lib/rbac";
import { readStoredFile } from "@/lib/storage";

const MIME_BY_FORMAT = {
  XLSX: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  CSV: "text/csv; charset=utf-8",
  PDF: "application/pdf"
};

export async function GET(_request, context) {
  const { error, session } = await requirePermissionApi("report:export");
  if (error) return error;

  const { jobId } = await context.params;
  const job = await prisma.exportJob.findFirst({
    where: { id: jobId, tenantId: session.tenantId }
  });

  if (!job || !job.fileStorageKey) {
    return NextResponse.json({ error: "Arsip export tidak ditemukan." }, { status: 404 });
  }

  try {
    const buffer = await readStoredFile(job.fileStorageKey);
    const contentType = MIME_BY_FORMAT[job.format] || "application/octet-stream";
    const fileName = job.fileName || `report-${job.id}.${job.format.toLowerCase()}`;

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${fileName}"`
      }
    });
  } catch {
    return NextResponse.json(
      { error: "File arsip export sudah tidak tersedia di disk." },
      { status: 404 }
    );
  }
}

