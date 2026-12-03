import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { parseCustomFieldsSchema } from "./customization";
import { prisma } from "./db";
import { daysUntilDate } from "./expiry";
import {
  buildAssignmentWhere,
  buildCrewWhere,
  canAccessPrincipal
} from "./partner-scope";

export const REPORT_TYPES = [
  {
    key: "CREW_LIST",
    label: "Laporan Status & Daftar Crew",
    description:
      "Daftar seluruh crew sesuai Business Partner aktif beserta rank, status operasional, kapal aktif, dan kolom custom klien."
  },
  {
    key: "EXPIRING_DOCS",
    label: "Laporan Monitoring Dokumen Expired",
    description:
      "Daftar sertifikat dan dokumen pelaut yang kedaluwarsa atau mendekati masa habis sesuai ambang Warning/Critical klien."
  },
  {
    key: "SIGNON_READINESS",
    label: "Laporan Kesiapan Sign-On & Gate",
    description:
      "Daftar rencana penempatan ke kapal beserta skor kesiapan, rincian dokumen yang kurang, dan status override."
  },
  {
    key: "CONTRACTS_HISTORY",
    label: "Laporan Riwayat Kontrak PKL / SEA",
    description:
      "Riwayat kontrak kerja laut terbit beserta nomor kontrak, komponen gaji, versi, dan status arsip bertanda tangan."
  },
  {
    key: "REGULATORY_PM59",
    label: "Laporan Penempatan Bulanan (Regulasi PM 59)",
    description:
      "Rekap penempatan pelaut dalam negeri dan luar negeri dalam format terstruktur untuk pelaporan regulasi."
  }
];

