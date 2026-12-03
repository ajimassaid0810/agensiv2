const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");
const catalog = require("./permissions-catalog.json");
const maritimeDefaults = require("./maritime-defaults.json");

const prisma = new PrismaClient();

const DEFAULT_CONTRACT_HTML = `<h1>PERJANJIAN KERJA LAUT (SEAFARER EMPLOYMENT AGREEMENT)</h1>
<p><strong>Nomor Kontrak:</strong> {{contract.number}} | <strong>Tanggal Terbit:</strong> {{contract.generated_date}}</p>
<hr />
<h2>1. PIHAK PERUSAHAAN / AGENSI PENGIRIM</h2>
<p><strong>Perusahaan:</strong> {{tenant.name}}</p>
<p><strong>Principal / Pemilik Kapal:</strong> {{principal.name}}</p>
<hr />
<h2>2. DATA PELAUT (SEAFARER)</h2>
<p><strong>Nama Lengkap:</strong> {{crew.full_name}} ({{crew.crew_code}})</p>
<p><strong>No. Passport:</strong> {{crew.passport_no}} | <strong>No. Buku Pelaut:</strong> {{crew.seaman_book_no}}</p>
<hr />
<h2>3. DETAIL PENEMPATAN KAPAL</h2>
<p><strong>Kapal:</strong> {{vessel.name}} ({{vessel.vessel_type}}) | <strong>Jabatan:</strong> {{assignment.rank_name}}</p>
<p><strong>Sign-On:</strong> {{assignment.sign_on_date}} | <strong>Durasi:</strong> {{assignment.duration_months}} Bulan</p>
<hr />
<h2>4. KOMPONEN UPAH BULANAN</h2>
<p><strong>Total:</strong> {{wage.total_monthly}} (Basic: {{wage.basic}}, Overtime: {{wage.overtime}}, Leave: {{wage.leave_pay}})</p>`;

async function seedTenantWithRoles({ code, name, appName, logoUrl = null, primaryColor, secondaryColor }) {
  const tenant = await prisma.tenant.upsert({
    where: { code },
    update: { name },
    create: {
      code,
      name,
      isActive: true,
      settings: {
        create: {
          appName,
          logoUrl,
          primaryColor,
          secondaryColor,
          expiryWarningDays: 90,
          expiryCriticalDays: 30,
          strictSignonGate: true,
          sharedCrewPoolEnabled: true,
          customFieldsSchema: "[]"
        }
      }
    }
  });

  const allPermissions = await prisma.permission.findMany();
  const permByKey = new Map(allPermissions.map((p) => [p.key, p]));

  const createdRoles = {};
  for (const preset of catalog.defaultRoles) {
    const role = await prisma.role.upsert({
      where: {
        tenantId_code: {
          tenantId: tenant.id,
          code: preset.code
        }
      },
      update: {
        name: preset.name,
        description: preset.description,
        isSystem: preset.isSystem
      },
      create: {
        tenantId: tenant.id,
        code: preset.code,
        name: preset.name,
        description: preset.description,
        isSystem: preset.isSystem,
        isActive: true
      }
    });

    const targetKeys = preset.permissionKeys.includes("*")
      ? allPermissions.map((p) => p.key)
      : preset.permissionKeys;

    const existingLinks = await prisma.rolePermission.findMany({
      where: { roleId: role.id },
      select: { permissionId: true }
    });
    const existingSet = new Set(existingLinks.map((l) => l.permissionId));

    const missingData = targetKeys
      .map((key) => permByKey.get(key))
      .filter((perm) => perm && !existingSet.has(perm.id))
      .map((perm) => ({
        roleId: role.id,
        permissionId: perm.id
      }));

    if (missingData.length > 0) {
      await prisma.rolePermission.createMany({ data: missingData });
    }

    createdRoles[preset.code] = role;
  }

  for (const doc of maritimeDefaults.documentTypes) {
    await prisma.documentType.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: doc.code } },
      update: {},
      create: {
        tenantId: tenant.id,
        code: doc.code,
        name: doc.name,
        category: doc.category,
        hasExpiry: doc.hasExpiry,
        supportsAuthenticityCheck: doc.supportsAuthenticityCheck,
        verificationPortalUrl: doc.verificationPortalUrl,
        isActive: true
      }
    });
  }

  for (const rank of maritimeDefaults.ranks) {
    await prisma.rank.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: rank.code } },
      update: {},
      create: {
        tenantId: tenant.id,
        code: rank.code,
        name: rank.name,
        department: rank.department,
        sortOrder: rank.sortOrder,
        isActive: true
      }
    });
  }

  const tplCount = await prisma.contractTemplate.count({ where: { tenantId: tenant.id } });
  if (tplCount === 0) {
    await prisma.contractTemplate.create({
      data: {
        tenantId: tenant.id,
        name: "Template Standar PKL / SEA Maritim",
        templateType: "HTML_TEMPLATE",
        htmlContent: DEFAULT_CONTRACT_HTML,
        paperSize: "A4",
        isDefault: true,
        isActive: true
      }
    });
  }

  return { tenant, roles: createdRoles };
}

