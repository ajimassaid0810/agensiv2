import { redirect } from "next/navigation";
import AssignmentsListClient from "@/components/assignments/AssignmentsListClient";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  buildAssignmentWhere,
  buildCrewWhere,
  buildVesselWhere
} from "@/lib/partner-scope";
import { hasPermission } from "@/lib/rbac";

export default async function AssignmentsPage({ searchParams }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasPermission(session, "assignment:view")) redirect("/");

  const sp = (await searchParams) || {};
  const initialCrewId = sp.crewId ? String(sp.crewId) : "";

  const [assignments, crews, vessels, ranks] = session.tenantId
    ? await Promise.all([
        prisma.assignment.findMany({
          where: {
            AND: [{ tenantId: session.tenantId }, buildAssignmentWhere(session)]
          },
          orderBy: [{ plannedSignOnDate: "asc" }, { createdAt: "desc" }],
          include: {
            crew: {
              select: { id: true, crewCode: true, fullName: true, phone: true }
            },
            vessel: {
              select: {
                id: true,
                name: true,
                vesselType: true,
                principal: { select: { id: true, name: true } }
              }
            },
            rank: { select: { id: true, code: true, name: true } }
          }
        }),
        prisma.crewProfile.findMany({
          where: {
            AND: [
              { tenantId: session.tenantId },
              { operationalStatus: { not: "INACTIVE" } },
              buildCrewWhere(session)
            ]
          },
          orderBy: { fullName: "asc" },
          select: { id: true, crewCode: true, fullName: true, currentRankId: true }
        }),
        prisma.vessel.findMany({
          where: {
            AND: [{ tenantId: session.tenantId }, { isActive: true }, buildVesselWhere(session)]
          },
          orderBy: { name: "asc" },
          include: { principal: { select: { id: true, name: true } } }
        }),
        prisma.rank.findMany({
          where: { tenantId: session.tenantId, isActive: true },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          select: { id: true, code: true, name: true }
        })
      ])
    : [[], [], [], []];

  return (
    <AssignmentsListClient
      initialAssignments={assignments}
      crews={crews}
      vessels={vessels}
      ranks={ranks}
      initialCrewId={initialCrewId}
      canManage={hasPermission(session, "assignment:manage")}
    />
  );
}

