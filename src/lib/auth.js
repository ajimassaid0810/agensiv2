import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { prisma } from "./db";
import { ACTIVE_PARTNER_COOKIE } from "./partner-scope";
import { ALL_PERMISSION_KEYS } from "./permissions";

export const SESSION_COOKIE_NAME = "cms_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days
const SESSION_VERSION = 2;

function getJwtSecret() {
  const raw = process.env.AUTH_SECRET || "dev-fallback-secret-change-me-32chars";
  return new TextEncoder().encode(raw);
}

export async function hashPassword(password) {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}

export async function signSessionToken(payload) {
  return new SignJWT({ ...payload, sv: SESSION_VERSION })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getJwtSecret());
}

export async function verifySessionToken(token) {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    return payload;
  } catch {
    return null;
  }
}

export async function setSessionCookie(token) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
  cookieStore.delete(ACTIVE_PARTNER_COOKIE);
}

/**
 * Resolve active authenticated session with live role, permission, and Business Partner scope data.
 */
export async function getSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const payload = await verifySessionToken(token);
  if (!payload?.userId || payload.sv !== SESSION_VERSION) return null;

  const user = await prisma.user.findUnique({
    where: { id: String(payload.userId) },
    include: {
      tenant: { include: { settings: true } },
      role: {
        include: {
          permissions: {
            include: { permission: true }
          }
        }
      },
      partnerAccesses: {
        select: { principalId: true }
      }
    }
  });

  if (!user || !user.isActive) return null;
  if (user.tenant && !user.tenant.isActive && !user.isPlatformSuperadmin) {
    return null;
  }

  let effectivePermissions = [];
  if (user.isPlatformSuperadmin) {
    effectivePermissions = [...ALL_PERMISSION_KEYS];
  } else if (user.role && user.role.isActive) {
    effectivePermissions = user.role.permissions.map((rp) => rp.permission.key);
  }

  let activeTenant = user.tenant;
  if (user.isPlatformSuperadmin) {
    const selectedTenantId = cookieStore.get("superadmin_tenant_id")?.value;
    if (selectedTenantId) {
      activeTenant = await prisma.tenant.findUnique({
        where: { id: selectedTenantId },
        include: { settings: true }
      });
    }
    if (!activeTenant) {
      activeTenant = await prisma.tenant.findFirst({
        orderBy: { createdAt: "asc" },
        include: { settings: true }
      });
    }
  }

  // Resolve Business Partner access list for active tenant
  const allTenantPartners = activeTenant?.id
    ? await prisma.principal.findMany({
        where: { tenantId: activeTenant.id, isActive: true },
        orderBy: { name: "asc" },
        select: { id: true, code: true, name: true, country: true }
      })
    : [];

  const isAllPartnersUser =
    user.isPlatformSuperadmin || user.partnerAccessMode === "ALL_PARTNERS";

  const assignedIdSet = new Set(user.partnerAccesses.map((pa) => pa.principalId));
  const accessiblePartners = isAllPartnersUser
    ? allTenantPartners
    : allTenantPartners.filter((p) => assignedIdSet.has(p.id));

  const allowedPrincipalIds = isAllPartnersUser
    ? "ALL"
    : accessiblePartners.map((p) => p.id);

  // Validate active partner cookie strictly against accessiblePartners (anti-spoofing)
  const rawActiveCookie = cookieStore.get(ACTIVE_PARTNER_COOKIE)?.value || null;
  let activePartnerId = null;
  let activePartner = null;

  if (rawActiveCookie === "ALL") {
    if (
      isAllPartnersUser ||
      (accessiblePartners.length > 1 && effectivePermissions.includes("partner:view_all"))
    ) {
      activePartnerId = "ALL";
    }
  } else if (rawActiveCookie) {
    const matched = accessiblePartners.find((p) => p.id === rawActiveCookie);
    if (matched) {
      activePartnerId = matched.id;
      activePartner = matched;
    }
  }

  return {
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      isPlatformSuperadmin: user.isPlatformSuperadmin,
      partnerAccessMode: isAllPartnersUser ? "ALL_PARTNERS" : "SELECTED_PARTNERS",
      roleId: user.roleId,
      roleName: user.isPlatformSuperadmin
        ? "Platform Superadmin"
        : user.role?.name || "Tanpa Role",
      roleCode: user.isPlatformSuperadmin
        ? "PLATFORM_SUPERADMIN"
        : user.role?.code || null
    },
    tenantId: activeTenant?.id || null,
    tenant: activeTenant,
    permissions: effectivePermissions,
    allowedPrincipalIds,
    accessiblePartners,
    activePartnerId,
    activePartner
  };
}
