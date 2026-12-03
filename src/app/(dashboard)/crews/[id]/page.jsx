import { notFound, redirect } from "next/navigation";
import CrewDetailClient from "@/components/crews/CrewDetailClient";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { buildCrewWhere } from "@/lib/partner-scope";
import { hasPermission } from "@/lib/rbac";
import { createSignedPreviewToken } from "@/lib/storage";

export default async function CrewDetailPage({ params }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasPermission(session, "crew:view")) redirect("/");

  const { id } = await params;

  const crew = await prisma.crewProfile.findFirst({
    where: {
      AND: [{ id }, { tenantId: session.tenantId }, buildCrewWhere(session)]
    },
    include: {
      currentRank: true,
      candidates: {
        orderBy: { transferredAt: "desc" },
        select: { id: true, candidateCode: true, transferredAt: true, confirmedPrincipal: { select: { name: true } } }
      },
      partnerLinks: {
        include: {
          principal: { select: { id: true, name: true, code: true } }
        }
      },
      documents: {
        orderBy: [{ isCurrent: "desc" }, { verifiedAt: "desc" }],
        include: {
          documentType: true,
          verifiedBy: { select: { id: true, fullName: true } }
        }
      },
      seaServices: { orderBy: { signOnDate: "desc" } }
    }
  });

  if (!crew) notFound();

  const [ranks, documentTypes, submissions] = await Promise.all([
    prisma.rank.findMany({
      where: { tenantId: session.tenantId, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }]
    }),
    prisma.documentType.findMany({
      where: { tenantId: session.tenantId, isActive: true },
      orderBy: [{ category: "asc" }, { name: "asc" }]
    }),
    prisma.documentSubmission.findMany({
      where: {
        tenantId: session.tenantId,
        OR: [{ resolvedCrewId: crew.id }, { matchedCrewId: crew.id }]
      },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        submissionCode: true,
        status: true,
        currentRevisionRound: true,
        updatedAt: true
      }
    })
  ]);

  let customFieldsSchema = [];
  try {
    const parsed = JSON.parse(session.tenant?.settings?.customFieldsSchema || "[]");
    if (Array.isArray(parsed)) {
      customFieldsSchema = parsed.filter((f) => f.entity === "CREW");
    }
  } catch {}

  const crewWithPreviews = {
    ...crew,
    documents: crew.documents.map((doc) => ({
      ...doc,
      previewUrl: doc.storageKey
        ? `/api/files/preview?token=${encodeURIComponent(createSignedPreviewToken(doc.storageKey))}`
        : null
    }))
  };

  return (
    <CrewDetailClient
      initialCrew={crewWithPreviews}
      initialSubmissions={submissions}
      ranks={ranks}
      documentTypes={documentTypes}
      customFieldsSchema={customFieldsSchema}
      accessiblePartners={session.accessiblePartners || []}
      canEdit={hasPermission(session, "crew:edit")}
      canRequestUpdate={hasPermission(session, "crew:request_update")}
      canManageAssignment={hasPermission(session, "assignment:manage")}
    />
  );
}

