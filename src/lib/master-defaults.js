import maritimeDefaults from "../../prisma/maritime-defaults.json";
import { DEFAULT_SEA_HTML_TEMPLATE } from "./contract-defaults";

export async function seedDefaultMasterDataForTenant(tx, tenantId) {
  const existingDocs = await tx.documentType.findMany({
    where: { tenantId },
    select: { code: true }
  });
  const existingDocCodes = new Set(existingDocs.map((d) => d.code));

  const missingDocs = maritimeDefaults.documentTypes.filter(
    (d) => !existingDocCodes.has(d.code)
  );
  if (missingDocs.length > 0) {
    await tx.documentType.createMany({
      data: missingDocs.map((d) => ({
        tenantId,
        code: d.code,
        name: d.name,
        category: d.category,
        hasExpiry: d.hasExpiry,
        supportsAuthenticityCheck: d.supportsAuthenticityCheck,
        verificationPortalUrl: d.verificationPortalUrl,
        isActive: true
      }))
    });
  }

  const existingRanks = await tx.rank.findMany({
    where: { tenantId },
    select: { code: true }
  });
  const existingRankCodes = new Set(existingRanks.map((r) => r.code));

  const missingRanks = maritimeDefaults.ranks.filter(
    (r) => !existingRankCodes.has(r.code)
  );
  if (missingRanks.length > 0) {
    await tx.rank.createMany({
      data: missingRanks.map((r) => ({
        tenantId,
        code: r.code,
        name: r.name,
        department: r.department,
        sortOrder: r.sortOrder,
        isActive: true
      }))
    });
  }

  const existingTplCount = await tx.contractTemplate.count({
    where: { tenantId }
  });
  if (existingTplCount === 0) {
    await tx.contractTemplate.create({
      data: {
        tenantId,
        name: "Template Standar PKL / SEA Maritim",
        templateType: "HTML_TEMPLATE",
        htmlContent: DEFAULT_SEA_HTML_TEMPLATE,
        paperSize: "A4",
        isDefault: true,
        isActive: true
      }
    });
  }

  return {
    addedDocuments: missingDocs.length,
    addedRanks: missingRanks.length
  };
}

