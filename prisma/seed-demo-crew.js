/**
 * Demo crew + documents seeder.
 *
 * Creates sample crew members (tenant "maritim") complete with their documents,
 * covering every expiry status (SAFE / WARNING / CRITICAL / EXPIRED / NO_EXPIRY),
 * plus partner links, family contacts and sea-service history.
 *
 * Every document gets a small placeholder PDF in storage/uploads so the preview works.
 * Idempotent: re-running it recreates the documents of the demo crew (code DEMO-xxx).
 *
 * Run: npm run db:seed:demo   (run `npm run db:seed` first)
 */
const fs = require("node:fs");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();
const TENANT_CODE = "maritim";
const UPLOAD_ROOT = path.resolve(__dirname, "..", "storage", "uploads");
const DAY = 24 * 60 * 60 * 1000;

// Documents per department (DocumentType.code). Every crew member gets IDENTITY + MEDICAL.
const BASE_DOCS = ["PASSPORT", "SEAMAN_BOOK", "KTP", "NPWP", "BST", "SAT", "MCU", "YELLOW_FEVER"];
const DOCS_BY_RANK = {
  MASTER: ["COC", "ENDORSEMENT", "AFF", "SCRB", "MFA", "MC", "SDSD", "VISA"],
  CO: ["COC", "ENDORSEMENT", "AFF", "SCRB", "MFA", "MC", "SDSD", "BOCT", "AOT", "VISA"],
  "2O": ["COC", "ENDORSEMENT", "AFF", "SCRB", "MFA", "SDSD"],
  CE: ["COC", "ENDORSEMENT", "AFF", "SCRB", "MFA", "BOCT", "VISA"],
  "2E": ["COC", "ENDORSEMENT", "AFF", "SCRB", "MFA"],
  AB: ["SCRB", "WATCHKEEPING", "SDSD"],
  OILER: ["SCRB", "WATCHKEEPING"],
  COOK: ["SCRB"]
};

// Per crew: `expiry` overrides the expiry offset (days from today) for given documents,
// to produce WARNING / CRITICAL / EXPIRED examples. Other documents are SAFE (1-4 years).
const CREWS = [
  {
    crewCode: "DEMO-001", firstName: "Budi", lastName: "Santoso", gender: "MALE", rank: "MASTER",
    birthPlace: "Surabaya", birthDate: "1975-04-12", city: "Surabaya", status: "ONBOARD",
    partner: "royal-caribbean", expiry: {}
  },
  {
    crewCode: "DEMO-002", firstName: "Agus", lastName: "Wijaya", gender: "MALE", rank: "CO",
    birthPlace: "Semarang", birthDate: "1982-09-03", city: "Semarang", status: "STANDBY",
    partner: "nyk", expiry: { AOT: 60, VISA: 75 }
  },
  {
    crewCode: "DEMO-003", firstName: "Dewi", lastName: "Lestari", gender: "FEMALE", rank: "2O",
    birthPlace: "Makassar", birthDate: "1993-01-22", city: "Makassar", status: "STANDBY",
    partner: "royal-caribbean", expiry: { MCU: 20 }
  },
  {
    crewCode: "DEMO-004", firstName: "Hendra", lastName: "Gunawan", gender: "MALE", rank: "CE",
    birthPlace: "Medan", birthDate: "1978-07-30", city: "Medan", status: "ONBOARD",
    partner: "cosco", expiry: { PASSPORT: 5, BOCT: -15 }
  },
  {
    crewCode: "DEMO-005", firstName: "Rudi", lastName: "Hartono", gender: "MALE", rank: "2E",
    birthPlace: "Jakarta", birthDate: "1988-11-15", city: "Jakarta", status: "STANDBY",
    partner: "eagle-bulk", expiry: { COC: -40, ENDORSEMENT: -40 }
  },
  {
    crewCode: "DEMO-006", firstName: "Yusuf", lastName: "Maulana", gender: "MALE", rank: "AB",
    birthPlace: "Cirebon", birthDate: "1995-05-09", city: "Cirebon", status: "ONBOARD",
    partner: "cosco", expiry: { BST: 45 }
  },
  {
    crewCode: "DEMO-007", firstName: "Andika", lastName: "Saputra", gender: "MALE", rank: "OILER",
    birthPlace: "Manado", birthDate: "1991-02-18", city: "Manado", status: "STANDBY",
    partner: "eagle-bulk", expiry: { SEAMAN_BOOK: 25, MCU: -3 }
  },
  {
    crewCode: "DEMO-008", firstName: "Siti", lastName: "Rahmawati", gender: "FEMALE", rank: "COOK",
    birthPlace: "Bandung", birthDate: "1990-08-25", city: "Bandung", status: "STANDBY",
    partner: "royal-caribbean", expiry: {}
  }
];

const FAMILY = [
  { relationship: "Spouse", names: ["Rina", "Sri", "Ani", "Maya", "Lina", "Wati", "Nur", "Dian"] },
  { relationship: "Father", names: ["Slamet", "Suparman", "Bambang", "Joko", "Darmawan", "Sutrisno", "Hasan", "Ahmad"] }
];

