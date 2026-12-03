import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { SCHEDULE_INCLUDE, ScheduleError, applyScheduleAction, buildScheduleWhere } from "@/lib/crew-scheduling";
import { logAudit, requirePermissionApi } from "@/lib/rbac";

export async function PATCH(request, context) {
  const { error, session } = await requirePermissionApi("assignment:manage");
  if (error) return error;
  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  const action = String(body.action || "SAVE").toUpperCase();
  try {
    const schedule = await prisma.$transaction(async (tx) => {
      const current = await tx.crewSchedule.findFirst({
        where: { AND: [{ id }, { tenantId: session.tenantId }, buildScheduleWhere(session)] },
        include: SCHEDULE_INCLUDE
      });
      if (!current) throw new ScheduleError("Schedule not found.", 404);
      return applyScheduleAction(tx, { session, schedule: current, action, body });
    });
    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: `CREW_SCHEDULE_${action}`,
      entityType: "CrewSchedule",
      entityId: id,
      metadata: { status: schedule.status, crewCode: schedule.crew.crewCode, assignmentId: schedule.assignmentId }
    });
    return NextResponse.json({ ok: true, schedule });
  } catch (err) {
    if (err instanceof ScheduleError) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error("Crew scheduling error:", err);
    return NextResponse.json({ error: "Failed to update the schedule." }, { status: 500 });
  }
}