const BASE_COLUMNS = {
  CREW_LIST: [
    { key: "crewCode", label: "Kode Crew", defaultSelected: true },
    { key: "fullName", label: "Nama Lengkap", defaultSelected: true },
    { key: "rankName", label: "Rank", defaultSelected: true },
    { key: "operationalStatus", label: "Status", defaultSelected: true },
    { key: "partners", label: "Business Partner", defaultSelected: true },
    { key: "currentVessel", label: "Kapal Aktif / Rencana", defaultSelected: true },
    { key: "signOnDate", label: "Tgl Sign-On", defaultSelected: true },
    { key: "plannedSignOffDate", label: "Est. Sign-Off", defaultSelected: true },
    { key: "phone", label: "No. WhatsApp", defaultSelected: true },
    { key: "email", label: "Email", defaultSelected: false },
    { key: "passportNo", label: "No. Passport", defaultSelected: true },
    { key: "seamanBookNo", label: "No. Buku Pelaut", defaultSelected: true },
    { key: "activeDocsCount", label: "Jml Dokumen Aktif", defaultSelected: false },
    { key: "expiredDocsCount", label: "Dokumen Expired", defaultSelected: true },
    { key: "poolVisibility", label: "Visibilitas Pool", defaultSelected: false }
  ],
  EXPIRING_DOCS: [
    { key: "crewCode", label: "Kode Crew", defaultSelected: true },
    { key: "crewName", label: "Nama Crew", defaultSelected: true },
    { key: "rankName", label: "Rank", defaultSelected: true },
    { key: "operationalStatus", label: "Status Crew", defaultSelected: true },
    { key: "partners", label: "Business Partner", defaultSelected: true },
    { key: "documentName", label: "Nama Dokumen", defaultSelected: true },
    { key: "docNumber", label: "No. Sertifikat", defaultSelected: true },
    { key: "issueDate", label: "Tgl Terbit", defaultSelected: false },
    { key: "expiryDate", label: "Tgl Expired", defaultSelected: true },
    { key: "daysRemaining", label: "Sisa Hari", defaultSelected: true },
    { key: "expiryStatus", label: "Level Alert", defaultSelected: true },
    { key: "authenticityStatus", label: "Keaslian", defaultSelected: false },
    { key: "phone", label: "No. WhatsApp", defaultSelected: true }
  ],
  SIGNON_READINESS: [
    { key: "assignmentCode", label: "Kode Assignment", defaultSelected: true },
    { key: "crewCode", label: "Kode Crew", defaultSelected: true },
    { key: "crewName", label: "Nama Crew", defaultSelected: true },
    { key: "rankName", label: "Rank", defaultSelected: true },
    { key: "principalName", label: "Business Partner", defaultSelected: true },
    { key: "vesselName", label: "Kapal Tujuan", defaultSelected: true },
    { key: "vesselType", label: "Jenis Kapal", defaultSelected: false },
    { key: "plannedSignOnDate", label: "Rencana Sign-On", defaultSelected: true },
    { key: "durationMonths", label: "Durasi (Bln)", defaultSelected: false },
    { key: "readinessStatus", label: "Status Gate", defaultSelected: true },
    { key: "readinessScorePct", label: "Skor (%)", defaultSelected: true },
    { key: "missingDocsSummary", label: "Dokumen Kurang / Bermasalah", defaultSelected: true },
    { key: "status", label: "Status Penempatan", defaultSelected: true },
    { key: "overrideReason", label: "Alasan Override", defaultSelected: false }
  ],
  CONTRACTS_HISTORY: [
    { key: "contractNumber", label: "Nomor Kontrak", defaultSelected: true },
    { key: "version", label: "Versi", defaultSelected: true },
    { key: "assignmentCode", label: "Kode Assignment", defaultSelected: false },
    { key: "crewCode", label: "Kode Crew", defaultSelected: true },
    { key: "crewName", label: "Nama Crew", defaultSelected: true },
    { key: "rankName", label: "Rank", defaultSelected: true },
    { key: "principalName", label: "Business Partner", defaultSelected: true },
    { key: "vesselName", label: "Nama Kapal", defaultSelected: true },
    { key: "currency", label: "Mata Uang", defaultSelected: true },
    { key: "basicWage", label: "Gaji Pokok", defaultSelected: true },
    { key: "overtimeWage", label: "Overtime", defaultSelected: false },
    { key: "leavePayWage", label: "Leave Pay", defaultSelected: false },
    { key: "totalMonthlyWage", label: "Total / Bulan", defaultSelected: true },
    { key: "status", label: "Status Kontrak", defaultSelected: true },
    { key: "generatedAt", label: "Tgl Terbit", defaultSelected: true },
    { key: "hasSignedScan", label: "Scan TTD", defaultSelected: true }
  ],
  REGULATORY_PM59: [
    { key: "no", label: "No", defaultSelected: true },
    { key: "crewName", label: "Nama Pelaut", defaultSelected: true },
    { key: "crewCode", label: "Kode Pelaut", defaultSelected: false },
    { key: "passportNo", label: "No. Passport", defaultSelected: true },
    { key: "seamanBookNo", label: "No. Buku Pelaut", defaultSelected: true },
    { key: "rankName", label: "Jabatan / Rank", defaultSelected: true },
    { key: "department", label: "Departemen", defaultSelected: true },
    { key: "vesselName", label: "Nama Kapal", defaultSelected: true },
    { key: "imoNumber", label: "IMO", defaultSelected: true },
    { key: "vesselFlag", label: "Bendera", defaultSelected: true },
    { key: "vesselType", label: "Jenis Kapal", defaultSelected: false },
    { key: "principalName", label: "Principal / Perusahaan", defaultSelected: true },
    { key: "principalCountry", label: "Negara Principal", defaultSelected: true },
    { key: "placementScope", label: "Lingkup Penempatan", defaultSelected: true },
    { key: "embarkationPort", label: "Pelabuhan Naik", defaultSelected: false },
    { key: "actualOrPlannedSignOn", label: "Tgl Sign-On", defaultSelected: true },
    { key: "contractDurationMonths", label: "Durasi (Bln)", defaultSelected: true },
    { key: "assignmentStatus", label: "Status", defaultSelected: true }
  ]
};

function fmtDate(d) {
  if (!d) return "-";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "-";
  return dt.toISOString().slice(0, 10);
}

