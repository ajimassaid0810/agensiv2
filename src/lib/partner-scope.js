import { hasPermission } from "./rbac";

export const ACTIVE_PARTNER_COOKIE = "cms_active_partner_id";

/**
 * Resolve which Principal IDs the current user is allowed to access (`"ALL"` or string[]),
 * and which single partner (or `"ALL"`) is currently active in their workspace.
 */
export function getTargetPrincipalIds(session) {
  if (!session) return [];
  const allowed = session.allowedPrincipalIds; // "ALL" | string[]
  const activeId = session.activePartnerId; // null | "ALL" | principalId

  if (allowed === "ALL") {
    if (!activeId || activeId === "ALL") return null; // null = no restriction
    return [activeId];
  }

  const allowedSet = new Set(Array.isArray(allowed) ? allowed : []);
  if (activeId && activeId !== "ALL" && allowedSet.has(activeId)) {
    return [activeId];
  }

  // In "ALL" (Mode Semua Partner Saya) or fallback, restrict strictly to user's allowed list
  return Array.from(allowedSet);
}

export function canAccessPrincipal(session, principalId) {
  if (!session || !principalId) return false;
  if (session.allowedPrincipalIds === "ALL") return true;
  return (
    Array.isArray(session.allowedPrincipalIds) &&
    session.allowedPrincipalIds.includes(principalId)
  );
}

export function buildPrincipalWhere(session) {
  const targetIds = getTargetPrincipalIds(session);
  if (targetIds === null) return {};
  return { id: { in: targetIds } };
}

export function buildVesselWhere(session) {
  const targetIds = getTargetPrincipalIds(session);
  if (targetIds === null) return {};
  return { principalId: { in: targetIds } };
}

export function buildAssignmentWhere(session) {
  const vesselWhere = buildVesselWhere(session);
  if (Object.keys(vesselWhere).length === 0) return {};
  return { vessel: vesselWhere };
}

export function buildCrewWhere(session) {
  const targetIds = getTargetPrincipalIds(session);
  if (targetIds === null) return {};

  const conditions = [
    { partnerLinks: { some: { principalId: { in: targetIds } } } },
    { assignments: { some: { vessel: { principalId: { in: targetIds } } } } }
  ];

  const sharedPoolOn = session.tenant?.settings?.sharedCrewPoolEnabled ?? true;
  if (sharedPoolOn && hasPermission(session, "crew:view_shared_pool")) {
    conditions.push({
      operationalStatus: "STANDBY",
      poolVisibility: "AGENCY_POOL"
    });
  }

  return { OR: conditions };
}

export function buildSubmissionWhere(session) {
  const targetIds = getTargetPrincipalIds(session);
  if (targetIds === null) return {};

  const conditions = [{ targetPrincipalId: { in: targetIds } }];
  if (hasPermission(session, "verification:view_unassigned")) {
    conditions.push({ targetPrincipalId: null });
  }
  return { OR: conditions };
}

