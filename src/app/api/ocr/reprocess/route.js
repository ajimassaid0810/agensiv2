import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { enqueueSubmissionOcr } from "@/lib/ocr-queue";
import { requirePermissionApi } from "@/lib/rbac";

export async function POST(request) {
  const { error, session } = await requirePermissionApi("verification:edit_ocr");
  if (error) return error;

  const body = await request.json().catch(() => ({}));
  const submissionId = String(body?.submissionId || "");
  if (!submissionId) {
    return NextResponse.json({ error: "submissionId wajib diisi." }, { status: 400 });
  }

  const submission = await prisma.documentSubmission.findFirst({
    where: { id: submissionId, tenantId: session.tenantId }
  });
  if (!submission) {
    return NextResponse.json({ error: "Submission tidak ditemukan." }, { status: 404 });
  }

  const updated = await enqueueSubmissionOcr(submission.id, { awaitCompletion: true });
  return NextResponse.json({ ok: true, submission: updated });
}

