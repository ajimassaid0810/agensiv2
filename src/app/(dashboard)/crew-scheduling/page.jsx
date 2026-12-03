import { redirect } from "next/navigation";
import CrewSchedulingClient from "@/components/crew-scheduling/CrewSchedulingClient";
import { getSession } from "@/lib/auth";
import { SCHEDULE_INCLUDE, buildScheduleWhere } from "@/lib/crew-scheduling";
import { prisma } from "@/lib/db";
import { buildVesselWhere } from "@/lib/partner-scope";
import { hasPermission } from "@/lib/rbac";

export default async function CrewSchedulingPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasPermission(session, "assignment:view")) redirect("/");

  const [schedules, vessels, ranks] = session.tenantId
    ? await Promise.all([
        prisma.crewSchedule.findMany({
          where: { AND: [{ tenantId: session.tenantId }, buildScheduleWhere(session)] },
          orderBy: [{ updatedAt: "desc" }],
          include: SCHEDULE_INCLUDE
        }),
        prisma.vessel.findMany({
          where: { AND: [{ tenantId: session.tenantId, isActive: true }, buildVesselWhere(session)] },
          orderBy: { name: "asc" },
          select: { id: true, name: true, principalId: true }
        }),
        prisma.rank.findMany({
          where: { tenantId: session.tenantId, isActive: true },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          select: { id: true, name: true }
        })
      ])
    : [[], [], []];

  return (
    <CrewSchedulingClient
      initial={JSON.parse(JSON.stringify(schedules))}
      vessels={vessels}
      ranks={ranks}
      canManage={hasPermission(session, "assignment:manage")}
    />
  );
}
