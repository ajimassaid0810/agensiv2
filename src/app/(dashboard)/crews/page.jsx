import { redirect } from "next/navigation";
import CrewsListClient from "@/components/crews/CrewsListClient";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { buildCrewWhere } from "@/lib/partner-scope";
import { hasPermission } from "@/lib/rbac";

export default async function CrewsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasPermission(session, "crew:view")) redirect("/");

  const [crews, ranks] = session.tenantId
    ? await Promise.all([
        prisma.crewProfile.findMany({
          where: {
            AND: [{ tenantId: session.tenantId }, buildCrewWhere(session)]
          },
          orderBy: { updatedAt: "desc" },
          include: {
            currentRank: { select: { id: true, code: true, name: true } },
            partnerLinks: {
              select: {
                principalId: true,
                relationshipType: true,
                principal: { select: { id: true, name: true, code: true } }
              }
            },
            documents: {
              where: { isCurrent: true },
              select: { id: true, expiryStatus: true }
            }
          }
        }),
        prisma.rank.findMany({
          where: { tenantId: session.tenantId, isActive: true },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          select: { id: true, code: true, name: true }
        })
      ])
    : [[], []];

  const enriched = crews.map((c) => ({
    ...c,
    docStats: {
      totalActive: c.documents.length,
      expiredCount: c.documents.filter((d) => d.expiryStatus === "EXPIRED").length,
      warningCount: c.documents.filter((d) =>
        ["WARNING", "CRITICAL"].includes(d.expiryStatus)
      ).length
    }
  }));

  return (
    <CrewsListClient
      initialCrews={enriched}
      ranks={ranks}
      tenantCode={session.tenant?.code || ""}
      accessiblePartners={session.accessiblePartners || []}
      activePartnerId={session.activePartnerId}
      canCreate={hasPermission(session, "crew:create")}
      canImport={hasPermission(session, "crew:import")}
    />
  );
}

