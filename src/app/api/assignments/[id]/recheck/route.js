import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { buildAssignmentWhere } from "@/lib/partner-scope";
import { requirePermissionApi } from "@/lib/rbac";
import { evaluateAssignmentReadiness } from "@/lib/readiness";

export async function POST(_request, context) {
  const { error, session } = await requirePermissionApi("assignment:view");
  if (error) return error;

  const { id } = await context.params;
  const existing = await prisma.assignment.findFirst({
    where: {
      AND: [{ id }, { tenantId: session.tenantId }, buildAssignmentWhere(session)]
    },
    select: { id: true }
  });
  if (!existing) {
    return NextResponse.json({ error: "Assignment tidak ditemukan." }, { status: 404 });
  }

  const updated = await evaluateAssignmentReadiness(prisma, existing.id);
  return NextResponse.json({ assignment: updated });
}

