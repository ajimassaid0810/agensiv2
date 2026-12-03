import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { daysUntilDate } from "@/lib/expiry";
import { buildCrewWhere } from "@/lib/partner-scope";
import { requirePermissionApi } from "@/lib/rbac";

const OP_PRIORITY = { ONBOARD: 0, ASSIGNED: 1, STANDBY: 2, INACTIVE: 3 };

export async function GET(request) {
  const { error, session } = await requirePermissionApi("expiry:view");
  if (error) return error;

  if (!session.tenantId) return NextResponse.json({ items: [] });

  const { searchParams } = new URL(request.url);
  const filter = searchParams.get("filter") || "ALL"; // ALL | EXPIRED | URGENT_7 | CRITICAL_30 | WARNING_90

  const docs = await prisma.crewDocument.findMany({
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
  });

  const now = new Date();
  const items = docs
    .map((d) => {
      const daysRemaining = daysUntilDate(d.expiryDate, now);
      return {
        ...d,
        daysRemaining,
        latestAlert: d.expiryAlerts[0] || null
      };
    })
    .filter((d) => {
      if (filter === "EXPIRED") return d.daysRemaining <= 0;
      if (filter === "URGENT_7") return d.daysRemaining > 0 && d.daysRemaining <= 7;
      if (filter === "CRITICAL_30") return d.daysRemaining > 0 && d.daysRemaining <= 30;
      if (filter === "WARNING_90") return d.daysRemaining > 0 && d.daysRemaining <= 90;
      return true;
    })
    .sort((a, b) => {
      const pA = OP_PRIORITY[a.crew.operationalStatus] ?? 9;
      const pB = OP_PRIORITY[b.crew.operationalStatus] ?? 9;
      if (pA !== pB) return pA - pB;
      return (a.daysRemaining ?? 9999) - (b.daysRemaining ?? 9999);
    });

  return NextResponse.json({ items });
}

