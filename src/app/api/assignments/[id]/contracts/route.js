import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { buildAssignmentWhere } from "@/lib/partner-scope";
import { hasAnyPermission, requireAuthApi } from "@/lib/rbac";
import { createSignedPreviewToken } from "@/lib/storage";

export async function GET(_request, context) {
  const { error, session } = await requireAuthApi();
  if (error) return error;

  if (!hasAnyPermission(session, ["assignment:view", "contract:generate"])) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const { id } = await context.params;
  const assignment = await prisma.assignment.findFirst({
    where: {
      AND: [{ id }, { tenantId: session.tenantId }, buildAssignmentWhere(session)]
    },
    include: { vessel: { select: { principalId: true } } }
  });

  if (!assignment) {
    return NextResponse.json({ error: "Assignment tidak ditemukan." }, { status: 404 });
  }

  const [contracts, templates] = await Promise.all([
    prisma.generatedContract.findMany({
      where: { assignmentId: assignment.id, tenantId: session.tenantId },
      orderBy: { version: "desc" },
      include: {
        template: { select: { id: true, name: true } },
        generatedBy: { select: { id: true, fullName: true } }
      }
    }),
    prisma.contractTemplate.findMany({
      where: {
        tenantId: session.tenantId,
        isActive: true,
        OR: [
          { principalId: assignment.vessel.principalId },
          { principalId: null }
        ]
      },
      orderBy: [{ principalId: "desc" }, { isDefault: "desc" }, { name: "asc" }],
      select: { id: true, name: true, principalId: true, isDefault: true }
    })
  ]);

  const withLinks = contracts.map((c) => ({
    ...c,
    pdfUrl: `/api/files/preview?token=${encodeURIComponent(createSignedPreviewToken(c.pdfStorageKey))}`,
    signedPdfUrl: c.signedPdfStorageKey
      ? `/api/files/preview?token=${encodeURIComponent(createSignedPreviewToken(c.signedPdfStorageKey))}`
      : null
  }));

  return NextResponse.json({ contracts: withLinks, templates });
}

