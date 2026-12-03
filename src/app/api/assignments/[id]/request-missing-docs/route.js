import { NextResponse } from "next/server";
import { createCrewDocumentUpdateRequest } from "@/lib/crew-update-request";
import { prisma } from "@/lib/db";
import { buildAssignmentWhere } from "@/lib/partner-scope";
import { requirePermissionApi } from "@/lib/rbac";
import { evaluateAssignmentReadiness } from "@/lib/readiness";

export async function POST(request, context) {
  const { error, session } = await requirePermissionApi("assignment:request_missing");
  if (error) return error;

  const { id } = await context.params;
  const assignment = await prisma.assignment.findFirst({
    where: {
      AND: [{ id }, { tenantId: session.tenantId }, buildAssignmentWhere(session)]
    },
    include: {
      crew: true,
      vessel: { select: { name: true } },
      rank: { select: { name: true } }
    }
  });

  if (!assignment) {
    return NextResponse.json({ error: "Assignment tidak ditemukan." }, { status: 404 });
  }

  // Re-evaluate first so snapshot is 100% up-to-date
  const fresh = await evaluateAssignmentReadiness(prisma, assignment.id);
  let snapshot = [];
  try {
    snapshot = JSON.parse(fresh.readinessSnapshotJson || "[]");
  } catch {}

  const missingDocIds = snapshot
    .filter((item) => item.status !== "VALID")
    .map((item) => item.documentTypeId);

  if (missingDocIds.length === 0) {
    return NextResponse.json(
      { error: "Seluruh dokumen wajib pada assignment ini sudah lengkap dan valid." },
      { status: 400 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const customNote = body?.staffRequestNote
    ? String(body.staffRequestNote).trim()
    : `Persiapan Sign-On kapal ${assignment.vessel.name} (${assignment.rank.name}). Mohon unggah dokumen yang masih kurang/kedaluwarsa berikut.`;

  const baseUrl = process.env.APP_BASE_URL || new URL(request.url).origin;
  const reqData = await createCrewDocumentUpdateRequest({
    tenantId: session.tenantId,
    crew: assignment.crew,
    documentTypeIds: missingDocIds,
    staffRequestNote: customNote,
    actorUserId: session.user.id,
    baseUrl
  });

  return NextResponse.json({
    ok: true,
    requestedCount: missingDocIds.length,
    ...reqData
  });
}

