import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { buildMatrixScopeKey } from "@/lib/master-constants";
import { buildCrewWhere, buildSubmissionWhere } from "@/lib/partner-scope";
import { requirePermissionApi } from "@/lib/rbac";
import { createSignedPreviewToken } from "@/lib/storage";

export async function GET(_request, context) {
  const { error, session } = await requirePermissionApi("verification:view");
  if (error) return error;

  const { id } = await context.params;
  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  const submission = await prisma.documentSubmission.findFirst({
    where: {
      AND: [{ id }, { tenantId: session.tenantId }, buildSubmissionWhere(session)]
    },
    include: {
      rank: true,
      targetPrincipal: { select: { id: true, code: true, name: true } },
      matchedCrew: {
        select: {
          id: true,
          crewCode: true,
          fullName: true,
          phone: true,
          email: true,
          passportNo: true,
          seamanBookNo: true
        }
      },
      items: {
        orderBy: [{ revisionRound: "desc" }, { createdAt: "asc" }],
        include: {
          documentType: true,
          verifications: {
            orderBy: { checkedAt: "desc" },
            take: 3
          }
        }
      }
    }
  });

  if (!submission) {
    return NextResponse.json({ error: "Submission tidak ditemukan." }, { status: 404 });
  }

  const [documentTypes, ranks, crewCandidates, matrixRows] = await Promise.all([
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
        phone: true,
        passportNo: true,
        seamanBookNo: true,
        currentRank: { select: { name: true, code: true } }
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

  const itemsWithPreview = submission.items.map((item) => ({
    ...item,
    previewUrl: item.storageKey
      ? `/api/files/preview?token=${encodeURIComponent(createSignedPreviewToken(item.storageKey))}`
      : null
  }));

  return NextResponse.json({
    submission: { ...submission, items: itemsWithPreview },
    documentTypes,
    ranks,
    crewCandidates,
    matrixRequirements: matrixRows
  });
}

