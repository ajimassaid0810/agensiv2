import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { buildVesselWhere } from "@/lib/partner-scope";
import { logAudit, requirePermissionApi } from "@/lib/rbac";

/**
 * Record sign-off details (date, port, reason) on a completed service record.
 * Only these fields can change here: vessel, crew, rank and sign-on data are never
 * edited, so the historical assignment itself is preserved.
 */
export async function PATCH(request, context) {
  const { error, session } = await requirePermissionApi("assignment:manage");
  if (error) return error;
  const { id } = await context.params;

  const existing = await prisma.assignment.findFirst({
    where: { id, tenantId: session.tenantId, vessel: buildVesselWhere(session) },
    select: { id: true, status: true, assignmentCode: true, actualSignOnDate: true, plannedSignOnDate: true }
  });
  if (!existing) return NextResponse.json({ error: "Service record not found." }, { status: 404 });
  if (existing.status !== "SIGNED_OFF") {
    return NextResponse.json(
      { error: "Sign-off details can only be recorded for completed (signed-off) services." },
      { status: 400 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const data = {};
  if (body.signOffPort !== undefined) data.signOffPort = String(body.signOffPort || "").trim().slice(0, 120) || null;
  if (body.signOffReason !== undefined) data.signOffReason = String(body.signOffReason || "").trim().slice(0, 300) || null;
  if (body.actualSignOffDate !== undefined) {
    const d = body.actualSignOffDate ? new Date(body.actualSignOffDate) : null;
    if (d && Number.isNaN(d.getTime())) return NextResponse.json({ error: "Invalid sign-off date." }, { status: 400 });
    const signOn = existing.actualSignOnDate || existing.plannedSignOnDate;
    if (d && signOn && d < new Date(signOn)) {
      return NextResponse.json({ error: "Sign-off date cannot be before the sign-on date." }, { status: 400 });
    }
    data.actualSignOffDate = d;
  }

  const updated = await prisma.assignment.update({ where: { id: existing.id }, data });

  await logAudit({
    tenantId: session.tenantId,
    actorUserId: session.user.id,
    action: "SERVICE_SIGN_OFF_DETAILS_UPDATED",
    entityType: "Assignment",
    entityId: existing.id,
    metadata: { assignmentCode: existing.assignmentCode, fields: Object.keys(data) }
  });

  return NextResponse.json({ assignment: updated });
}
