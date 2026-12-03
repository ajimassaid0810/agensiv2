import { NextResponse } from "next/server";
import { DEFAULT_SEA_HTML_TEMPLATE } from "@/lib/contract-defaults";
import { prisma } from "@/lib/db";
import { requirePermissionApi } from "@/lib/rbac";

export async function POST() {
  const { error, session } = await requirePermissionApi("contract_template:manage");
  if (error) return error;

  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  const count = await prisma.contractTemplate.count({
    where: { tenantId: session.tenantId }
  });

  const created = await prisma.contractTemplate.create({
    data: {
      tenantId: session.tenantId,
      name: "Template Standar PKL / SEA Maritim",
      templateType: "HTML_TEMPLATE",
      htmlContent: DEFAULT_SEA_HTML_TEMPLATE,
      paperSize: "A4",
      isDefault: count === 0,
      isActive: true
    },
    include: {
      principal: { select: { id: true, name: true } },
      _count: { select: { contracts: true } }
    }
  });

  return NextResponse.json({ template: created }, { status: 201 });
}

