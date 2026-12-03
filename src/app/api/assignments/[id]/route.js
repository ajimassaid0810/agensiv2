import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { buildAssignmentWhere } from "@/lib/partner-scope";
import { requirePermissionApi } from "@/lib/rbac";

export async function GET(_request, context) {
  const { error, session } = await requirePermissionApi("assignment:view");
  if (error) return error;

  const { id } = await context.params;
  const assignment = await prisma.assignment.findFirst({
    where: {
      AND: [{ id }, { tenantId: session.tenantId }, buildAssignmentWhere(session)]
    },
    include: {
      crew: true,
      vessel: { include: { principal: true } },
      rank: true,
      overrideBy: { select: { id: true, fullName: true } }
    }
  });

  if (!assignment) {
    return NextResponse.json({ error: "Assignment tidak ditemukan." }, { status: 404 });
  }

  return NextResponse.json({ assignment });
}