function addDays(base, days) {
  return new Date(base.getTime() + days * DAY);
}

function expiryStatusFor(days, hasExpiry, warningDays, criticalDays) {
  if (!hasExpiry || days === null) return "NO_EXPIRY";
  if (days <= 0) return "EXPIRED";
  if (days <= criticalDays) return "CRITICAL";
  if (days <= warningDays) return "WARNING";
  return "SAFE";
}

function alertLevelFor(days, warningDays, criticalDays) {
  if (days === null) return null;
  if (days <= 0) return "EXPIRED";
  if (days <= 7) return "URGENT_7";
  if (days <= criticalDays) return "CRITICAL_30";
  if (days <= warningDays) return "WARNING_90";
  return null;
}

/** Minimal valid single-page PDF with a few text lines (passes the %PDF- magic-byte check). */
function buildPlaceholderPdf(lines) {
  const esc = (s) => String(s).replace(/[\\()]/g, (c) => "\\" + c);
  const text = lines
    .map((line, i) => `BT /F1 ${i === 0 ? 16 : 11} Tf 60 ${770 - i * 24} Td (${esc(line)}) Tj ET`)
    .join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(text)} >>\nstream\n${text}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"
  ];
  let body = "%PDF-1.4\n";
  const offsets = [];
  objects.forEach((obj, i) => {
    offsets.push(Buffer.byteLength(body));
    body += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xrefAt = Buffer.byteLength(body);
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  body += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  return Buffer.from(body);
}

function docNumberFor(code, idx) {
  const n = String(1000000 + idx * 7919).slice(-7);
  const prefix = {
    PASSPORT: "C", SEAMAN_BOOK: "F", KTP: "3578", NPWP: "09.", COC: "6201", ENDORSEMENT: "END-",
    MCU: "MCU-", YELLOW_FEVER: "ICV-", VISA: "V"
  }[code];
  return `${prefix || code.slice(0, 3) + "-"}${n}`;
}

async function main() {
  const tenant = await prisma.tenant.findUnique({
    where: { code: TENANT_CODE },
    include: { settings: true }
  });
  if (!tenant) throw new Error(`Tenant '${TENANT_CODE}' not found. Run "npm run db:seed" first.`);

  const warningDays = tenant.settings?.expiryWarningDays ?? 90;
  const criticalDays = tenant.settings?.expiryCriticalDays ?? 30;

  const [docTypes, ranks, principals, admin] = await Promise.all([
    prisma.documentType.findMany({ where: { tenantId: tenant.id } }),
    prisma.rank.findMany({ where: { tenantId: tenant.id } }),
    prisma.principal.findMany({ where: { tenantId: tenant.id }, include: { vessels: true } }),
    prisma.user.findUnique({ where: { email: "admin@maritim.id" } })
  ]);
  const docByCode = new Map(docTypes.map((d) => [d.code, d]));
  const rankByCode = new Map(ranks.map((r) => [r.code, r]));
  const principalByCode = new Map(principals.map((p) => [p.code, p]));

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  let docCount = 0;
  let docSeq = 0;

  for (const [i, spec] of CREWS.entries()) {
    const rank = rankByCode.get(spec.rank);
    const fullName = `${spec.firstName} ${spec.lastName}`;
    const phone = `+62812${String(30000000 + i * 1111111).slice(0, 8)}`;
    const passportNo = docNumberFor("PASSPORT", i + 1);
    const seamanBookNo = docNumberFor("SEAMAN_BOOK", i + 1);

    const crewData = {
      fullName,
      firstName: spec.firstName,
      lastName: spec.lastName,
      gender: spec.gender,
      nationality: "Indonesia",
      maritalStatus: "MARRIED",
      nationalIdNo: docNumberFor("KTP", i + 1),
      city: spec.city,
      country: "Indonesia",
      employeeId: `EMP-${String(i + 1).padStart(4, "0")}`,
      joiningDate: addDays(today, -365 * (2 + (i % 4))),
      phone,
      email: `${spec.firstName.toLowerCase()}.${spec.lastName.toLowerCase()}@demo.maritim.id`,
      currentRankId: rank?.id ?? null,
      passportNo,
      seamanBookNo,
      birthPlace: spec.birthPlace,
      birthDate: new Date(spec.birthDate),
      address: `Jl. Pelabuhan No. ${10 + i}, ${spec.city}`,
      nextOfKinName: `${FAMILY[0].names[i]} ${spec.lastName}`,
      nextOfKinPhone: `+62813${String(40000000 + i * 1234567).slice(0, 8)}`,
      operationalStatus: spec.status
    };

    const crew = await prisma.crewProfile.upsert({
      where: { tenantId_crewCode: { tenantId: tenant.id, crewCode: spec.crewCode } },
      update: crewData,
      create: { tenantId: tenant.id, crewCode: spec.crewCode, ...crewData }
    });

    // Reset child records so re-running stays clean.
    await prisma.crewDocument.deleteMany({ where: { crewId: crew.id } });
    await prisma.crewFamilyContact.deleteMany({ where: { crewId: crew.id } });
    await prisma.crewSeaService.deleteMany({ where: { crewId: crew.id } });

    const principal = principalByCode.get(spec.partner);
    if (principal) {
      await prisma.crewPartnerLink.upsert({
        where: { crewId_principalId: { crewId: crew.id, principalId: principal.id } },
        update: {},
        create: { tenantId: tenant.id, crewId: crew.id, principalId: principal.id, relationshipType: "PRIMARY" }
      });
    }

    // Documents
    const crewDir = path.join(UPLOAD_ROOT, tenant.id, "seed-demo", spec.crewCode);
    fs.mkdirSync(crewDir, { recursive: true });

    const codes = [...new Set([...BASE_DOCS, ...(DOCS_BY_RANK[spec.rank] || [])])];
    for (const code of codes) {
      const dt = docByCode.get(code);
      if (!dt) continue;
      docSeq += 1;

      const days = dt.hasExpiry
        ? spec.expiry[code] ?? 365 + ((docSeq * 137) % (365 * 3))
        : null;
      const expiryDate = days === null ? null : addDays(today, days);
      const issueDate = addDays(expiryDate || today, -365 * (dt.hasExpiry ? 5 : 3));
      const expiryStatus = expiryStatusFor(days, dt.hasExpiry, warningDays, criticalDays);
      const docNumber =
        code === "PASSPORT" ? passportNo : code === "SEAMAN_BOOK" ? seamanBookNo : docNumberFor(code, docSeq);

      const fileName = `${code.toLowerCase()}.pdf`;
      const storageKey = `${tenant.id}/seed-demo/${spec.crewCode}/${fileName}`;
      fs.writeFileSync(
        path.join(crewDir, fileName),
        buildPlaceholderPdf([
          `${dt.name}`,
          "CONTOH DOKUMEN (DATA DEMO)",
          `Nama          : ${fullName}`,
          `Crew ID       : ${spec.crewCode}`,
          `No. Dokumen   : ${docNumber}`,
          `Tanggal Terbit: ${issueDate.toISOString().slice(0, 10)}`,
          `Berlaku s/d   : ${expiryDate ? expiryDate.toISOString().slice(0, 10) : "-"}`
        ])
      );

      const authenticityStatus = days !== null && days <= 0 ? "NEEDS_MANUAL_CHECK" : "VALID";
      const doc = await prisma.crewDocument.create({
        data: {
          tenantId: tenant.id,
          crewId: crew.id,
          documentTypeId: dt.id,
          docNumber,
          issueDate,
          expiryDate,
          expiryStatus,
          authenticityStatus,
          storageKey,
          isCurrent: true,
          verifiedByUserId: admin?.id ?? null,
          verifications: {
            create: {
              tenantId: tenant.id,
              method: "AUTO_FORMAT_QR",
              status: authenticityStatus,
              notes: "Data demo dari seeder.",
              checkedByUserId: admin?.id ?? null
            }
          }
        }
      });

      const level = alertLevelFor(days, warningDays, criticalDays);
      if (level) {
        await prisma.expiryAlert.create({
          data: { tenantId: tenant.id, crewDocumentId: doc.id, alertLevel: level }
        });
      }
      docCount += 1;
    }

    // Family / emergency contacts
    await prisma.crewFamilyContact.createMany({
      data: FAMILY.map((f, k) => ({
        tenantId: tenant.id,
        crewId: crew.id,
        fullName: `${f.names[i]} ${spec.lastName}`,
        relationship: f.relationship,
        phone: `+62813${String(40000000 + i * 1234567 + k).slice(0, 8)}`,
        address: crewData.address,
        isEmergencyContact: k === 0,
        isNextOfKin: k === 0
      }))
    });

    // Sea service history (2 completed contracts)
    const vessels = principal?.vessels || [];
    await prisma.crewSeaService.createMany({
      data: [0, 1].map((k) => {
        const v = vessels[k % Math.max(vessels.length, 1)];
        const signOn = addDays(today, -(900 - k * 400));
        return {
          tenantId: tenant.id,
          crewId: crew.id,
          vesselName: v?.name || "MV. Demo Vessel",
          vesselType: v?.vesselType || "BULK_CARRIER",
          flag: v?.flag || "Indonesia",
          rankName: rank?.name || spec.rank,
          companyName: principal?.name || null,
          signOnDate: signOn,
          signOffDate: addDays(signOn, 270)
        };
      })
    });

    console.log(`  ✓ ${spec.crewCode} ${fullName} (${spec.rank}) - ${codes.length} dokumen`);
  }

  console.log(`Seed demo crew selesai: ${CREWS.length} crew, ${docCount} dokumen.`);
}

main()
  .catch((err) => {
    console.error("Seed demo crew failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