export function getAvailableColumns(reportType, customFieldsRaw) {
  const base = BASE_COLUMNS[reportType] || BASE_COLUMNS.CREW_LIST;
  if (reportType !== "CREW_LIST") return base;

  const customFields = parseCustomFieldsSchema(customFieldsRaw).filter(
    (cf) => cf.entity === "CREW"
  );
  const customCols = customFields.map((cf) => ({
    key: `custom:${cf.key}`,
    label: cf.label,
    defaultSelected: false
  }));
  return [...base, ...customCols];
}

function buildPartnerFilterOverride(session, requestedPrincipalId) {
  if (!requestedPrincipalId) return null;
  if (!canAccessPrincipal(session, requestedPrincipalId)) {
    return { forbidden: true };
  }
  return { principalId: requestedPrincipalId };
}

function buildDateRangeFilter(dateFrom, dateTo, fieldName) {
  const cond = {};
  if (dateFrom) {
    const start = new Date(dateFrom);
    if (!Number.isNaN(start.getTime())) cond.gte = start;
  }
  if (dateTo) {
    const end = new Date(dateTo);
    if (!Number.isNaN(end.getTime())) {
      end.setHours(23, 59, 59, 999);
      cond.lte = end;
    }
  }
  return Object.keys(cond).length > 0 ? { [fieldName]: cond } : {};
}

