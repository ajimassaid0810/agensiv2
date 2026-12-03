import { NextResponse } from "next/server";
import { logAudit } from "@/lib/rbac";
import { StageError, assignCrewId, findExistingCrewForCandidate, suggestNextCrewCode } from "@/lib/recruitment";
import { errorResponse, findScopedCandidate, prisma, requireRecruitment } from "../../../_shared";

/** Suggested Crew ID and any existing crew record for this person (returning crew). */
export async function GET(_request, context) {
  const { error, session } = await requireRecruitment("recruitment:assign_crew_id");
  if (error) return error;
  const { id } = await context.params;
  const candidate = await findScopedCandidate(prisma, session, id);
  if (!candidate) return NextResponse.json({ error: "Candidate not found." }, { status: 404 });
  const [matches, suggestion] = await Promise.all([
    findExistingCrewForCandidate(prisma, candidate),
    suggestNextCrewCode(prisma, session.tenantId)
  ]);
  return NextResponse.json({ matches, suggestion });
}

export async function POST(request, context) {
  const { error, session } = await requireRecruitment("recruitment:assign_crew_id");
  if (error) return error;
  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  try {
    const result = await prisma.$transaction(async (tx) => {
      const candidate = await findScopedCandidate(tx, session, id);
      if (!candidate) throw new StageError("Candidate not found.", 404);
      return assignCrewId(tx, {
        candidate,
        crewCode: body.crewCode,
        existingCrewId: body.existingCrewId || null,
        actorUserId: session.user.id
      });
    });
    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: result.linked ? "CANDIDATE_EXISTING_CREW_ID_CONFIRMED" : "CANDIDATE_CREW_ID_ASSIGNED",
      entityType: "Candidate",
      entityId: id,
      metadata: { crewCode: result.crewCode }
    });
    return NextResponse.json({ ok: true, crewCode: result.crewCode, linked: result.linked });
  } catch (err) {
    return errorResponse(err, "Failed to assign the Crew ID.");
  }
}
