import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(request, context) {
  const { tenantCode } = await context.params;
  const code = String(tenantCode || "").trim().toLowerCase();
  const { searchParams } = new URL(request.url);
  const partnerParam = String(searchParams.get("partner") || "").trim();

  const tenant = await prisma.tenant.findUnique({
    where: { code },
    include: { settings: true }
  });

  if (!tenant || !tenant.isActive) {
    return NextResponse.json(
      { error: "Portal agensi tidak ditemukan atau tidak aktif." },
      { status: 404 }
    );
  }

  const [ranks, documentTypes, partners] = await Promise.all([
    prisma.rank.findMany({
      where: { tenantId: tenant.id, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, code: true, name: true, department: true }
    }),
    prisma.documentType.findMany({
      where: { tenantId: tenant.id, isActive: true },
      orderBy: [{ category: "asc" }, { name: "asc" }],
      select: { id: true, code: true, name: true, category: true, hasExpiry: true }
    }),
    prisma.principal.findMany({
      where: { tenantId: tenant.id, isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true, country: true }
    })
  ]);

  const partnerLower = partnerParam.toLowerCase();
  const matchedPartner = partnerParam
    ? partners.find(
        (p) => p.id === partnerParam || (p.code && p.code.toLowerCase() === partnerLower)
      ) || null
    : null;

  return NextResponse.json({
    tenant: {
      code: tenant.code,
      name: tenant.name,
      appName: tenant.settings?.appName || tenant.name,
      logoUrl: tenant.settings?.logoUrl || null,
      primaryColor: tenant.settings?.primaryColor || "#0F4C81",
      secondaryColor: tenant.settings?.secondaryColor || "#0EA5E9"
    },
    partner: matchedPartner,
    partners,
    ranks,
    documentTypes
  });
}