export async function fetchReportDataset({ session, reportType, filters = {} }) {
  const safeType = BASE_COLUMNS[reportType] ? reportType : "CREW_LIST";
  const availableColumns = getAvailableColumns(
    safeType,
    session.tenant?.settings?.customFieldsSchema
  );

  if (!session?.tenantId) {
    return { reportType: safeType, availableColumns, rows: [], summary: {} };
  }

  const tenantId = session.tenantId;
  const principalId = filters?.principalId ? String(filters.principalId) : "";
  const rankId = filters?.rankId ? String(filters.rankId) : "";
  const status = filters?.status ? String(filters.status) : "";
  const expiryBucket = filters?.expiryBucket ? String(filters.expiryBucket) : "ALL";
  const search = String(filters?.search || "").trim();
  const dateFrom = filters?.dateFrom || "";
  const dateTo = filters?.dateTo || "";

  const partnerOverride = buildPartnerFilterOverride(session, principalId);
  if (partnerOverride?.forbidden) {
    return { errorStatus: 403, errorMsg: "Anda tidak memiliki akses ke Business Partner tersebut." };
  }

  const partnerScopeCrew = partnerIdFilterOrScope(session, principalId, "crew");
  const partnerScopeAssign = partnerIdFilterOrScope(session, principalId, "assignment");

  if (safeType === "CREW_LIST") {
    const crews = await prisma.crewProfile.findMany({
      where: {
        AND: [
          { tenantId },
          partnerScopeCrew,
          ...(rankId ? [{ currentRankId: rankId }] : []),
          ...(status ? [{ operationalStatus: status }] : []),
          ...(search
            ? [
                {
                  OR: [
                    { fullName: { contains: search } },
                    { crewCode: { contains: search } },
                    { phone: { contains: search } },
                    { passportNo: { contains: search } }
                  ]
                }
              ]
            : [])
        ]
      },
      orderBy: [{ operationalStatus: "asc" }, { fullName: "asc" }],
      include: {
        currentRank: { select: { code: true, name: true } },
        partnerLinks: {
          include: { principal: { select: { name: true } } }
        },
        documents: {
          where: { isCurrent: true },
          select: { expiryStatus: true }
        },
        assignments: {
          where: { status: { in: ["ONBOARD", "READY_TO_SIGN_ON", "PLANNED"] } },
          orderBy: { plannedSignOnDate: "desc" },
          take: 1,
          include: { vessel: { select: { name: true } } }
        }
      }
    });

    const rows = crews.map((c) => {
      const latestAssign = c.assignments[0] || null;
      let customObj = {};
      try {
        customObj = JSON.parse(c.customData || "{}");
      } catch {}

      const row = {
        crewCode: c.crewCode,
        fullName: c.fullName,
        rankName: c.currentRank ? `${c.currentRank.name} (${c.currentRank.code})` : "-",
        operationalStatus: c.operationalStatus,
        partners: c.partnerLinks.map((l) => l.principal?.name).filter(Boolean).join(", ") || "Agency Pool",
        currentVessel: latestAssign?.vessel?.name || "-",
        signOnDate: fmtDate(latestAssign?.actualSignOnDate || latestAssign?.plannedSignOnDate),
        plannedSignOffDate: fmtDate(latestAssign?.plannedSignOffDate),
        phone: c.phone,
        email: c.email || "-",
        passportNo: c.passportNo || "-",
        seamanBookNo: c.seamanBookNo || "-",
        activeDocsCount: c.documents.length,
        expiredDocsCount: c.documents.filter((d) => d.expiryStatus === "EXPIRED").length,
        poolVisibility: c.poolVisibility
      };

      for (const col of availableColumns) {
        if (col.key.startsWith("custom:")) {
          const cfKey = col.key.slice(7);
          const val = customObj?.[cfKey];
          row[col.key] = val !== undefined && val !== "" ? String(val) : "-";
        }
      }
      return row;
    });

    return {
      reportType: safeType,
      availableColumns,
      rows,
      summary: {
        totalRows: rows.length,
        onboardCount: rows.filter((r) => r.operationalStatus === "ONBOARD").length,
        standbyCount: rows.filter((r) => r.operationalStatus === "STANDBY").length
      }
    };
  }

  if (safeType === "EXPIRING_DOCS") {
    const docs = await prisma.crewDocument.findMany({
      where: {
        AND: [
          { tenantId, isCurrent: true, expiryDate: { not: null } },
          { crew: partnerScopeCrew },
          ...(rankId ? [{ crew: { currentRankId: rankId } }] : []),
          ...(status ? [{ crew: { operationalStatus: status } }] : []),
          ...(search
            ? [
                {
                  OR: [
                    { docNumber: { contains: search } },
                    { crew: { fullName: { contains: search } } },
                    { documentType: { name: { contains: search } } }
                  ]
                }
              ]
            : [])
        ]
      },
      orderBy: { expiryDate: "asc" },
      include: {
        documentType: { select: { name: true, code: true } },
        crew: {
          select: {
            crewCode: true,
            fullName: true,
            phone: true,
            operationalStatus: true,
            currentRank: { select: { code: true, name: true } },
            partnerLinks: { include: { principal: { select: { name: true } } } }
          }
        }
      }
    });

    const now = new Date();
    const warningDays = session.tenant?.settings?.expiryWarningDays ?? 90;
    const criticalDays = session.tenant?.settings?.expiryCriticalDays ?? 30;

    const rows = docs
      .map((d) => {
        const daysRemaining = daysUntilDate(d.expiryDate, now);
        const computedStatus =
          daysRemaining <= 0
            ? "EXPIRED"
            : daysRemaining <= criticalDays
              ? "CRITICAL"
              : daysRemaining <= warningDays
                ? "WARNING"
                : "SAFE";
        return {
          crewCode: d.crew.crewCode,
          crewName: d.crew.fullName,
          rankName: d.crew.currentRank ? `${d.crew.currentRank.name} (${d.crew.currentRank.code})` : "-",
          operationalStatus: d.crew.operationalStatus,
          partners:
            d.crew.partnerLinks.map((l) => l.principal?.name).filter(Boolean).join(", ") || "Pool",
          documentName: d.documentType.name,
          docNumber: d.docNumber || "-",
          issueDate: fmtDate(d.issueDate),
          expiryDate: fmtDate(d.expiryDate),
          daysRemaining: daysRemaining ?? "-",
          expiryStatus: computedStatus,
          authenticityStatus: d.authenticityStatus,
          phone: d.crew.phone
        };
      })
      .filter((row) => {
        if (expiryBucket === "EXPIRED") return row.expiryStatus === "EXPIRED";
        if (expiryBucket === "CRITICAL")
          return ["EXPIRED", "CRITICAL"].includes(row.expiryStatus);
        if (expiryBucket === "WARNING")
          return ["EXPIRED", "CRITICAL", "WARNING"].includes(row.expiryStatus);
        // Default "ALL" includes expired + warning/critical up to warningDays
        return ["EXPIRED", "CRITICAL", "WARNING"].includes(row.expiryStatus);
      });

    return {
      reportType: safeType,
      availableColumns,
      rows,
      summary: {
        totalRows: rows.length,
        expiredCount: rows.filter((r) => r.expiryStatus === "EXPIRED").length,
        criticalCount: rows.filter((r) => r.expiryStatus === "CRITICAL").length
      }
    };
  }

  if (safeType === "SIGNON_READINESS") {
    const assigns = await prisma.assignment.findMany({
      where: {
        AND: [
          { tenantId },
          partnerScopeAssign,
          ...(rankId ? [{ rankId }] : []),
          ...(status ? [{ status }] : []),
          buildDateRangeFilter(dateFrom, dateTo, "plannedSignOnDate"),
          ...(search
            ? [
                {
                  OR: [
                    { assignmentCode: { contains: search } },
                    { crew: { fullName: { contains: search } } },
                    { vessel: { name: { contains: search } } }
                  ]
                }
              ]
            : [])
        ]
      },
      orderBy: [{ plannedSignOnDate: "asc" }],
      include: {
        crew: { select: { crewCode: true, fullName: true } },
        rank: { select: { code: true, name: true } },
        vessel: {
          select: {
            name: true,
            vesselType: true,
            principal: { select: { name: true } }
          }
        }
      }
    });

    const rows = assigns.map((a) => {
      let missingNames = [];
      try {
        const snap = JSON.parse(a.readinessSnapshotJson || "[]");
        missingNames = snap
          .filter((item) => item.status !== "VALID")
          .map((item) => `${item.documentName || item.code} (${item.status})`);
      } catch {}

      return {
        assignmentCode: a.assignmentCode,
        crewCode: a.crew.crewCode,
        crewName: a.crew.fullName,
        rankName: `${a.rank.name} (${a.rank.code})`,
        principalName: a.vessel.principal.name,
        vesselName: a.vessel.name,
        vesselType: a.vessel.vesselType,
        plannedSignOnDate: fmtDate(a.plannedSignOnDate),
        durationMonths: a.contractDurationMonths,
        readinessStatus: a.readinessStatus,
        readinessScorePct: `${a.readinessScorePct}%`,
        missingDocsSummary: missingNames.length > 0 ? missingNames.join("; ") : "Lengkap",
        status: a.status,
        overrideReason: a.overrideReason || "-"
      };
    });

    return {
      reportType: safeType,
      availableColumns,
      rows,
      summary: {
        totalRows: rows.length,
        readyCount: rows.filter((r) => ["READY", "OVERRIDDEN"].includes(r.readinessStatus)).length,
        incompleteCount: rows.filter((r) => r.readinessStatus === "INCOMPLETE").length
      }
    };
  }

  if (safeType === "CONTRACTS_HISTORY") {
    const contracts = await prisma.generatedContract.findMany({
      where: {
        AND: [
          { tenantId },
          ...(Object.keys(partnerScopeAssign).length > 0 ? [{ assignment: partnerScopeAssign }] : []),
          ...(rankId ? [{ assignment: { rankId } }] : []),
          ...(status ? [{ status }] : []),
          buildDateRangeFilter(dateFrom, dateTo, "generatedAt"),
          ...(search
            ? [
                {
                  OR: [
                    { contractNumber: { contains: search } },
                    { assignment: { crew: { fullName: { contains: search } } } },
                    { assignment: { vessel: { name: { contains: search } } } }
                  ]
                }
              ]
            : [])
        ]
      },
      orderBy: { generatedAt: "desc" },
      include: {
        assignment: {
          include: {
            crew: { select: { crewCode: true, fullName: true } },
            rank: { select: { code: true, name: true } },
            vessel: {
              select: { name: true, principal: { select: { name: true } } }
            }
          }
        }
      }
    });

    const rows = contracts.map((c) => {
      let wage = {};
      try {
        wage = JSON.parse(c.wagePayloadJson || "{}");
      } catch {}

      return {
        contractNumber: c.contractNumber,
        version: `v${c.version}`,
        assignmentCode: c.assignment.assignmentCode,
        crewCode: c.assignment.crew.crewCode,
        crewName: c.assignment.crew.fullName,
        rankName: `${c.assignment.rank.name} (${c.assignment.rank.code})`,
        principalName: c.assignment.vessel.principal.name,
        vesselName: c.assignment.vessel.name,
        currency: wage.currency || "USD",
        basicWage: wage.basic ?? 0,
        overtimeWage: wage.overtime ?? 0,
        leavePayWage: wage.leavePay ?? 0,
        totalMonthlyWage: wage.totalMonthly ?? 0,
        status: c.status,
        generatedAt: fmtDate(c.generatedAt),
        hasSignedScan: c.signedPdfStorageKey ? "Sudah Upload" : "Belum"
      };
    });

    return {
      reportType: safeType,
      availableColumns,
      rows,
      summary: {
        totalRows: rows.length,
        signedCount: rows.filter((r) => r.hasSignedScan === "Sudah Upload").length
      }
    };
  }

  // REGULATORY_PM59
  const placements = await prisma.assignment.findMany({
    where: {
      AND: [
        { tenantId },
        partnerScopeAssign,
        ...(rankId ? [{ rankId }] : []),
        ...(status
          ? [{ status }]
          : [{ status: { in: ["PLANNED", "READY_TO_SIGN_ON", "ONBOARD", "COMPLETED"] } }]),
        buildDateRangeFilter(dateFrom, dateTo, "plannedSignOnDate"),
        ...(search
          ? [
              {
                OR: [
                  { crew: { fullName: { contains: search } } },
                  { vessel: { name: { contains: search } } },
                  { vessel: { principal: { name: { contains: search } } } }
                ]
              }
            ]
          : [])
      ]
    },
    orderBy: [{ actualSignOnDate: "desc" }, { plannedSignOnDate: "desc" }],
    include: {
      crew: {
        select: { crewCode: true, fullName: true, passportNo: true, seamanBookNo: true }
      },
      rank: { select: { code: true, name: true, department: true } },
      vessel: {
        select: {
          name: true,
          imoNumber: true,
          flag: true,
          vesselType: true,
          principal: { select: { name: true, country: true } }
        }
      }
    }
  });

  const rows = placements.map((a, idx) => {
    const isDomestic =
      String(a.vessel.principal.country || "").toLowerCase() === "indonesia" &&
      String(a.vessel.flag || "").toLowerCase() === "indonesia";

    return {
      no: idx + 1,
      crewName: a.crew.fullName,
      crewCode: a.crew.crewCode,
      passportNo: a.crew.passportNo || "-",
      seamanBookNo: a.crew.seamanBookNo || "-",
      rankName: `${a.rank.name} (${a.rank.code})`,
      department: a.rank.department,
      vesselName: a.vessel.name,
      imoNumber: a.vessel.imoNumber || "-",
      vesselFlag: a.vessel.flag || "-",
      vesselType: a.vessel.vesselType,
      principalName: a.vessel.principal.name,
      principalCountry: a.vessel.principal.country,
      placementScope: isDomestic ? "Dalam Negeri" : "Luar Negeri",
      embarkationPort: a.embarkationPort || "-",
      actualOrPlannedSignOn: fmtDate(a.actualSignOnDate || a.plannedSignOnDate),
      contractDurationMonths: a.contractDurationMonths,
      assignmentStatus: a.status
    };
  });

  return {
    reportType: safeType,
    availableColumns,
    rows,
    summary: {
      totalRows: rows.length,
      domesticCount: rows.filter((r) => r.placementScope === "Dalam Negeri").length,
      overseasCount: rows.filter((r) => r.placementScope === "Luar Negeri").length
    }
  };
}

