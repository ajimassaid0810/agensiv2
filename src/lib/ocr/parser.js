import { parse as parseMrz } from "mrz";

const MONTHS = {
  jan: 1, january: 1, januari: 1,
  feb: 2, february: 2, februari: 2,
  mar: 3, march: 3, maret: 3,
  apr: 4, april: 4,
  may: 5, mei: 5,
  jun: 6, june: 6, juni: 6,
  jul: 7, july: 7, juli: 7,
  aug: 8, august: 8, agu: 8, agustus: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, okt: 10, oktober: 10,
  nov: 11, november: 11, nop: 11, nopember: 11,
  dec: 12, december: 12, des: 12, desember: 12
};

function toIsoDate(year, month, day) {
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  if (y < 1940 || y > 2060 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return null;
  }
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function parseMrzShortDate(yymmdd, { assumeFuture = false } = {}) {
  if (!/^\d{6}$/.test(String(yymmdd || ""))) return null;
  const yy = Number(yymmdd.slice(0, 2));
  const mm = Number(yymmdd.slice(2, 4));
  const dd = Number(yymmdd.slice(4, 6));
  const currentTwoDigit = new Date().getUTCFullYear() % 100;
  let fullYear;
  if (assumeFuture) {
    fullYear = yy <= currentTwoDigit + 25 ? 2000 + yy : 1900 + yy;
  } else {
    fullYear = yy <= currentTwoDigit + 1 ? 2000 + yy : 1900 + yy;
  }
  return toIsoDate(fullYear, mm, dd);
}

/**
 * Attempt MRZ (Machine Readable Zone) extraction from Passport / Seaman Book OCR text.
 */
export function tryExtractMrz(rawText) {
  if (!rawText) return null;
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/\s+/g, "").toUpperCase())
    .filter((l) => l.length >= 28 && /^[A-Z0-9<]+$/.test(l) && l.includes("<"));

  if (lines.length < 2) return null;

  for (let i = 0; i < lines.length - 1; i++) {
    const pair2 = [lines[i], lines[i + 1]];
    const pair3 = i + 2 < lines.length ? [lines[i], lines[i + 1], lines[i + 2]] : null;

    for (const candidate of pair3 ? [pair2, pair3] : [pair2]) {
      try {
        const parsed = parseMrz(candidate);
        if (parsed && parsed.fields) {
          const f = parsed.fields;
          const given = (f.firstName || "").replace(/</g, " ").trim();
          const surname = (f.lastName || "").replace(/</g, " ").trim();
          const fullName = [given, surname].filter(Boolean).join(" ").trim() || null;
          return {
            mrzValid: Boolean(parsed.valid),
            docNumber: f.documentNumber ? String(f.documentNumber).replace(/</g, "").trim() : null,
            holderName: fullName,
            expiryDate: parseMrzShortDate(f.expirationDate, { assumeFuture: true }),
            birthDate: parseMrzShortDate(f.birthDate, { assumeFuture: false }),
            nationality: f.nationality || null
          };
        }
      } catch {
        // Continue scanning remaining line pairs
      }
    }
  }
  return null;
}

function getSameLineContext(rawText, matchIndex, matchLength) {
  const prevNewline = rawText.lastIndexOf("\n", matchIndex);
  const lineStart = prevNewline === -1 ? 0 : prevNewline + 1;
  const nextNewline = rawText.indexOf("\n", matchIndex + matchLength);
  const lineEnd = nextNewline === -1 ? rawText.length : nextNewline;
  return rawText.slice(lineStart, lineEnd).toLowerCase();
}

/**
 * Extract all recognizable Indonesian/English dates with surrounding same-line context labels.
 */
