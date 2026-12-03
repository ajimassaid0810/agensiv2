export const DOCUMENT_CATEGORIES = [
  { value: "IDENTITY", label: "Identitas" },
  { value: "CERTIFICATE_COC", label: "Sertifikat Kompetensi (COC)" },
  { value: "CERTIFICATE_COP", label: "Sertifikat Keahlian (COP / STCW)" },
  { value: "MEDICAL", label: "Kesehatan (MCU / Vaksin)" },
  { value: "VISA_TRAVEL", label: "Visa & Perjalanan" },
  { value: "OTHER", label: "Lainnya" }
];

export const RANK_DEPARTMENTS = [
  { value: "DECK", label: "Deck" },
  { value: "ENGINE", label: "Engine" },
  { value: "CATERING", label: "Catering" },
  { value: "OTHER", label: "Lainnya" }
];

export const VESSEL_TYPES = [
  { value: "BULK_CARRIER", label: "Bulk Carrier" },
  { value: "OIL_TANKER", label: "Oil Tanker" },
  { value: "CHEMICAL_TANKER", label: "Chemical Tanker" },
  { value: "CONTAINER", label: "Container" },
  { value: "TUG_BARGE", label: "Tug & Barge" },
  { value: "OFFSHORE", label: "Offshore / AHTS" },
  { value: "GENERAL_CARGO", label: "General Cargo" },
  { value: "PASSENGER", label: "Passenger / Cruise" },
  { value: "OTHER", label: "Lainnya" }
];

export function buildMatrixScopeKey(principalId, vesselType) {
  const p = principalId ? String(principalId).trim() : "ALL";
  const v = vesselType ? String(vesselType).trim() : "ALL";
  return `${p}::${v}`;
}

