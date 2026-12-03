import { redirect } from "next/navigation";
import ExpiryMonitorClient from "@/components/monitoring/ExpiryMonitorClient";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { daysUntilDate } from "@/lib/expiry";
import { buildCrewWhere } from "@/lib/partner-scope";
import { hasPermission } from "@/lib/rbac";

const OP_PRIORITY = { ONBOARD: 0, ASSIGNED: 1, STANDBY: 2, INACTIVE: 3 };

export default async function ExpiryMonitoringPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasPermission(session, "expiry:view")) redirect("/");

  const docs = session.tenantId
    ? await prisma.crewDocument.findMany({
        where: {
          tenantId: session.tenantId,
          isCurrent: true,
          expiryDate: { not: null },
          expiryStatus: { in: ["EXPIRED", "CRITICAL", "WARNING"] },
          crew: buildCrewWhere(session)
        },
        include: {
          documentType: { select: { id: true, code: true, name: true } },
          crew: {
            select: {
              id: true,
              crewCode: true,
              fullName: true,
              phone: true,
              operationalStatus: true,
              currentRank: { select: { name: true, code: true } },
              partnerLinks: {
                select: {
                  principalId: true,
                  principal: { select: { id: true, name: true, code: true } }
                }
              }
            }
          },
          expiryAlerts: {
            orderBy: { createdAt: "desc" },
            take: 1
          }
        }
      })
    : [];

  const now = new Date();
  const items = docs
    .map((d) => ({
      ...d,
      daysRemaining: daysUntilDate(d.expiryDate, now),
      latestAlert: d.expiryAlerts[0] || null
    }))
    .sort((a, b) => {
      const pA = OP_PRIORITY[a.crew.operationalStatus] ?? 9;
      const pB = OP_PRIORITY[b.crew.operationalStatus] ?? 9;
      if (pA !== pB) return pA - pB;
      return (a.daysRemaining ?? 9999) - (b.daysRemaining ?? 9999);
    });

  return (
    <ExpiryMonitorClient
      initialItems={items}
      canAcknowledge={hasPermission(session, "expiry:acknowledge")}
      canRequestUpdate={hasPermission(session, "crew:request_update")}
    />
  );
}