async function seedDemoPrincipalsAndMatrix(tenantId) {
  const existingPrincipals = await prisma.principal.findMany({
    where: { tenantId },
    orderBy: { createdAt: "asc" }
  });

  // Ship Owners (Principals) shown on the hub after login, in display order.
  const partnerSpecs = [
    {
      code: "royal-caribbean",
      name: "Royal Caribbean Group",
      country: "United States",
      picName: null,
      picEmail: null,
      picPhone: null,
      vessels: [
        { name: "MV. Ocean Majesty", imoNumber: "9701101", vesselType: "PASSENGER", flag: "Bahamas" },
        { name: "MV. Nusantara Pearl", imoNumber: "9701102", vesselType: "PASSENGER", flag: "Indonesia" }
      ]
    },
    {
      code: "cosco",
      name: "COSCO Shipping",
      country: "China",
      picName: null,
      picEmail: null,
      picPhone: null,
      vessels: [
        { name: "MV. Maritim Express", imoNumber: "9712340", vesselType: "CONTAINER", flag: "Singapore" },
        { name: "MV. Jaya Horizon", imoNumber: "9712341", vesselType: "CONTAINER", flag: "Indonesia" }
      ]
    },
    {
      code: "nyk",
      name: "NYK Line",
      country: "Japan",
      picName: null,
      picEmail: null,
      picPhone: null,
      vessels: [
        { name: "MT. Samudera Energi", imoNumber: "9618821", vesselType: "OIL_TANKER", flag: "Panama" },
        { name: "MT. Maritim Chemical", imoNumber: "9618822", vesselType: "CHEMICAL_TANKER", flag: "Indonesia" }
      ]
    },
    {
      code: "eagle-bulk",
      name: "Eagle Bulk Shipping",
      country: "United States",
      picName: null,
      picEmail: null,
      picPhone: null,
      vessels: [
        { name: "MV. Nusantara Jaya", imoNumber: "9451234", vesselType: "BULK_CARRIER", flag: "Indonesia" },
        { name: "MV. Ocean Star", imoNumber: "9811223", vesselType: "BULK_CARRIER", flag: "Panama" }
      ]
    }
  ];

  const partnersMap = {};
  for (const spec of partnerSpecs) {
    let found = existingPrincipals.find((p) => p.name === spec.name || p.code === spec.code);
    if (!found) {
      found = await prisma.principal.create({
        data: {
          tenantId,
          code: spec.code,
          name: spec.name,
          country: spec.country,
          picName: spec.picName,
          picEmail: spec.picEmail,
          picPhone: spec.picPhone,
          vessels: {
            create: spec.vessels.map((v) => ({
              tenantId,
              name: v.name,
              imoNumber: v.imoNumber,
              vesselType: v.vesselType,
              flag: v.flag
            }))
          }
        }
      });
    } else if (!found.code) {
      found = await prisma.principal.update({
        where: { id: found.id },
        data: { code: spec.code }
      });
    }
    partnersMap[spec.code] = found;
  }

  const existingMatrixCount = await prisma.documentMatrix.count({ where: { tenantId } });
  if (existingMatrixCount === 0) {
    const abRank = await prisma.rank.findUnique({
      where: { tenantId_code: { tenantId, code: "AB" } }
    });
    const coRank = await prisma.rank.findUnique({
      where: { tenantId_code: { tenantId, code: "CO" } }
    });
    const docs = await prisma.documentType.findMany({ where: { tenantId } });
    const docByCode = new Map(docs.map((d) => [d.code, d]));

    const matrixRows = [];
    if (abRank) {
      for (const code of ["PASSPORT", "SEAMAN_BOOK", "BST", "SCRB", "WATCHKEEPING", "MCU"]) {
        const dt = docByCode.get(code);
        if (dt) {
          matrixRows.push({
            tenantId,
            scopeKey: "ALL::ALL",
            principalId: null,
            vesselType: null,
            rankId: abRank.id,
            documentTypeId: dt.id,
            isMandatory: true,
            minValidityDays: 180
          });
        }
      }
    }

    if (coRank) {
      for (const code of ["PASSPORT", "SEAMAN_BOOK", "COC", "ENDORSEMENT", "BST", "AFF", "BOCT", "AOT", "MCU", "VISA"]) {
        const dt = docByCode.get(code);
        if (dt) {
          matrixRows.push({
            tenantId,
            scopeKey: "ALL::OIL_TANKER",
            principalId: null,
            vesselType: "OIL_TANKER",
            rankId: coRank.id,
            documentTypeId: dt.id,
            isMandatory: true,
            minValidityDays: 180
          });
        }
      }
    }

    if (matrixRows.length > 0) {
      await prisma.documentMatrix.createMany({ data: matrixRows });
    }
  }

  return partnersMap;
}

