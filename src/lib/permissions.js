import catalog from "../../prisma/permissions-catalog.json";

export const PERMISSIONS_CATALOG = catalog.permissions;
export const DEFAULT_ROLE_PRESETS = catalog.defaultRoles;
export const ALL_PERMISSION_KEYS = catalog.permissions.map((p) => p.key);

/**
 * Group permission entries by module in deterministic sortOrder.
 */
export function groupPermissionsByModule(permissions = PERMISSIONS_CATALOG) {
  const groups = new Map();
  const sorted = [...permissions].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  for (const perm of sorted) {
    if (!groups.has(perm.module)) {
      groups.set(perm.module, []);
    }
    groups.get(perm.module).push(perm);
  }

  return Array.from(groups.entries()).map(([moduleName, items]) => ({
    module: moduleName,
    permissions: items
  }));
}

