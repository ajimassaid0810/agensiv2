import { NextResponse } from "next/server";
import { logAudit } from "@/lib/rbac";
import { StageError, candidateDataFromInput } from "@/lib/recruitment";
import { errorResponse, findScopedCandidate, prisma, requireRecruitment } from "../../_shared";

/** Edit candidate information (any stage before transfer). Ship Owner changes go through actions. */
export async function PATCH(request, context) {
  const { error, session } = await requireRecruitment("recruitment:manage");
  if (error) return error;
  const { id } = await context.params;
  try {
    const candidate = await findScopedCandidate(prisma, session, id);
    if (!candidate) throw new StageError("Candidate not found.", 404);
    if (["TRANSFERRED", "REJECTED"].includes(candidate.stage)) {
      throw new StageError("This application is closed; its data is kept as recruitment history.");
    }
    const body = await request.json().catch(() => ({}));
    const data = candidateDataFromInput(body, { partial: true });
    delete data.applicationSource;
    if (body.applicationSource) data.applicationSource = String(body.applicationSource).toUpperCase().slice(0, 40);
    if ("fullName" in data && !data.fullName) throw new StageError("Full name is required.", 400);
    if ("phone" in data && !data.phone) throw new StageError("Phone number is required.", 400);
    if (data.rankId && !(await prisma.rank.findFirst({ where: { id: data.rankId, tenantId: session.tenantId } }))) {
      throw new StageError("Invalid position.", 400);
    }
    const changed = Object.keys(data).filter((k) => String(data[k] ?? "") !== String(candidate[k] ?? ""));
    await prisma.$transaction([
      prisma.candidate.update({ where: { id }, data }),
      prisma.candidateRecord.create({
        data: {
          tenantId: session.tenantId,
          candidateId: id,
          recordType: "EDIT",
          result: "INFO",
          fromStage: candidate.stage,
          toStage: candidate.stage,
          actorUserId: session.user.id,
          notes: changed.length ? `Updated: ${changed.join(", ")}` : "No changes"
        }
      })
    ]);
    await logAudit({ tenantId: session.tenantId, actorUserId: session.user.id, action: "CANDIDATE_UPDATED", entityType: "Candidate", entityId: id, metadata: { changed } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "Failed to update candidate.");
  }
}
