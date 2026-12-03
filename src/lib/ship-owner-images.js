import fs from "node:fs";
import path from "node:path";

/**
 * Ship Owner logos.
 *
 * Logos live in /public/images/ship-owner-logos. Each file is matched to a Ship Owner
 * by keywords in its filename (see LOGO_PATTERNS). To change a logo, replace the file
 * or drop a new one whose name contains the Ship Owner keyword — no code change needed.
 *
 * Files that match no Ship Owner (or more than one) are NOT used and are reported in the
 * server log, so a logo is never assigned to the wrong company. A Ship Owner without a
 * matching logo shows a neutral ship icon.
 */

const LOGOS_DIR = path.join(process.cwd(), "public", "images", "ship-owner-logos");
const PUBLIC_PREFIX = "/images/ship-owner-logos/";
const IMAGE_EXT = /\.(svg|png|webp|avif|jpe?g)$/i;

// Display order on the Main Menu (others follow alphabetically)
export const SHIP_OWNER_ORDER = ["royal-caribbean", "cosco", "nyk", "eagle-bulk"];

// Ship Owner code -> filename keywords
const LOGO_PATTERNS = {
  "royal-caribbean": /royal|caribbean|\brcg\b/i,
  cosco: /cosco/i,
  nyk: /\bnyk\b|nyk[-_ ]|nippon[-_ ]?yusen/i,
  "eagle-bulk": /eagle/i
};

function scanLogos() {
  let files = [];
  try {
    files = fs.readdirSync(LOGOS_DIR).filter((f) => IMAGE_EXT.test(f));
  } catch {
    return {};
  }

  const byCode = {};
  const unmatched = [];
  for (const file of files.sort()) {
    const base = file.replace(IMAGE_EXT, "");
    const hits = Object.keys(LOGO_PATTERNS).filter((code) => LOGO_PATTERNS[code].test(base));
    if (hits.length === 1 && !byCode[hits[0]]) {
      byCode[hits[0]] = PUBLIC_PREFIX + encodeURIComponent(file);
    } else {
      unmatched.push(file);
    }
  }
  if (unmatched.length > 0) {
    console.warn(
      `[ship-owner-logos] Unmatched files in public/images/ship-owner-logos (not used): ${unmatched.join(", ")}`
    );
  }
  return byCode;
}

/** Attach logoUrl (or null) to each Ship Owner, scanning the folder once. */
export function withShipOwnerImages(partners) {
  const byCode = scanLogos();
  return partners.map((p) => ({
    ...p,
    logoUrl: byCode[String(p.code || "").toLowerCase()] || null
  }));
}

/** Logo URL for a single Ship Owner code, or null. */
export function getShipOwnerLogo(code) {
  return scanLogos()[String(code || "").toLowerCase()] || null;
}

export function sortShipOwners(partners) {
  const rank = (p) => {
    const i = SHIP_OWNER_ORDER.indexOf(String(p.code || "").toLowerCase());
    return i === -1 ? SHIP_OWNER_ORDER.length : i;
  };
  return [...partners].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}
