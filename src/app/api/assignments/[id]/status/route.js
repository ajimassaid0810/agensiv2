import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { buildAssignmentWhere } from "@/lib/partner-scope";
import { hasPermission, logAudit, requirePermissionApi } from "@/lib/rbac";
import { evaluateAssignmentReadiness } from "@/lib/readiness";

export async function PATCH(request, context) {
  const { error, session } = await requirePermissionApi("assignment:view");
  if (error) return error;

  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  const nextStatus = String(body?.status || "").toUpperCase();

  if (nextStatus === "OVERRIDE") {
    if (!hasPermission(session, "assignment:override_gate")) {
      return NextResponse.json(
        { error: "Diperlukan izin 'assignment:override_gate' untuk override." },
        { status: 403 }
      );
    }
  } else if (!hasPermission(session, "assignment:manage")) {
    return NextResponse.json(
      { error: "Diperlukan izin 'assignment:manage' untuk mengubah status sign-on." },
      { status: 403 }
    );
  }

  const assignment = await prisma.assignment.findFirst({
    where: {
      AND: [{ id }, { tenantId: session.tenantId }, buildAssignmentWhere(session)]
    },
    include: {
      vessel: { include: { principal: true } },
      rank: true,
      tenant: { include: { settings: true } }
    }
  });

  if (!assignment) {
    return NextResponse.json({ error: "Assignment tidak ditemukan." }, { status: 404 });
  }

  if (nextStatus === "OVERRIDE") {
    const reason = String(body?.overrideReason || "").trim();
    if (reason.length < 5) {
      return NextResponse.json(
        { error: "Alasan override wajib diisi (minimal 5 karakter)." },
        { status: 400 }
      );
    }

    const updated = await prisma.assignment.update({
      where: { id: assignment.id },
      data: {
        readinessStatus: "OVERRIDDEN",
        overrideReason: reason,
        overrideByUserId: session.user.id
      }
    });

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "ASSIGNMENT_GATE_OVERRIDDEN",
      entityType: "Assignment",
      entityId: assignment.id,
      metadata: { reason, assignmentCode: assignment.assignmentCode }
    });

    return NextResponse.json({ assignment: updated });
  }

  const strictGate = assignment.tenant?.settings?.strictSignonGate ?? true;
  if (["READY_TO_SIGN_ON", "ONBOARD"].includes(nextStatus)) {
    const fresh = await evaluateAssignmentReadiness(prisma, assignment.id);
    if (strictGate && !["READY", "OVERRIDDEN", "WARNING"].includes(fresh.readinessStatus)) {
      return NextResponse.json(
        {
          error:
            "Strict Gate aktif: Tidak dapat melanjutkan Sign-On karena masih ada dokumen wajib yang kurang, expired, atau masa berlakunya tidak mencukupi."
        },
        { status: 400 }
      );
    }
  }

  const validTransitions = new Set([
    "PLANNED",
    "READY_TO_SIGN_ON",
    "ONBOARD",
    "SIGNED_OFF",
    "CANCELLED"
  ]);
  if (!validTransitions.has(nextStatus)) {
    return NextResponse.json({ error: "Status tujuan tidak valid." }, { status: 400 });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const now = new Date();
    const patch = { status: nextStatus };
    let crewStatus = null;

    if (nextStatus === "READY_TO_SIGN_ON") {
      crewStatus = "ASSIGNED";
    } else if (nextStatus === "ONBOARD") {
      patch.actualSignOnDate = body?.actualSignOnDate ? new Date(body.actualSignOnDate) : now;
      crewStatus = "ONBOARD";
    } else if (nextStatus === "SIGNED_OFF") {
      crewStatus = "STANDBY";
      const signOffDate =
        body?.actualSignOffDate && !Number.isNaN(new Date(body.actualSignOffDate).getTime())
          ? new Date(body.actualSignOffDate)
          : now;
      patch.actualSignOffDate = signOffDate;
      if (body?.signOffPort) patch.signOffPort = String(body.signOffPort).trim().slice(0, 120);
      if (body?.signOffReason) patch.signOffReason = String(body.signOffReason).trim().slice(0, 300);
      await tx.crewSeaService.create({
        data: {
          tenantId: session.tenantId,
          crewId: assignment.crewId,
          vesselName: assignment.vessel.name,
          vesselType: assignment.vessel.vesselType,
          flag: assignment.vessel.flag,
          rankName: assignment.rank.name,
          companyName: assignment.vessel.principal.name,
          signOnDate: assignment.actualSignOnDate || assignment.plannedSignOnDate,
          signOffDate: patch.actualSignOffDate
        }
      });
    } else if (nextStatus === "CANCELLED") {
      crewStatus = "STANDBY";
    }

    const res = await tx.assignment.update({
      where: { id: assignment.id },
      data: patch
    });

    if (crewStatus) {
      await tx.crewProfile.update({
        where: { id: assignment.crewId },
        data: { operationalStatus: crewStatus }
      });
    }

    return res;
  });

  await logAudit({
    tenantId: session.tenantId,
    actorUserId: session.user.id,
    action: "ASSIGNMENT_STATUS_UPDATED",
    entityType: "Assignment",
    entityId: assignment.id,
    metadata: { assignmentCode: assignment.assignmentCode, newStatus: nextStatus }
  });

  return NextResponse.json({ assignment: updated });
}

