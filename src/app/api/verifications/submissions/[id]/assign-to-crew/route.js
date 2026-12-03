import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { buildCrewWhere, buildSubmissionWhere, canAccessPrincipal } from "@/lib/partner-scope";
import { logAudit, requirePermissionApi } from "@/lib/rbac";
import { recheckPlannedAssignmentsForCrew } from "@/lib/readiness";
import { promoteApprovedItemsToCrewDocs } from "@/lib/verifications";

export async function POST(request, context) {
  const { error, session } = await requirePermissionApi("verification:assign_crew");
  if (error) return error;

  const { id } = await context.params;
  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const targetCrewId = String(body?.targetCrewId || "");
    const approvedItemIds = Array.isArray(body?.approvedItemIds)
      ? body.approvedItemIds.map(String)
      : [];
    const replaceExistingSameType =
      body?.replaceExistingSameType !== undefined ? Boolean(body.replaceExistingSameType) : true;

    if (!targetCrewId || approvedItemIds.length === 0) {
      return NextResponse.json(
        { error: "Pilih target Crew dan minimal 1 dokumen yang disetujui." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const submission = await tx.documentSubmission.findFirst({
        where: {
          AND: [{ id }, { tenantId: session.tenantId }, buildSubmissionWhere(session)]
        },
        include: {
          tenant: { include: { settings: true } },
          items: { include: { documentType: true } },
          candidate: { select: { id: true, candidateCode: true, stage: true, crewId: true } }
        }
      });

      if (!submission) {
        return { errorStatus: 404, errorMsg: "Submission tidak ditemukan atau di luar cakupan partner Anda." };
      }

      if (!["PENDING_REVIEW", "PENDING_OCR"].includes(submission.status)) {
        return {
          errorStatus: 409,
          errorMsg: `Submission ini sudah berstatus '${submission.status}'.`
        };
      }

      // Documents of a person still in recruitment belong to their Candidate ID, not to a crew
      // record. They reach Crew Management only through Crew ID assignment after final approval.
      if (submission.candidate && !submission.candidate.crewId) {
        return {
          errorStatus: 409,
          errorMsg: `Kiriman ini milik kandidat ${submission.candidate.candidateCode} yang masih dalam proses rekrutmen. Setujui dokumen untuk kandidat; Crew ID hanya diterbitkan setelah final approval.`
        };
      }

      const targetCrew = await tx.crewProfile.findFirst({
        where: {
          AND: [{ id: targetCrewId }, { tenantId: session.tenantId }, buildCrewWhere(session)]
        }
      });

      if (!targetCrew) {
        return { errorStatus: 404, errorMsg: "Profil Crew tujuan tidak ditemukan atau di luar cakupan partner Anda." };
      }
      if (submission.candidate?.crewId && submission.candidate.crewId !== targetCrew.id) {
        return {
          errorStatus: 409,
          errorMsg: `Kandidat ${submission.candidate.candidateCode} sudah tertaut ke Crew ID lain.`
        };
      }

      const linkPrincipalId =
        body?.principalId !== undefined
          ? body.principalId
            ? String(body.principalId)
            : null
          : submission.targetPrincipalId ||
            (session.activePartnerId && session.activePartnerId !== "ALL"
              ? session.activePartnerId
              : null);

      if (linkPrincipalId) {
        if (!canAccessPrincipal(session, linkPrincipalId)) {
          return {
            errorStatus: 403,
            errorMsg: "Anda tidak memiliki akses ke Business Partner yang dipilih."
          };
        }
        const validPrincipal = await tx.principal.findFirst({
          where: { id: linkPrincipalId, tenantId: session.tenantId, isActive: true },
          select: { id: true }
        });
        if (!validPrincipal) {
          return { errorStatus: 400, errorMsg: "Business Partner tidak valid." };
        }
      }

      const selectedItems = submission.items.filter(
        (it) => approvedItemIds.includes(it.id) && Boolean(it.storageKey) && it.itemStatus !== "REPLACED"
      );
      if (selectedItems.length === 0) {
        return { errorStatus: 400, errorMsg: "Tidak ada dokumen valid yang dipilih." };
      }

      const promoted = await promoteApprovedItemsToCrewDocs(tx, {
        tenantId: session.tenantId,
        crewId: targetCrew.id,
        items: selectedItems,
        verifiedByUserId: session.user.id,
        tenantSettings: submission.tenant?.settings,
        replaceExistingSameType
      });

      const identityPatch = {};
      if (!targetCrew.passportNo && promoted.detectedPassportNo) {
        identityPatch.passportNo = promoted.detectedPassportNo;
      }
      if (!targetCrew.seamanBookNo && promoted.detectedSeamanBookNo) {
        identityPatch.seamanBookNo = promoted.detectedSeamanBookNo;
      }
      if (Object.keys(identityPatch).length > 0) {
        await tx.crewProfile.update({
          where: { id: targetCrew.id },
          data: identityPatch
        });
      }

      await tx.documentSubmission.update({
        where: { id: submission.id },
        data: {
          status: "ASSIGNED_TO_EXISTING_CREW",
          resolvedCrewId: targetCrew.id,
          reuploadToken: null,
          reuploadTokenExpiresAt: null
        }
      });

      if (linkPrincipalId) {
        await tx.crewPartnerLink.upsert({
          where: {
            crewId_principalId: {
              crewId: targetCrew.id,
              principalId: linkPrincipalId
            }
          },
          update: {},
          create: {
            tenantId: session.tenantId,
            crewId: targetCrew.id,
            principalId: linkPrincipalId,
            relationshipType: "PRIMARY"
          }
        });
      }

      await recheckPlannedAssignmentsForCrew(tx, session.tenantId, targetCrew.id);

      return { crew: targetCrew, docsCount: promoted.createdDocs.length };
    });

    if (result.errorStatus) {
      return NextResponse.json({ error: result.errorMsg }, { status: result.errorStatus });
    }

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "DOCUMENTS_ASSIGNED_TO_CREW",
      entityType: "CrewProfile",
      entityId: result.crew.id,
      metadata: {
        submissionId: id,
        crewCode: result.crew.crewCode,
        docsCount: result.docsCount,
        replaceExistingSameType
      }
    });

    return NextResponse.json({
      ok: true,
      crew: result.crew,
      docsCount: result.docsCount
    });
  } catch (err) {
    console.error("Assign to crew error:", err);
    return NextResponse.json(
      { error: "Gagal meng-assign dokumen ke Crew." },
      { status: 500 }
    );
  }
}

