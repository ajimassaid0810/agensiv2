import { prisma } from "./db";

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function sanitizeHexColor(value, fallback = "#0F4C81") {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed : fallback;
}

export function getTenantBrandingVars(settings) {
  return {
    "--brand-primary": sanitizeHexColor(settings?.primaryColor, "#17803A"),
    "--brand-secondary": sanitizeHexColor(settings?.secondaryColor, "#7CC62A")
  };
}

/**
 * Resolve tenant branding for public/login surfaces via query code or request Host header.
 */
export async function resolvePublicTenant({ host, tenantCode } = {}) {
  if (tenantCode) {
    const byCode = await prisma.tenant.findUnique({
      where: { code: String(tenantCode).trim().toLowerCase() },
      include: { settings: true }
    });
    if (byCode) return byCode;
  }

  if (host) {
    const cleanHost = String(host).split(":")[0].toLowerCase();
    const byDomain = await prisma.tenant.findUnique({
      where: { customDomain: cleanHost },
      include: { settings: true }
    });
    if (byDomain) return byDomain;
  }

  return prisma.tenant.findFirst({
    where: { isActive: true },
    orderBy: { createdAt: "asc" },
    include: { settings: true }
  });
}