function partnerIdFilterOrScope(session, principalId, entity) {
  if (principalId) {
    if (entity === "assignment") {
      return { vessel: { principalId } };
    }
    return {
      OR: [
        { partnerLinks: { some: { principalId } } },
        { assignments: { some: { vessel: { principalId } } } }
      ]
    };
  }
  return entity === "assignment" ? buildAssignmentWhere(session) : buildCrewWhere(session);
}

export function resolveSelectedColumns(availableColumns, selectedKeys) {
  if (!Array.isArray(selectedKeys) || selectedKeys.length === 0) {
    const defaults = availableColumns.filter((c) => c.defaultSelected);
    return defaults.length > 0 ? defaults : availableColumns;
  }
  const allowedMap = new Map(availableColumns.map((c) => [c.key, c]));
  const picked = [];
  for (const key of selectedKeys) {
    if (allowedMap.has(key)) picked.push(allowedMap.get(key));
  }
  return picked.length > 0 ? picked : availableColumns.slice(0, 6);
}

function hexToArgb(hex, fallback = "FF0F4C81") {
  const clean = String(hex || "").replace("#", "").trim().toUpperCase();
  if (/^[0-9A-F]{6}$/.test(clean)) return `FF${clean}`;
  return fallback;
}

export async function generateExcelBuffer({
  rows,
  columns,
  title,
  tenantName,
  appName,
  primaryColor,
  partnerLabel
}) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = appName || tenantName || "CMS Crewing 1 Pintu";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Laporan");
  const headerArgb = hexToArgb(primaryColor);
  const colCount = Math.max(1, columns.length);

  // Company letterhead rows
  sheet.mergeCells(1, 1, 1, colCount);
  const row1 = sheet.getCell(1, 1);
  row1.value = `${appName || tenantName} — ${title}`;
  row1.font = { bold: true, size: 13, color: { argb: "FFFFFFFF" } };
  row1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: headerArgb } };
  row1.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  sheet.getRow(1).height = 26;

  sheet.mergeCells(2, 1, 2, colCount);
  const row2 = sheet.getCell(2, 1);
  row2.value = `Perusahaan: ${tenantName} | Cakupan Partner: ${partnerLabel} | Diekspor: ${new Date().toLocaleString("id-ID")} | Total Baris: ${rows.length}`;
  row2.font = { size: 9.5, italic: true, color: { argb: "FF475569" } };
  row2.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
  sheet.getRow(2).height = 20;

  // Column header row (row 4)
  const headerRow = sheet.getRow(4);
  columns.forEach((col, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = col.label;
    cell.font = { bold: true, size: 10, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } };
    cell.alignment = { vertical: "middle", horizontal: "left" };
    cell.border = {
      top: { style: "thin", color: { argb: "FFCBD5E1" } },
      bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
      left: { style: "thin", color: { argb: "FFCBD5E1" } },
      right: { style: "thin", color: { argb: "FFCBD5E1" } }
    };
  });
  headerRow.height = 22;

  // Data rows
  rows.forEach((r, idx) => {
    const dataRow = sheet.getRow(5 + idx);
    columns.forEach((col, cIdx) => {
      const val = r[col.key] ?? "-";
      const cell = dataRow.getCell(cIdx + 1);
      cell.value = val;
      cell.font = { size: 9.5, color: { argb: "FF0F172A" } };
      cell.border = {
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        left: { style: "thin", color: { argb: "FFE2E8F0" } },
        right: { style: "thin", color: { argb: "FFE2E8F0" } }
      };

      const upper = String(val).toUpperCase();
      if (upper === "EXPIRED" || upper === "INCOMPLETE" || upper === "REJECTED") {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEE2E2" } };
        cell.font = { size: 9.5, bold: true, color: { argb: "FFB91C1C" } };
      } else if (upper === "CRITICAL" || upper === "WARNING") {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF3C7" } };
        cell.font = { size: 9.5, bold: true, color: { argb: "FF92400E" } };
      } else if (idx % 2 === 1) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      }
    });
  });

  // Auto-fit column widths based on headers and content
  columns.forEach((col, i) => {
    let maxLen = String(col.label).length;
    for (const r of rows.slice(0, 200)) {
      const len = String(r[col.key] ?? "").length;
      if (len > maxLen) maxLen = len;
    }
    sheet.getColumn(i + 1).width = Math.min(48, Math.max(12, maxLen + 4));
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export function generateCsvBuffer({ rows, columns }) {
  const escapeCsv = (val) => {
    const str = String(val ?? "");
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const headerLine = columns.map((c) => escapeCsv(c.label)).join(",");
  const dataLines = rows.map((r) => columns.map((c) => escapeCsv(r[c.key] ?? "-")).join(","));
  return Buffer.from(`\uFEFF${[headerLine, ...dataLines].join("\r\n")}`, "utf8");
}

export function generateReportPdfBuffer({
  rows,
  columns,
  title,
  tenantName,
  appName,
  primaryColor = "#0F4C81",
  partnerLabel
}) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      layout: "landscape",
      margin: 32,
      bufferPages: true
    });
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth = doc.page.width - 64;
    const pdfCols = columns.slice(0, 12); // Cap at 12 columns to remain readable on landscape A4
    const colWidth = pageWidth / Math.max(1, pdfCols.length);

    function drawHeader() {
      doc.rect(32, 26, pageWidth, 4).fill(primaryColor);
      doc.fillColor("#0F172A").font("Helvetica-Bold").fontSize(12).text(
        `${appName || tenantName} — ${title}`,
        32,
        36,
        { width: pageWidth }
      );
      doc.fillColor("#64748B").font("Helvetica").fontSize(8).text(
        `Perusahaan: ${tenantName} | Partner: ${partnerLabel} | Dicetak: ${new Date().toLocaleString("id-ID")} | Total Data: ${rows.length}`,
        32,
        52,
        { width: pageWidth }
      );
      doc.y = 70;

      // Table Header
      const headerY = doc.y;
      doc.rect(32, headerY, pageWidth, 20).fill("#1E293B");
      doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(7.5);
      pdfCols.forEach((col, i) => {
        doc.text(col.label, 35 + i * colWidth, headerY + 5, {
          width: colWidth - 6,
          height: 12,
          ellipsis: true
        });
      });
      doc.y = headerY + 22;
    }

    drawHeader();

    rows.forEach((r, idx) => {
      if (doc.y > doc.page.height - 55) {
        doc.addPage({ size: "A4", layout: "landscape", margin: 32 });
        drawHeader();
      }
      const rowY = doc.y;
      const rowHeight = 18;
      if (idx % 2 === 1) {
        doc.rect(32, rowY, pageWidth, rowHeight).fill("#F8FAFC");
      }
      doc.fillColor("#0F172A").font("Helvetica").fontSize(7.5);
      pdfCols.forEach((col, i) => {
        const val = String(r[col.key] ?? "-");
        doc.text(val, 35 + i * colWidth, rowY + 4, {
          width: colWidth - 6,
          height: 12,
          ellipsis: true
        });
      });
      doc
        .moveTo(32, rowY + rowHeight)
        .lineTo(32 + pageWidth, rowY + rowHeight)
        .strokeColor("#E2E8F0")
        .lineWidth(0.5)
        .stroke();
      doc.y = rowY + rowHeight;
    });

    const pageCount = doc.bufferedPageRange().count;
    for (let i = 0; i < pageCount; i++) {
      doc.switchToPage(i);
      doc.fillColor("#94A3B8").font("Helvetica").fontSize(7.5).text(
        `Halaman ${i + 1} dari ${pageCount}`,
        32,
        doc.page.height - 24,
        { align: "right", width: pageWidth }
      );
    }

    doc.end();
  });
}

