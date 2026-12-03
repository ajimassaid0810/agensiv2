import { prisma } from "./db.js";
import { calculateExpiryStatus } from "./expiry.js";

function mapDaysToAlertLevel(daysRemaining, warningDays, criticalDays) {
  if (daysRemaining === null) return null;
  if (daysRemaining <= 0) return "EXPIRED";
  if (daysRemaining <= 7) return "URGENT_7";
  if (daysRemaining <= criticalDays) return "CRITICAL_30";
  if (daysRemaining <= warningDays) return "WARNING_90";
  return null;
}

/**
 * Scan all active CrewDocuments for a tenant (or all tenants when tenantId is omitted),
 * update `expiryStatus`, and create deduplicated ExpiryAlert records.
 */
export async function syncExpiryStatuses(tenantId = null) {
  const settingsList = await prisma.tenantSetting.findMany({
    where: tenantId ? { tenantId } : {}
  });
  const settingsByTenant = new Map(settingsList.map((s) => [s.tenantId, s]));

  const docs = await prisma.crewDocument.findMany({
    where: {
      ...(tenantId ? { tenantId } : {}),
      isCurrent: true
    },
    include: {
      documentType: { select: { hasExpiry: true } }
    }
  });

  const now = new Date();
  let updatedCount = 0;
  let alertsCreated = 0;

  for (const doc of docs) {
    const settings = settingsByTenant.get(doc.tenantId);
    const warningDays = settings?.expiryWarningDays ?? 90;
    const criticalDays = settings?.expiryCriticalDays ?? 30;

    const calc = calculateExpiryStatus(doc.expiryDate, {
      hasExpiry: doc.documentType?.hasExpiry ?? true,
      warningDays,
      criticalDays,
      referenceDate: now
    });

    if (calc.status !== doc.expiryStatus) {
      await prisma.crewDocument.update({
        where: { id: doc.id },
        data: { expiryStatus: calc.status }
      });
      updatedCount += 1;
    }

    const level = mapDaysToAlertLevel(calc.daysRemaining, warningDays, criticalDays);
    if (level) {
      const exists = await prisma.expiryAlert.findUnique({
        where: {
          crewDocumentId_alertLevel: {
            crewDocumentId: doc.id,
            alertLevel: level
          }
        },
        select: { id: true }
      });

      if (!exists) {
        await prisma.expiryAlert.create({
          data: {
            tenantId: doc.tenantId,
            crewDocumentId: doc.id,
            alertLevel: level
          }
        });
        alertsCreated += 1;
      }
    }
  }

  return { scanned: docs.length, updatedCount, alertsCreated };
}

