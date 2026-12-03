import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { usesHorizontalNav } from "@/lib/workspace-nav";

/**
 * Page guard for the Crew Management module. The module belongs to the Ship Owner
 * workspaces with the horizontal navigation (Royal Caribbean Group); other workspaces
 * keep their existing crew pages and are sent there.
 */
export async function requireCrewManagement(permission = "crew:view") {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!session.activePartnerId || session.activePartnerId === "ALL") redirect("/partners");
  if (!usesHorizontalNav(session.activePartner)) redirect("/crews");
  if (!hasPermission(session, permission)) redirect("/");
  return session;
}
