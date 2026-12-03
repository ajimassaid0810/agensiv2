import { notFound } from "next/navigation";
import CandidateProfileClient from "@/components/recruitment/CandidateProfileClient";
import { prisma } from "@/lib/db";
import { buildCandidateWhere, evaluateCandidateDocuments, resolveCandidateCrewCode, transferConditions } from "@/lib/recruitment";
import { getRecruitmentContext, serialize } from "@/lib/recruitment-page-data";
import { createSignedPreviewToken } from "@/lib/storage";

export default async function CandidateProfilePage({ params }) {
  const { id } = await params;
  const ctx = await getRecruitmentContext();
  const { session } = ctx;

  const candidate = await prisma.candidate.findFirst({
    where: { AND: [{ id }, { tenantId: session.tenantId }, buildCandidateWhere(session)] },
    include: {
      rank: { select: { id: true, name: true } },
      recommendedRank: { select: { id: true, name: true } },
      proposedPrincipal: { select: { id: true, name: true } },
      confirmedPrincipal: { select: { id: true, name: true } },
      proposedVessel: { select: { id: true, name: true } },
      crew: { select: { id: true, crewCode: true } },
      records: { orderBy: { createdAt: "desc" } },
      submissions: { orderBy: { createdAt: "desc" }, select: { id: true, submissionCode: true, status: true, createdAt: true } },
      schedules: {
        orderBy: { createdAt: "desc" },
        select: { id: true, status: true, employmentType: true, principal: { select: { name: true } }, vessel: { select: { name: true } }, signOnDate: true }
      }
    }
  });
  if (!candidate) notFound();

  const docEval = await evaluateCandidateDocuments(prisma, candidate);
  const reservedCrewCode = await resolveCandidateCrewCode(prisma, candidate);
  const conditions = transferConditions(candidate, docEval);

  const actorIds = [...new Set(candidate.records.map((r) => r.actorUserId).filter(Boolean))];
  const principalIds = [...new Set(candidate.records.map((r) => r.principalId).filter(Boolean))];
  const [actors, principals] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, fullName: true } }),
    prisma.principal.findMany({ where: { id: { in: principalIds } }, select: { id: true, name: true } })
  ]);
  const actorName = Object.fromEntries(actors.map((a) => [a.id, a.fullName]));
  const principalName = Object.fromEntries(principals.map((p) => [p.id, p.name]));
  const rankName = Object.fromEntries(ctx.ranks.map((r) => [r.id, r.name]));

  const docRow = (c) => ({
    documentTypeId: c.documentTypeId,
    documentType: c.documentType,
    category: c.category,
    isMandatory: c.isMandatory,
    status: c.status,
    expiryStatus: c.expiryStatus,
    item: c.item
      ? {
          id: c.item.id,
          submissionId: c.item.submissionId,
          submissionCode: c.item.submission?.submissionCode,
          itemStatus: c.item.itemStatus,
          detectedDocNumber: c.item.detectedDocNumber,
          detectedExpiryDate: c.item.detectedExpiryDate,
          verifierNote: c.item.verifierNote,
          originalFilename: c.item.originalFilename,
          previewUrl: c.item.storageKey ? `/api/files/preview?token=${encodeURIComponent(createSignedPreviewToken(c.item.storageKey))}` : null
        }
      : null
  });

  const { crew, records, ...rest } = candidate;
  const view = {
    ...rest,
    // Crew ID is shown only once assigned at the Crew ID step or after transfer.
    reservedCrewCode: ["READY_FOR_TRANSFER", "TRANSFERRED"].includes(candidate.stage) ? reservedCrewCode : null,
    crew: candidate.stage === "TRANSFERRED" ? crew : null,
    records: records.map((r) => {
      let details = null;
      try {
        details = r.detailsJson ? JSON.parse(r.detailsJson) : null;
      } catch {
        details = null;
      }
      if (details?.recommendedRankId) details.recommendedPosition = rankName[details.recommendedRankId] || null;
      return {
        ...r,
        details,
        actorName: r.actorUserId ? actorName[r.actorUserId] || "User" : "Candidate / System",
        principalName: r.principalId ? principalName[r.principalId] || null : null
      };
    })
  };

  return (
    <CandidateProfileClient
      candidate={serialize(view)}
      documents={serialize({
        checklist: docEval.checklist.map(docRow),
        additional: docEval.additional.map(docRow),
        matrixFound: docEval.matrixFound,
        requiredCount: docEval.requiredCount,
        verifiedCount: docEval.verifiedCount,
        verified: docEval.verified
      })}
      conditions={conditions}
      ranks={ctx.ranks}
      shipOwners={ctx.shipOwners}
      vessels={ctx.vessels}
      perms={ctx.perms}
    />
  );
}
