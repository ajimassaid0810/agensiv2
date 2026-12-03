import { NextResponse } from "next/server";
import { logAudit } from "@/lib/rbac";
import { StageError, canUsePrincipal, transferCandidateToShipOwner } from "@/lib/recruitment";
import { errorResponse, findScopedCandidate, prisma, requireRecruitment } from "../../../_shared";

/** TRANSFER CREW TO SHIP OWNER: one transaction (crew record, documents, scheduling, history). */
export async function POST(_request, context) {
  const { error, session } = await requireRecruitment("recruitment:final_approve");
  if (error) return error;
  const { id } = await context.params;
  try {
    const candidate = await findScopedCandidate(prisma, session, id);
    if (!candidate) throw new StageError("Candidate not found.", 404);
    if (candidate.confirmedPrincipalId && !canUsePrincipal(session, candidate.confirmedPrincipalId)) {
      throw new StageError("No access to the target Ship Owner.", 403);
    }
    const result = await prisma.$transaction(
      (tx) => transferCandidateToShipOwner(tx, { candidateId: id, tenantId: session.tenantId, actorUserId: session.user.id }),
      { timeout: 20000 }
    );
    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "CANDIDATE_TRANSFERRED_TO_SHIP_OWNER",
      entityType: "CrewProfile",
      entityId: result.crew.id,
      metadata: {
        candidateCode: result.candidate.candidateCode,
        crewCode: result.crew.crewCode,
        principalId: result.principal.id,
        employmentType: result.schedule.employmentType,
        linkedToExistingCrew: result.linked
      }
    });
    return NextResponse.json({
      ok: true,
      candidateCode: result.candidate.candidateCode,
      crew: { id: result.crew.id, crewCode: result.crew.crewCode },
      shipOwner: result.principal,
      employmentType: result.schedule.employmentType,
      linked: result.linked,
      docsCount: result.docsCount
    });
  } catch (err) {
    return errorResponse(err, "Transfer failed. Nothing was changed.");
  }
}
