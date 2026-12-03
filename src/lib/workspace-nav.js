/**
 * Horizontal workspace navigation (ribbon style), used by Ship Owner workspaces that
 * opt in via HORIZONTAL_NAV_WORKSPACES. Other workspaces keep the classic sidebar.
 *
 * Every menu points at an existing module route where one exists; sub-tabs group
 * existing pages under one menu (no module is duplicated).
 */

// Ship Owner codes (Principal.code) that use the horizontal navigation.
export const HORIZONTAL_NAV_WORKSPACES = ["royal-caribbean"];

export function usesHorizontalNav(activePartner) {
  return Boolean(activePartner?.code && HORIZONTAL_NAV_WORKSPACES.includes(activePartner.code));
}

/**
 * key      : stable id, also used for the icon lookup in the client shell
 * tabs     : sub-pages of the menu (first permitted tab is the menu's landing page)
 * match    : path prefixes that mark the menu as active
 */
export const WORKSPACE_MENUS = [
  {
    key: "dashboard",
    label: "Dashboard",
    match: ["/"],
    exact: true,
    tabs: [{ label: "Dashboard", href: "/", perm: "dashboard:view" }]
  },
  {
    key: "recruitment",
    label: "Recruitment",
    match: ["/recruitment"],
    tabs: [{ label: "Candidates", href: "/recruitment", perm: "recruitment:view" }]
  },
  {
    key: "crew",
    label: "Crew Management",
    match: ["/crew-management", "/crews"],
    submenu: "vertical",
    tabs: [
      { key: "database", label: "Crew Database", href: "/crew-management/database", perm: "crew:view" },
      {
        key: "profile",
        label: "Crew Profile",
        href: "/crew-management/profile",
        perm: "crew:view",
        match: ["/crew-management/profile", "/crews"]
      },
      { key: "family", label: "Family & Emergency Contacts", href: "/crew-management/family", perm: "crew:family_view" },
      { key: "service", label: "Service History", href: "/crew-management/service-history", perm: "crew:view" }
    ]
  },
  {
    key: "operations",
    label: "Crew Operations",
    match: ["/assignments", "/crew-scheduling"],
    tabs: [
      { label: "Crew Scheduling", href: "/crew-scheduling", perm: "assignment:view" },
      { label: "Sign-On & Gate", href: "/assignments", perm: "assignment:view" }
    ]
  },
  {
    key: "visa",
    label: "Visa Management",
    match: ["/visa"],
    tabs: [{ label: "Visa Status", href: "/visa", perm: "document:view" }]
  },
  {
    key: "medical",
    label: "Medical Management",
    match: ["/medical"],
    tabs: [{ label: "Medical Status", href: "/medical", perm: "document:view" }]
  },
  {
    key: "documents",
    label: "Document Management",
    match: ["/verifications", "/monitoring"],
    tabs: [
      { label: "Verification Queue", href: "/verifications", perm: "verification:view" },
      { label: "Expiry Monitoring", href: "/monitoring/expiry", perm: "expiry:view" }
    ]
  },
  {
    key: "finance",
    label: "Financial Management",
    match: ["/finance"],
    tabs: [{ label: "Crew Wages", href: "/finance", perm: "assignment:view" }]
  },
  {
    key: "reports",
    label: "Reports",
    match: ["/reports"],
    tabs: [{ label: "Reports", href: "/reports", perm: "report:view" }]
  },
  {
    key: "settings",
    label: "Settings",
    match: ["/master", "/contracts", "/settings", "/admin"],
    tabs: [
      { label: "Document Requirements", href: "/master/document-matrix", perm: "master:view", match: ["/master/document-matrix"] },
      { label: "Master Data", href: "/master/document-types", perm: "master:view", match: ["/master/document-types", "/master/ranks", "/master/principals"] },
      { label: "Contract Templates", href: "/contracts/templates", perm: "contract_template:manage" },
      { label: "Users", href: "/settings/users", perm: "settings:users_manage" },
      { label: "Roles & Permissions", href: "/settings/roles", perm: "settings:roles_manage" },
      { label: "Business Rules", href: "/settings/customization", perm: "settings:custom_fields" },
      { label: "Branding", href: "/settings/branding", perm: "settings:branding" },
      { label: "Tenants", href: "/admin/tenants", perm: "__superadmin__" }
    ]
  }
];

function can(perm, { permissions = [], isSuperadmin = false }) {
  if (isSuperadmin) return true;
  if (perm === "__superadmin__") return false;
  return !perm || permissions.includes(perm);
}

/** Resolve menus for a user: permitted tabs, landing href, and enabled state. */
export function resolveWorkspaceMenus(access) {
  return WORKSPACE_MENUS.map((menu) => {
    const tabs = menu.tabs.filter((t) => can(t.perm, access));
    return { ...menu, tabs, href: tabs[0]?.href || null, enabled: tabs.length > 0 };
  });
}

function pathMatches(pathname, prefix, exact = false) {
  if (exact || prefix === "/") return pathname === prefix;
  return pathname === prefix || pathname.startsWith(prefix + "/");
}

export function findActiveMenu(menus, pathname) {
  return menus.find((m) => m.match.some((p) => pathMatches(pathname, p, m.exact))) || null;
}

export function isTabActive(tab, pathname) {
  return (tab.match || [tab.href]).some((p) => pathMatches(pathname, p));
}
