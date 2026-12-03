import { sanitizeHexColor } from "./tenant";

const VALID_ENTITIES = new Set(["CREW", "DOCUMENT"]);
const VALID_TYPES = new Set(["text", "number", "date", "select", "boolean"]);

export function parseCustomFieldsSchema(raw) {
  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      return [];
    }
  }

  const seenKeys = new Set();
  const normalized = [];

  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const label = String(item.label || "").trim().slice(0, 60);
    const rawKey = String(item.key || label)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, "_")
      .replace(/^_+|_+$/g, "");

    if (!label || !rawKey) continue;
    const entity = VALID_ENTITIES.has(item.entity) ? item.entity : "CREW";
    const uniqueKey = `${entity}:${rawKey}`;
    if (seenKeys.has(uniqueKey)) continue;
    seenKeys.add(uniqueKey);

    const type = VALID_TYPES.has(item.type) ? item.type : "text";
    const options =
      type === "select"
        ? (Array.isArray(item.options)
            ? item.options
            : String(item.options || "").split(",")
          )
            .map((o) => String(o || "").trim())
            .filter(Boolean)
            .slice(0, 30)
        : [];

    normalized.push({
      key: rawKey,
      label,
      entity,
      type,
      options,
      required: Boolean(item.required)
    });
  }

  return normalized;
}

export function sanitizeCodePrefix(raw, fallback) {
  const cleaned = String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);
  return cleaned || fallback;
}

export function sanitizeDomain(raw) {
  if (!raw) return null;
  const cleaned = String(raw)
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/[^a-z0-9.-]/g, "");
  return cleaned || null;
}

export function buildCustomizationUpdateData(
  body,
  { existingSettings, allowBranding = false, allowCustomFields = false }
) {
  const data = {};

  if (allowBranding) {
    if (body?.appName !== undefined) {
      const appName = String(body.appName || "").trim();
      if (!appName) {
        return { error: "Nama aplikasi wajib diisi." };
      }
      data.appName = appName;
    }
    if (body?.logoUrl !== undefined) {
      data.logoUrl = body.logoUrl ? String(body.logoUrl).trim() : null;
    }
    if (body?.letterheadLogoUrl !== undefined) {
      data.letterheadLogoUrl = body.letterheadLogoUrl
        ? String(body.letterheadLogoUrl).trim()
        : null;
    }
    if (body?.customDomain !== undefined) {
      data.customDomain = sanitizeDomain(body.customDomain);
    }
    if (body?.primaryColor !== undefined) {
      data.primaryColor = sanitizeHexColor(
        body.primaryColor,
        existingSettings?.primaryColor || "#0F4C81"
      );
    }
    if (body?.secondaryColor !== undefined) {
      data.secondaryColor = sanitizeHexColor(
        body.secondaryColor,
        existingSettings?.secondaryColor || "#0EA5E9"
      );
    }
    if (body?.sharedCrewPoolEnabled !== undefined) {
      data.sharedCrewPoolEnabled = Boolean(body.sharedCrewPoolEnabled);
    }
    if (body?.strictSignonGate !== undefined) {
      data.strictSignonGate = Boolean(body.strictSignonGate);
    }
    if (body?.expiryWarningDays !== undefined) {
      const warn = Math.max(7, Math.min(365, Number(body.expiryWarningDays || 90)));
      data.expiryWarningDays = Number.isFinite(warn) ? Math.round(warn) : 90;
    }
    if (body?.expiryCriticalDays !== undefined) {
      const crit = Math.max(1, Math.min(180, Number(body.expiryCriticalDays || 30)));
      data.expiryCriticalDays = Number.isFinite(crit) ? Math.round(crit) : 30;
    }
    if (
      data.expiryWarningDays !== undefined &&
      data.expiryCriticalDays !== undefined &&
      data.expiryCriticalDays >= data.expiryWarningDays
    ) {
      return {
        error: "Ambang hari Warning harus lebih besar daripada ambang hari Critical."
      };
    }
    if (body?.crewCodePrefix !== undefined) {
      data.crewCodePrefix = sanitizeCodePrefix(body.crewCodePrefix, "CRW");
    }
    if (body?.contractNumberPrefix !== undefined) {
      data.contractNumberPrefix = sanitizeCodePrefix(body.contractNumberPrefix, "SEA");
    }
  }

  if (allowCustomFields && body?.customFieldsSchema !== undefined) {
    const cleanedFields = parseCustomFieldsSchema(body.customFieldsSchema);
    data.customFieldsSchema = JSON.stringify(cleanedFields);
  }

  return { data };
}

