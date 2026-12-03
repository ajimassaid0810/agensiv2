import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { SCHEDULE_INCLUDE, buildScheduleWhere } from "@/lib/crew-scheduling";
import { requirePermissionApi } from "@/lib/rbac";

export async function GET(request) {
  const { error, session } = await requirePermissionApi("assignment:view");
  if (error) return error;
  if (!session.tenantId) return NextResponse.json({ schedules: [] });
  const sp = new URL(request.url).searchParams;
  const status = sp.get("status") || "";
  const q = (sp.get("search") || "").trim();
  const schedules = await prisma.crewSchedule.findMany({
    where: {
      AND: [
        { tenantId: session.tenantId },
        buildScheduleWhere(session),
        ...(status ? [{ status }] : []),
        ...(q ? [{ OR: [{ crew: { fullName: { contains: q } } }, { crew: { crewCode: { contains: q } } }] }] : [])
      ]
    },
    orderBy: [{ updatedAt: "desc" }],
    include: SCHEDULE_INCLUDE
  });
  return NextResponse.json({ schedules });
}
