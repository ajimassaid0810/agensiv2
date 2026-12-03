import { NextResponse } from "next/server";
import {
  buildContractVariables,
  generateNextContractNumber,
  renderContractHtmlToPdfBuffer,
  renderHtmlTemplate
} from "@/lib/contracts";
import { prisma } from "@/lib/db";
import { buildAssignmentWhere } from "@/lib/partner-scope";
import { logAudit, requirePermissionApi } from "@/lib/rbac";
import { createSignedPreviewToken, saveUploadedFile } from "@/lib/storage";

export async function POST(request, context) {
  const { error, session } = await requirePermissionApi("contract:generate");
  if (error) return error;

  const { id } = await context.params;
  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const templateId = String(body?.templateId || "");
    const wagePayload = {
      currency: String(body?.currency || "USD").toUpperCase(),
      basic: Number(body?.basic || 0),
      overtime: Number(body?.overtime || 0),
      leavePay: Number(body?.leavePay || 0)
    };

    const [assignment, template] = await Promise.all([
      prisma.assignment.findFirst({
        where: {
          AND: [{ id }, { tenantId: session.tenantId }, buildAssignmentWhere(session)]
        },
        include: {
          tenant: { include: { settings: true } },
          crew: {
            include: {
              documents: {
                where: { isCurrent: true },
                include: { documentType: true }
              }
            }
          },
          vessel: { include: { principal: true } },
          rank: true
        }
      }),
      prisma.contractTemplate.findFirst({
        where: { id: templateId, tenantId: session.tenantId, isActive: true }
      })
    ]);

    if (!assignment) {
      return NextResponse.json({ error: "Assignment tidak ditemukan." }, { status: 404 });
    }
    if (!template) {
      return NextResponse.json({ error: "Template kontrak tidak ditemukan." }, { status: 404 });
    }

    const strictGate = assignment.tenant?.settings?.strictSignonGate ?? true;
    if (strictGate && !["READY", "OVERRIDDEN", "WARNING"].includes(assignment.readinessStatus)) {
      return NextResponse.json(
        {
          error:
            "Tidak dapat menerbitkan kontrak: dokumen wajib Sign-On belum lengkap/valid (atau belum di-override Manager)."
        },
        { status: 400 }
      );
    }

    const passportDoc = assignment.crew.documents.find(
      (d) => d.documentType.code === "PASSPORT"
    );
    const seamanBookDoc = assignment.crew.documents.find(
      (d) => d.documentType.code === "SEAMAN_BOOK"
    );

    const contractNumber = await prisma.$transaction((tx) =>
      generateNextContractNumber(tx, session.tenantId, assignment.tenant.code)
    );

    const { flat, wageSummary } = buildContractVariables({
      tenant: assignment.tenant,
      crew: assignment.crew,
      assignment,
      vessel: assignment.vessel,
      principal: assignment.vessel.principal,
      rank: assignment.rank,
      passportDoc,
      seamanBookDoc,
      contractNumber,
      wagePayload
    });

    const resolvedHtml = renderHtmlTemplate(template.htmlContent || "", flat);
    const pdfBuffer = await renderContractHtmlToPdfBuffer(resolvedHtml, {
      tenantName: assignment.tenant.settings?.appName || assignment.tenant.name,
      contractNumber,
      paperSize: template.paperSize,
      primaryColor: assignment.tenant.settings?.primaryColor || "#0F4C81"
    });

    const pdfStorageKey = await saveUploadedFile({
      buffer: pdfBuffer,
      tenantId: session.tenantId,
      submissionId: `contracts-${assignment.id}`,
      ext: "pdf"
    });

    const created = await prisma.$transaction(async (tx) => {
      const latest = await tx.generatedContract.findFirst({
        where: { assignmentId: assignment.id },
        orderBy: { version: "desc" },
        select: { version: true }
      });

      await tx.generatedContract.updateMany({
        where: {
          assignmentId: assignment.id,
          status: { in: ["GENERATED", "SIGNED_UPLOADED"] }
        },
        data: { status: "SUPERSEDED" }
      });

      return tx.generatedContract.create({
        data: {
          tenantId: session.tenantId,
          assignmentId: assignment.id,
          templateId: template.id,
          contractNumber,
          version: (latest?.version || 0) + 1,
          wagePayloadJson: JSON.stringify(wageSummary),
          resolvedVariablesJson: JSON.stringify(flat),
          pdfStorageKey,
          status: "GENERATED",
          generatedByUserId: session.user.id
        },
        include: {
          template: { select: { id: true, name: true } },
          generatedBy: { select: { id: true, fullName: true } }
        }
      });
    });

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "CONTRACT_GENERATED",
      entityType: "GeneratedContract",
      entityId: created.id,
      metadata: {
        contractNumber: created.contractNumber,
        version: created.version,
        assignmentCode: assignment.assignmentCode
      }
    });

    return NextResponse.json(
      {
        contract: {
          ...created,
          pdfUrl: `/api/files/preview?token=${encodeURIComponent(
            createSignedPreviewToken(created.pdfStorageKey)
          )}`,
          signedPdfUrl: null
        }
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Generate contract error:", err);
    return NextResponse.json({ error: "Gagal menerbitkan PDF kontrak." }, { status: 500 });
  }
}

