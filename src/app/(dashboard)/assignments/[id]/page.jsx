import { notFound, redirect } from "next/navigation";
import AssignmentDetailClient from "@/components/assignments/AssignmentDetailClient";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { buildAssignmentWhere } from "@/lib/partner-scope";
import { hasPermission } from "@/lib/rbac";
import { createSignedPreviewToken } from "@/lib/storage";

export default async function AssignmentDetailPage({ params }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasPermission(session, "assignment:view")) redirect("/");

  const { id } = await params;

  const assignment = await prisma.assignment.findFirst({
    where: {
      AND: [{ id }, { tenantId: session.tenantId }, buildAssignmentWhere(session)]
    },
    include: {
      crew: true,
      vessel: { include: { principal: true } },
      rank: true,
      overrideBy: { select: { id: true, fullName: true } }
    }
  });

  if (!assignment) notFound();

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
        OR: [{ principalId: assignment.vessel.principalId }, { principalId: null }]
      },
      orderBy: [{ principalId: "desc" }, { isDefault: "desc" }, { name: "asc" }],
      select: { id: true, name: true, principalId: true, isDefault: true }
    })
  ]);

  const initialContracts = contracts.map((c) => ({
    ...c,
    pdfUrl: `/api/files/preview?token=${encodeURIComponent(createSignedPreviewToken(c.pdfStorageKey))}`,
    signedPdfUrl: c.signedPdfStorageKey
      ? `/api/files/preview?token=${encodeURIComponent(createSignedPreviewToken(c.signedPdfStorageKey))}`
      : null
  }));

  return (
    <AssignmentDetailClient
      initialAssignment={assignment}
      initialContracts={initialContracts}
      availableTemplates={templates}
      strictSignonGate={session.tenant?.settings?.strictSignonGate ?? true}
      permissions={session.permissions}
    />
  );
}
