import { notFound, redirect } from "next/navigation";
import VerificationDetailClient from "@/components/verifications/VerificationDetailClient";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { buildMatrixScopeKey } from "@/lib/master-constants";
import { buildCrewWhere, buildSubmissionWhere } from "@/lib/partner-scope";
import { hasPermission } from "@/lib/rbac";
import { createSignedPreviewToken } from "@/lib/storage";

export default async function VerificationDetailPage({ params }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasPermission(session, "verification:view")) redirect("/");

  const { id } = await params;

  const submission = await prisma.documentSubmission.findFirst({
    where: {
      AND: [{ id }, { tenantId: session.tenantId }, buildSubmissionWhere(session)]
    },
    include: {
      rank: true,
      targetPrincipal: { select: { id: true, code: true, name: true } },
      candidate: { select: { id: true, candidateCode: true, stage: true, crewId: true } },
      matchedCrew: {
        select: {
          id: true,
          crewCode: true,
          fullName: true,
          phone: true,
          email: true
        }
      },
      items: {
        orderBy: [{ revisionRound: "desc" }, { createdAt: "asc" }],
        include: {
          documentType: true,
          verifications: { orderBy: { checkedAt: "desc" }, take: 3 }
        }
      }
    }
  });

  if (!submission) notFound();

  const [documentTypes, ranks, crewCandidates, matrixRequirements] = await Promise.all([
    prisma.documentType.findMany({
      where: { tenantId: session.tenantId, isActive: true },
      orderBy: [{ category: "asc" }, { name: "asc" }]
    }),
    prisma.rank.findMany({
      where: { tenantId: session.tenantId, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }]
    }),
    prisma.crewProfile.findMany({
      where: {
        AND: [{ tenantId: session.tenantId }, buildCrewWhere(session)]
      },
      orderBy: { fullName: "asc" },
      take: 100,
      select: {
        id: true,
        crewCode: true,
        fullName: true,
        phone: true
      }
    }),
    submission.rankId
      ? prisma.documentMatrix.findMany({
          where: {
            tenantId: session.tenantId,
            rankId: submission.rankId,
            scopeKey: buildMatrixScopeKey(null, null)
          },
          include: { documentType: true }
        })
      : []
  ]);

  const initialSubmission = {
    ...submission,
    items: submission.items.map((item) => ({
      ...item,
      previewUrl: item.storageKey
        ? `/api/files/preview?token=${encodeURIComponent(createSignedPreviewToken(item.storageKey))}`
        : null
    }))
  };

  return (
    <VerificationDetailClient
      initialSubmission={initialSubmission}
      documentTypes={documentTypes}
      ranks={ranks}
      crewCandidates={crewCandidates}
      matrixRequirements={matrixRequirements}
      permissions={session.permissions}
      accessiblePartners={session.accessiblePartners || []}
      activePartnerId={session.activePartnerId}
      canCreateAssignment={hasPermission(session, "assignment:manage")}
    />
  );
}

