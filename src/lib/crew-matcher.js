import { prisma } from "./db";
import { computeNameSimilarity } from "./ocr/authenticity";
import { normalizeIndonesianPhone } from "./submission-helpers";

/**
 * Find the best matching existing CrewProfile for a submission to guide Verifiers
 * between "Buat Crew Baru" vs "Assign ke Crew Sudah Ada".
 */
export async function findMatchingCrewForSubmission({
  tenantId,
  applicantName,
  phone,
  email,
  passportNoHints = [],
  seamanBookNoHints = []
}) {
  if (!tenantId) return { matchedCrewId: null, matchConfidence: null, matchReason: null };

  const cleanPassports = passportNoHints.filter(Boolean).map((v) => String(v).trim().toUpperCase());
  const cleanSeamanBooks = seamanBookNoHints
    .filter(Boolean)
    .map((v) => String(v).trim().toUpperCase());
  const normalizedPhone = normalizeIndonesianPhone(phone);
  const cleanEmail = email ? String(email).trim().toLowerCase() : null;

  const crews = await prisma.crewProfile.findMany({
    where: { tenantId },
    select: {
      id: true,
      crewCode: true,
      fullName: true,
      phone: true,
      email: true,
      passportNo: true,
      seamanBookNo: true
    }
  });

  if (crews.length === 0) {
    return { matchedCrewId: null, matchConfidence: null, matchReason: null };
  }

  let best = null;

  for (const crew of crews) {
    const reasons = [];
    let score = 0;

    if (
      crew.passportNo &&
      cleanPassports.includes(String(crew.passportNo).trim().toUpperCase())
    ) {
      score = Math.max(score, 1.0);
      reasons.push("No. Passport sama");
    }

    if (
      crew.seamanBookNo &&
      cleanSeamanBooks.includes(String(crew.seamanBookNo).trim().toUpperCase())
    ) {
      score = Math.max(score, 1.0);
      reasons.push("No. Buku Pelaut sama");
    }

    if (normalizedPhone && normalizeIndonesianPhone(crew.phone) === normalizedPhone) {
      score = Math.max(score, 0.9);
      reasons.push("No. WhatsApp sama");
    }

    if (cleanEmail && crew.email && crew.email.toLowerCase() === cleanEmail) {
      score = Math.max(score, 0.9);
      reasons.push("Email sama");
    }

    const nameSim = computeNameSimilarity(applicantName, crew.fullName);
    if (nameSim >= 0.7) {
      score = Math.max(score, Number((0.6 + nameSim * 0.25).toFixed(2)));
      reasons.push(`Nama mirip (${Math.round(nameSim * 100)}%)`);
    }

    if (reasons.length > 0 && (!best || score > best.score)) {
      best = {
        crewId: crew.id,
        score,
        reason: `${crew.fullName} (${crew.crewCode}) — ${reasons.join(" & ")}`
      };
    }
  }

  if (!best) {
    return { matchedCrewId: null, matchConfidence: null, matchReason: null };
  }

  return {
    matchedCrewId: best.crewId,
    matchConfidence: best.score,
    matchReason: best.reason
  };
}

