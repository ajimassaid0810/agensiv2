import { NextResponse } from "next/server";
import { logAudit } from "@/lib/rbac";
import { StageError, canUsePrincipal, registerCandidate } from "@/lib/recruitment";
import { listCandidates } from "@/lib/recruitment-queries";
import { errorResponse, prisma, requireRecruitment } from "../_shared";

export async function GET(request) {
  const { error, session } = await requireRecruitment("recruitment:view");
  if (error) return error;
  const sp = new URL(request.url).searchParams;
  const f = Object.fromEntries(["search", "rankId", "nationality", "from", "to", "status", "principalId", "stage"].map((k) => [k, sp.get(k) || ""]));
  const candidates = await listCandidates(session, sp.get("view") || "database", f);
  return NextResponse.json({ candidates });
}

export async function POST(request) {
  const { error, session } = await requireRecruitment("recruitment:manage");
  if (error) return error;
  const body = await request.json().catch(() => ({}));
  try {
    if (body.rankId && !(await prisma.rank.findFirst({ where: { id: String(body.rankId), tenantId: session.tenantId } }))) {
      throw new StageError("Invalid position.", 400);
    }
    const principalId = body.proposedPrincipalId ? String(body.proposedPrincipalId) : null;
    if (principalId && !canUsePrincipal(session, principalId)) throw new StageError("No access to that Ship Owner.", 403);
    const { candidate, created } = await prisma.$transaction((tx) =>
      registerCandidate(tx, {
        tenantId: session.tenantId,
        input: { applicationSource: "MANUAL_ENTRY", ...body },
        proposedPrincipalId: principalId,
        actorUserId: session.user.id,
        source: "manual entry"
      })
    );
    if (created) {
      await logAudit({
        tenantId: session.tenantId,
        actorUserId: session.user.id,
        action: "CANDIDATE_REGISTERED",
        entityType: "Candidate",
        entityId: candidate.id,
        metadata: { candidateCode: candidate.candidateCode }
      });
    }
    return NextResponse.json({ ok: true, created, candidate: { id: candidate.id, candidateCode: candidate.candidateCode } }, { status: created ? 201 : 200 });
  } catch (err) {
    return errorResponse(err, "Failed to register candidate.");
  }
}
