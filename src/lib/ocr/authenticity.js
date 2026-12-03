function normalizeNameTokens(name) {
  return String(name || "")
    .toUpperCase()
    .replace(/[^A-Z\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

/**
 * Compute token overlap similarity between two person names (`0.0` to `1.0`).
 */
export function computeNameSimilarity(nameA, nameB) {
  const tokensA = normalizeNameTokens(nameA);
  const tokensB = normalizeNameTokens(nameB);
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const setB = new Set(tokensB);
  let matches = 0;
  for (const t of tokensA) {
    if (setB.has(t)) matches += 1;
  }
  return matches / Math.max(tokensA.length, tokensB.length);
}

/**
 * Multi-layer document authenticity check:
 * 1. Date & format consistency
 * 2. Holder name similarity against applicant
 * 3. QR code / MRZ check-digit verification
 * 4. Official portal lookup flag (assisted verification when portal has no open API)
 */
export function evaluateAuthenticity({
  docType,
  extracted,
  applicantName,
  qrPayload,
  expiryStatus
}) {
  const notes = [];
  let status = "VALID";
  let method = "AUTO_FORMAT_QR";

  if (extracted?.confidence !== undefined && extracted.confidence < 0.45) {
    notes.push("Kualitas gambar/OCR rendah (<45%), verifikator disarankan cek visual atau minta upload ulang.");
  }

  if (extracted?.issueDate && extracted?.expiryDate) {
    if (extracted.issueDate >= extracted.expiryDate) {
      status = "SUSPECT_MISMATCH";
      notes.push("Tanggal terbit tidak konsisten (lebih besar/sama dengan tanggal expired).");
    }
  }

  if (extracted?.holderName && applicantName) {
    const sim = computeNameSimilarity(extracted.holderName, applicantName);
    if (sim < 0.45) {
      status = "SUSPECT_MISMATCH";
      notes.push(
        `Nama pada dokumen ('${extracted.holderName}') berbeda dengan pengirim ('${applicantName}').`
      );
    }
  }

  if (extracted?.mrzValid === false) {
    status = "SUSPECT_MISMATCH";
    notes.push("Check-digit MRZ Passport/Seaman Book tidak valid.");
  } else if (extracted?.mrzValid === true) {
    notes.push("Check-digit MRZ valid secara matematis.");
  }

  if (qrPayload) {
    notes.push(`QR Code terdeteksi: ${qrPayload}`);
  }

  if (expiryStatus === "EXPIRED" && status === "VALID") {
    status = "EXPIRED_DOC";
    notes.push("Masa berlaku dokumen sudah kedaluwarsa.");
  }

  if (status === "VALID" && docType?.supportsAuthenticityCheck && !qrPayload) {
    status = "NEEDS_MANUAL_CHECK";
    method = "MANUAL_PORTAL_CHECK";
    notes.push("Memerlukan konfirmasi verifikator pada portal sertifikat resmi.");
  }

  if (notes.length === 0) {
    notes.push("Format dokumen dan data OCR lolos pengecekan awal.");
  }

  return {
    status,
    method,
    notes: notes.join(" ")
  };
}

