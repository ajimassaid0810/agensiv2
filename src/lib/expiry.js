const MS_PER_DAY = 1000 * 60 * 60 * 24;

export function daysUntilDate(targetDate, referenceDate = new Date()) {
  if (!targetDate) return null;
  const d = new Date(targetDate);
  if (Number.isNaN(d.getTime())) return null;

  const targetUtc = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const refUtc = Date.UTC(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth(),
    referenceDate.getUTCDate()
  );
  return Math.floor((targetUtc - refUtc) / MS_PER_DAY);
}

/**
 * Compute standardized expiry status (`NO_EXPIRY`, `EXPIRED`, `CRITICAL`, `WARNING`, `SAFE`).
 */
export function calculateExpiryStatus(
  expiryDate,
  { hasExpiry = true, warningDays = 90, criticalDays = 30, referenceDate = new Date() } = {}
) {
  if (!hasExpiry || !expiryDate) {
    return { status: "NO_EXPIRY", daysRemaining: null };
  }

  const daysRemaining = daysUntilDate(expiryDate, referenceDate);
  if (daysRemaining === null) {
    return { status: "NO_EXPIRY", daysRemaining: null };
  }

  if (daysRemaining <= 0) {
    return { status: "EXPIRED", daysRemaining };
  }
  if (daysRemaining <= criticalDays) {
    return { status: "CRITICAL", daysRemaining };
  }
  if (daysRemaining <= warningDays) {
    return { status: "WARNING", daysRemaining };
  }
  return { status: "SAFE", daysRemaining };
}

