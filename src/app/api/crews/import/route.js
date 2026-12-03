import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { logAudit, requirePermissionApi } from "@/lib/rbac";
import { normalizeIndonesianPhone } from "@/lib/submission-helpers";
import { generateNextCrewCode } from "@/lib/verifications";

const VALID_STATUSES = new Set(["STANDBY", "ASSIGNED", "ONBOARD", "INACTIVE"]);

function parseCsvRows(csvText) {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const splitLine = (line) =>
    line.split(",").map((cell) => cell.trim().replace(/^"|"$/g, ""));

  const headers = splitLine(lines[0]).map((h) => h.toLowerCase());
  return lines.slice(1).map((line) => {
    const vals = splitLine(line);
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = vals[i] || "";
    });
    return obj;
  });
}

export async function GET() {
  const { error } = await requirePermissionApi("crew:view");
  if (error) return error;

  const csvTemplate = [
    "full_name,phone,email,rank_code,passport_no,seaman_book_no,operational_status",
    "Budi Santoso,081234567890,budi@pelaut.id,AB,C1234567,F123456,STANDBY",
    "Andi Wijaya,081398765432,andi@pelaut.id,CO,D7654321,G654321,STANDBY"
  ].join("\n");

  return new NextResponse(csvTemplate, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="template-import-crew.csv"'
    }
  });
}

export async function POST(request) {
  const { error, session } = await requirePermissionApi("crew:import");
  if (error) return error;

  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!file || typeof file.arrayBuffer !== "function") {
      return NextResponse.json({ error: "File Excel (.xlsx) atau CSV wajib diunggah." }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const filename = String(file.name || "").toLowerCase();

    let rows = [];
    if (filename.endsWith(".csv")) {
      rows = parseCsvRows(buffer.toString("utf8"));
    } else {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(buffer);
      const sheet = workbook.worksheets[0];
      if (!sheet) {
        return NextResponse.json({ error: "Worksheet Excel kosong." }, { status: 400 });
      }
      const headers = [];
      sheet.getRow(1).eachCell((cell, colNumber) => {
        headers[colNumber] = String(cell.value || "").trim().toLowerCase();
      });
      sheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;
        const obj = {};
        row.eachCell((cell, colNumber) => {
          const key = headers[colNumber];
          if (key) obj[key] = String(cell.value?.text || cell.value || "").trim();
        });
        if (Object.values(obj).some(Boolean)) rows.push(obj);
      });
    }

    if (rows.length === 0) {
      return NextResponse.json({ error: "Tidak ada baris data yang dapat diimpor." }, { status: 400 });
    }

    const ranks = await prisma.rank.findMany({
      where: { tenantId: session.tenantId },
      select: { id: true, code: true }
    });
    const rankByCode = new Map(ranks.map((r) => [r.code.toUpperCase(), r.id]));

    let importedCount = 0;
    const skipped = [];

    await prisma.$transaction(async (tx) => {
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const fullName = String(r.full_name || r.nama || "").trim();
        const phone = normalizeIndonesianPhone(r.phone || r.no_hp || r.hp);
        if (!fullName || !phone) {
          skipped.push(`Baris ${i + 2}: Nama atau No. HP kosong`);
          continue;
        }

        const rankCode = String(r.rank_code || r.rank || "").trim().toUpperCase();
        const currentRankId = rankByCode.get(rankCode) || null;
        const statusRaw = String(r.operational_status || r.status || "STANDBY")
          .trim()
          .toUpperCase();
        const operationalStatus = VALID_STATUSES.has(statusRaw) ? statusRaw : "STANDBY";

        const crewCode = await generateNextCrewCode(tx, session.tenantId);
        await tx.crewProfile.create({
          data: {
            tenantId: session.tenantId,
            crewCode,
            fullName,
            phone,
            email: r.email ? String(r.email).trim().toLowerCase() : null,
            currentRankId,
            passportNo: r.passport_no ? String(r.passport_no).trim().toUpperCase() : null,
            seamanBookNo: r.seaman_book_no ? String(r.seaman_book_no).trim().toUpperCase() : null,
            operationalStatus
          }
        });
        importedCount += 1;
      }
    });

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "CREWS_IMPORTED",
      entityType: "CrewProfile",
      metadata: { importedCount, skippedCount: skipped.length }
    });

    return NextResponse.json({ ok: true, importedCount, skipped });
  } catch (err) {
    console.error("Import crews error:", err);
    return NextResponse.json(
      { error: "Gagal memproses file import. Pastikan format .xlsx atau .csv sesuai template." },
      { status: 500 }
    );
  }
}

