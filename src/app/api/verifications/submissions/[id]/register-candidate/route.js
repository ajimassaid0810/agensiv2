import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { buildSubmissionWhere, canAccessPrincipal } from "@/lib/partner-scope";
import { logAudit, requirePermissionApi } from "@/lib/rbac";
import { registerCandidate } from "@/lib/recruitment";

/**
 * Approve the selected documents of a submission for the applicant's recruitment file.
 * The applicant stays a CANDIDATE (Candidate ID only). No CrewProfile and no Crew ID are
 * created here; that happens only at Crew ID assignment after final approval.
 */
export async function POST(request, context) {
  const { error, session } = await requirePermissionApi("verification:create_crew");
  if (error) return error;
  const { id } = await context.params;
  if (!session.tenantId) return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });

  const body = await request.json().catch(() => ({}));
  const approvedItemIds = Array.isArray(body?.approvedItemIds) ? body.approvedItemIds.map(String) : [];
  if (approvedItemIds.length === 0) {
    return NextResponse.json({ error: "Pilih minimal 1 dokumen untuk disetujui." }, { status: 400 });
  }

  const result = await prisma.$transaction(async (tx) => {
    const submission = await tx.documentSubmission.findFirst({
      where: { AND: [{ id }, { tenantId: session.tenantId }, buildSubmissionWhere(session)] },
      include: { items: { include: { documentType: true } }, candidate: true }
    });
    if (!submission) return { errorStatus: 404, errorMsg: "Submission tidak ditemukan atau di luar cakupan partner Anda." };
    if (!["PENDING_REVIEW", "PENDING_OCR"].includes(submission.status)) {
      return { errorStatus: 409, errorMsg: `Submission ini sudah berstatus '${submission.status}'.` };
    }

    const selected = submission.items.filter(
      (it) => approvedItemIds.includes(it.id) && Boolean(it.storageKey) && it.itemStatus !== "REPLACED"
    );
    if (selected.length === 0) return { errorStatus: 400, errorMsg: "Tidak ada dokumen valid yang dipilih." };

    let candidate = submission.candidate;
    if (candidate && candidate.stage === "TRANSFERRED") {
      return {
        errorStatus: 409,
        errorMsg: `Kandidat ${candidate.candidateCode} sudah menjadi crew. Gunakan 'Assign ke Crew Sudah Ada'.`
      };
    }

    if (!candidate || candidate.stage === "REJECTED") {
      const principalId = body?.proposedPrincipalId
        ? String(body.proposedPrincipalId)
        : submission.targetPrincipalId || null;
      if (principalId && !canAccessPrincipal(session, principalId)) {
        return { errorStatus: 403, errorMsg: "Anda tidak memiliki akses ke Ship Owner yang dipilih." };
      }
      const passportItem = selected.find((i) => i.documentType?.code === "PASSPORT");
      const sbItem = selected.find((i) => i.documentType?.code === "SEAMAN_BOOK");
      ({ candidate } = await registerCandidate(tx, {
        tenantId: session.tenantId,
        input: {
          fullName: body?.fullName || submission.applicantName,
          phone: body?.phone || submission.phone,
          email: body?.email !== undefined ? body.email || null : submission.email,
          rankId: body?.rankId !== undefined ? body.rankId || null : submission.rankId,
          passportNo: body?.passportNo || submission.passportNoHint || passportItem?.detectedDocNumber,
          seamanBookNo: body?.seamanBookNo || submission.seamanBookNoHint || sbItem?.detectedDocNumber,
          applicationSource: "REGISTRATION_LINK"
        },
        proposedPrincipalId: principalId,
        actorUserId: session.user.id,
        source: `verification of ${submission.submissionCode}`
      }));
    }

    await tx.submissionItem.updateMany({
      where: { id: { in: selected.map((i) => i.id) } },
      data: { itemStatus: "APPROVED" }
    });
    await tx.documentSubmission.update({
      where: { id: submission.id },
      data: {
        status: "LINKED_TO_CANDIDATE",
        candidateId: candidate.id,
        reuploadToken: null,
        reuploadTokenExpiresAt: null
      }
    });
    await tx.candidateRecord.create({
      data: {
        tenantId: session.tenantId,
        candidateId: candidate.id,
        recordType: "NOTE",
        result: "INFO",
        notes: `${selected.length} document(s) approved in verification queue (${submission.submissionCode}).`,
        actorUserId: session.user.id
      }
    });
    return { candidate, docsCount: selected.length };
  });

  if (result.errorStatus) return NextResponse.json({ error: result.errorMsg }, { status: result.errorStatus });

  await logAudit({
    tenantId: session.tenantId,
    actorUserId: session.user.id,
    action: "SUBMISSION_LINKED_TO_CANDIDATE",
    entityType: "Candidate",
    entityId: result.candidate.id,
    metadata: { submissionId: id, candidateCode: result.candidate.candidateCode, docsCount: result.docsCount }
  });

  return NextResponse.json({
    ok: true,
    candidate: {
      id: result.candidate.id,
      candidateCode: result.candidate.candidateCode,
      fullName: result.candidate.fullName
    },
    docsCount: result.docsCount
  });
}
