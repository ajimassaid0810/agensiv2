import { NextResponse } from "next/server";
import { buildContractVariables, renderHtmlTemplate } from "@/lib/contracts";
import { parseCustomFieldsSchema } from "@/lib/customization";
import { prisma } from "@/lib/db";
import { hasAnyPermission, requireAuthApi } from "@/lib/rbac";

export async function POST(request, context) {
  const { error, session } = await requireAuthApi();
  if (error) return error;

  if (!hasAnyPermission(session, ["contract_template:manage", "contract:generate"])) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const { id } = await context.params;
  const template = await prisma.contractTemplate.findFirst({
    where: { id, tenantId: session.tenantId }
  });
  if (!template) {
    return NextResponse.json({ error: "Template tidak ditemukan." }, { status: 404 });
  }

  const body = await request.json().catch(() => ({}));
  const htmlSource = body?.htmlContent !== undefined ? String(body.htmlContent) : template.htmlContent;
  const assignmentId = body?.assignmentId ? String(body.assignmentId) : null;

  let varsData;
  if (assignmentId) {
    const assignment = await prisma.assignment.findFirst({
      where: { id: assignmentId, tenantId: session.tenantId },
      include: {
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
    });

    if (!assignment) {
      return NextResponse.json({ error: "Assignment tidak ditemukan." }, { status: 404 });
    }

    const passportDoc = assignment.crew.documents.find(
      (d) => d.documentType.code === "PASSPORT"
    );
    const seamanBookDoc = assignment.crew.documents.find(
      (d) => d.documentType.code === "SEAMAN_BOOK"
    );

    varsData = buildContractVariables({
      tenant: session.tenant,
      crew: assignment.crew,
      assignment,
      vessel: assignment.vessel,
      principal: assignment.vessel.principal,
      rank: assignment.rank,
      passportDoc,
      seamanBookDoc,
      contractNumber: "SEA/PREVIEW/2026",
      wagePayload: body?.wagePayload || { currency: "USD", basic: 1200, overtime: 450, leavePay: 150 }
    });
  } else {
    const customFields = parseCustomFieldsSchema(
      session.tenant?.settings?.customFieldsSchema
    ).filter((cf) => cf.entity === "CREW");
    const sampleCustomData = {};
    for (const cf of customFields) {
      sampleCustomData[cf.key] =
        cf.options?.[0] || (cf.type === "number" ? "100" : `Contoh ${cf.label}`);
    }

    varsData = buildContractVariables({
      tenant: session.tenant,
      crew: {
        fullName: "Ahmad Yani (Contoh)",
        crewCode: "CRW-0001",
        birthPlace: "Surabaya",
        birthDate: "1994-05-12",
        address: "Jl. Perak Barat No. 10, Surabaya",
        passportNo: "C1234567",
        seamanBookNo: "F7654321",
        nextOfKinName: "Siti Rahma",
        nextOfKinPhone: "628123456789",
        customData: JSON.stringify(sampleCustomData)
      },
      assignment: {
        plannedSignOnDate: new Date(),
        plannedSignOffDate: new Date(Date.now() + 180 * 86400_000),
        contractDurationMonths: 6,
        embarkationPort: "Tanjung Priok"
      },
      vessel: {
        name: "MV. Nusantara Jaya",
        imoNumber: "9451234",
        flag: "Indonesia",
        vesselType: "BULK_CARRIER"
      },
      principal: { name: "PT Nusantara Shipping Lines" },
      rank: { name: "Chief Officer" },
      passportDoc: { expiryDate: "2029-08-14" },
      seamanBookDoc: { expiryDate: "2028-11-20" },
      contractNumber: "SEA/PREVIEW/2026",
      wagePayload: body?.wagePayload || { currency: "USD", basic: 2500, overtime: 800, leavePay: 300 }
    });
  }

  const renderedHtml = renderHtmlTemplate(htmlSource, varsData.flat);
  return NextResponse.json({ renderedHtml, variables: varsData.flat });
}