export function extractDatedMentions(rawText) {
  if (!rawText) return [];
  const results = [];

  // Format 1: DD MMM YYYY or DD MMMM YYYY (e.g. 14 AUG 2029, 14 Agustus 2029)
  const textMonthRe = /\b(\d{1,2})[\s\-/]+([A-Za-z]{3,10})[\s,\-/]+(\d{4})\b/g;
  for (const match of rawText.matchAll(textMonthRe)) {
    const monthNum = MONTHS[match[2].toLowerCase()];
    if (!monthNum) continue;
    const iso = toIsoDate(match[3], monthNum, match[1]);
    if (iso) {
      results.push({
        iso,
        context: getSameLineContext(rawText, match.index, match[0].length),
        index: match.index
      });
    }
  }

  // Format 2: YYYY-MM-DD or YYYY/MM/DD
  const isoRe = /\b(19\d{2}|20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/g;
  for (const match of rawText.matchAll(isoRe)) {
    const iso = toIsoDate(match[1], match[2], match[3]);
    if (iso) {
      results.push({
        iso,
        context: getSameLineContext(rawText, match.index, match[0].length),
        index: match.index
      });
    }
  }

  // Format 3: DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  const dmyRe = /\b(\d{1,2})[/\-.](\d{1,2})[/\-.](19\d{2}|20\d{2})\b/g;
  for (const match of rawText.matchAll(dmyRe)) {
    const iso = toIsoDate(match[3], match[2], match[1]);
    if (iso) {
      results.push({
        iso,
        context: getSameLineContext(rawText, match.index, match[0].length),
        index: match.index
      });
    }
  }

  return results;
}

function classifyDates(mentions) {
  let issueDate = null;
  let expiryDate = null;
  const fallbackDates = [];

  for (const m of mentions) {
    const c = m.context;
    if (/(birth|lahir|dob|tgl\.?\s*lahir)/.test(c)) {
      continue;
    }
    if (/(expir|valid\s*until|berlaku\s*(s\/d|hingga|sampai)|valid\s*thru|until|s\/d)/.test(c)) {
      if (!expiryDate || m.iso > expiryDate) expiryDate = m.iso;
      continue;
    }
    if (/(issue|terbit|dikeluarkan|tanggal\s*cetak|issued)/.test(c)) {
      if (!issueDate) issueDate = m.iso;
      continue;
    }
    fallbackDates.push(m.iso);
  }

  // Fallback heuristic: if we found multiple chronological non-DOB dates without clear labels
  if (!issueDate && !expiryDate && fallbackDates.length >= 2) {
    const sorted = [...new Set(fallbackDates)].sort();
    issueDate = sorted[0];
    expiryDate = sorted[sorted.length - 1];
  } else if (!expiryDate && fallbackDates.length === 1) {
    const single = fallbackDates[0];
    if (!issueDate || single > issueDate) expiryDate = single;
  }

  return { issueDate, expiryDate };
}

function extractDocumentNumber(rawText, docTypeCode) {
  if (!rawText) return null;

  // Explicit label patterns common on Indonesian & STCW maritime certs
  const labeledPatterns = [
    /(?:certificate\s*(?:no|number)|no\.?\s*sertifikat|nomor\s*sertifikat|doc(?:ument)?\s*no|passport\s*no|no\.?\s*paspor|seaman\s*book\s*no|buku\s*pelaut\s*no)\s*[:.#\-]?\s*([A-Z0-9\-\/]{5,24})/i,
    /\b(?:no|nomor)\s*[:.]\s*([A-Z0-9\-\/]{6,24})/i
  ];

  for (const re of labeledPatterns) {
    const m = rawText.match(re);
    if (m?.[1]) {
      return m[1].trim().toUpperCase();
    }
  }

  // Type-specific heuristics
  if (docTypeCode === "PASSPORT") {
    const p = rawText.match(/\b([A-Z]{1,2}\s?\d{6,7})\b/);
    if (p?.[1]) return p[1].replace(/\s+/g, "").toUpperCase();
  }

  if (docTypeCode === "SEAMAN_BOOK") {
    const sb = rawText.match(/\b([A-Z]\s?\d{6,7})\b/);
    if (sb?.[1]) return sb[1].replace(/\s+/g, "").toUpperCase();
  }

  // Kemenhub / STCW 10–16 digit numeric certificate code
  const certDigits = rawText.match(/\b(\d{10,16})\b/);
  if (certDigits?.[1]) return certDigits[1];

  return null;
}

function extractHolderName(rawText) {
  if (!rawText) return null;
  const patterns = [
    /(?:this\s+is\s+to\s+certify\s+that|certify\s+that|diberikan\s+kepada|nama\s*\/\s*name|nama\s*lengkap|full\s*name|name\s*[:]|nama\s*[:])\s*([A-Z][A-Za-z\s'.]{3,45})/i
  ];
  for (const re of patterns) {
    const m = rawText.match(re);
    if (m?.[1]) {
      const cleaned = m[1].split(/\r?\n/)[0].replace(/\s+/g, " ").trim();
      if (cleaned.length >= 3) return cleaned.toUpperCase();
    }
  }
  return null;
}

/**
 * Parse raw OCR text into structured maritime certificate fields + compute confidence.
 */
export function parseMaritimeDocumentText(rawText, { docTypeCode, hasExpiry = true } = {}) {
  const mrz = tryExtractMrz(rawText);
  const mentions = extractDatedMentions(rawText);
  const { issueDate, expiryDate: parsedExpiry } = classifyDates(mentions);

  const docNumber = mrz?.docNumber || extractDocumentNumber(rawText, docTypeCode);
  const holderName = mrz?.holderName || extractHolderName(rawText);
  const expiryDate = hasExpiry ? mrz?.expiryDate || parsedExpiry : null;

  let score = 0.2;
  if (rawText && rawText.trim().length > 60) score += 0.25;
  if (docNumber) score += 0.25;
  if (holderName) score += 0.15;
  if (expiryDate || !hasExpiry) score += 0.15;
  if (mrz?.mrzValid) score = Math.max(score, 0.96);

  return {
    holderName,
    docNumber,
    issueDate,
    expiryDate,
    mrzValid: mrz?.mrzValid ?? null,
    confidence: Math.min(1, Number(score.toFixed(2)))
  };
}

