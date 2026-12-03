import { NextResponse } from "next/server";
import { hasPermission, logAudit } from "@/lib/rbac";
import { ACTION_PERMISSIONS, StageError, canUsePrincipal, planStageAction } from "@/lib/recruitment";
import { errorResponse, findScopedCandidate, prisma, requireRecruitment } from "../../../_shared";

export async function POST(request, context) {
  const { error, session } = await requireRecruitment("recruitment:view");
  if (error) return error;
  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  const action = String(body.action || "").toUpperCase();
  const perms = ACTION_PERMISSIONS[action];
  if (!perms) return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  if (!perms.some((p) => hasPermission(session, p))) {
    return NextResponse.json({ error: `Access denied. Required permission: ${perms.join(" or ")}` }, { status: 403 });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const candidate = await findScopedCandidate(tx, session, id);
      if (!candidate) throw new StageError("Candidate not found.", 404);

      // Validate referenced master data (and Ship Owner isolation) before planning.
      if (body.proposedPrincipalId) {
        if (!canUsePrincipal(session, body.proposedPrincipalId)) throw new StageError("No access to that Ship Owner.", 403);
        const ok = await tx.principal.findFirst({ where: { id: body.proposedPrincipalId, tenantId: session.tenantId, isActive: true } });
        if (!ok) throw new StageError("Invalid Ship Owner.", 400);
      }
      if (body.proposedVesselId) {
        const v = await tx.vessel.findFirst({ where: { id: body.proposedVesselId, tenantId: session.tenantId } });
        if (!v || v.principalId !== (body.proposedPrincipalId || candidate.proposedPrincipalId)) {
          throw new StageError("The vessel does not belong to the selected Ship Owner.", 400);
        }
      }
      if (body.recommendedRankId && !(await tx.rank.findFirst({ where: { id: body.recommendedRankId, tenantId: session.tenantId } }))) {
        throw new StageError("Invalid recommended position.", 400);
      }
      // Ship Owner users may only act on candidates of their own Ship Owner.
      if (["SHIP_OWNER_STATUS", "SHIP_OWNER_DECISION"].includes(action) && candidate.proposedPrincipalId && !canUsePrincipal(session, candidate.proposedPrincipalId)) {
        throw new StageError("No access to this Ship Owner's candidates.", 403);
      }

      const plan = planStageAction(candidate, action, body);
      const updated = await tx.candidate.update({ where: { id }, data: plan.patch });
      await tx.candidateRecord.create({
        data: { tenantId: session.tenantId, candidateId: id, actorUserId: session.user.id, ...plan.record }
      });
      return { updated, plan };
    });

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: `CANDIDATE_${action}`,
      entityType: "Candidate",
      entityId: id,
      metadata: { result: result.plan.record.result, fromStage: result.plan.record.fromStage, toStage: result.plan.record.toStage }
    });
    return NextResponse.json({ ok: true, stage: result.updated.stage });
  } catch (err) {
    return errorResponse(err, "Failed to record the recruitment step.");
  }
}