async function main() {
  console.log("Seeding permissions catalog...");
  for (const perm of catalog.permissions) {
    await prisma.permission.upsert({
      where: { key: perm.key },
      update: {
        module: perm.module,
        label: perm.label,
        description: perm.description,
        sortOrder: perm.sortOrder
      },
      create: perm
    });
  }

  const passwordHash = await bcrypt.hash("Admin123!", 10);

  await prisma.user.upsert({
    where: { email: "superadmin@maritim.id" },
    update: { fullName: "Platform Superadmin", isPlatformSuperadmin: true },
    create: {
      fullName: "Platform Superadmin",
      email: "superadmin@maritim.id",
      passwordHash,
      isPlatformSuperadmin: true,
      isActive: true
    }
  });

  const maritim = await seedTenantWithRoles({
    code: "maritim",
    name: "PT Maritim Indonesia Jaya",
    appName: "Crewing Management System",
    logoUrl: "/images/brand/bringas-logo.png",
    primaryColor: "#17803A",
    secondaryColor: "#7CC62A"
  });

  const maritimPartners = await seedDemoPrincipalsAndMatrix(maritim.tenant.id);

  const demoUsers = [
    {
      email: "admin@maritim.id",
      fullName: "Rizky Pratama (Client Admin)",
      tenantId: maritim.tenant.id,
      roleId: maritim.roles.CLIENT_ADMIN.id,
      partnerAccessMode: "ALL_PARTNERS"
    },
    {
      email: "pic@maritim.id",
      fullName: "Andi Pratama (PIC 2 Partner)",
      tenantId: maritim.tenant.id,
      roleId: maritim.roles.STAFF_CREWING.id,
      partnerAccessMode: "SELECTED_PARTNERS",
      assignedPartners: [maritimPartners["royal-caribbean"].id, maritimPartners.cosco.id]
    }
  ];

  for (const user of demoUsers) {
    const savedUser = await prisma.user.upsert({
      where: { email: user.email },
      update: {
        fullName: user.fullName,
        tenantId: user.tenantId,
        roleId: user.roleId,
        partnerAccessMode: user.partnerAccessMode
      },
      create: {
        fullName: user.fullName,
        email: user.email,
        passwordHash,
        tenantId: user.tenantId,
        roleId: user.roleId,
        partnerAccessMode: user.partnerAccessMode,
        isPlatformSuperadmin: false,
        isActive: true
      }
    });

    if (Array.isArray(user.assignedPartners)) {
      await prisma.userPartnerAccess.deleteMany({ where: { userId: savedUser.id } });
      await prisma.userPartnerAccess.createMany({
        data: user.assignedPartners.map((principalId) => ({
          userId: savedUser.id,
          principalId
        }))
      });
    }
  }

  console.log("Seed Multi-Partner selesai! Demo PIC 2 Partner: pic@maritim.id / Admin123!");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
