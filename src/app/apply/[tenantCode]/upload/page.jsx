import { notFound } from "next/navigation";
import CrewUploadForm from "@/components/portal/CrewUploadForm";
import { prisma } from "@/lib/db";

export default async function CrewPortalUploadPage({ params, searchParams }) {
  const { tenantCode } = await params;
  const sp = (await searchParams) || {};
  const partnerParam = String(sp.partner || "").trim();
  const code = String(tenantCode || "").trim().toLowerCase();

  const tenant = await prisma.tenant.findUnique({
    where: { code },
    include: { settings: true }
  });

  if (!tenant || !tenant.isActive) {
    notFound();
  }

  const [ranks, documentTypes, partners] = await Promise.all([
    prisma.rank.findMany({
      where: { tenantId: tenant.id, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, code: true, name: true }
    }),
    prisma.documentType.findMany({
      where: { tenantId: tenant.id, isActive: true },
      orderBy: [{ category: "asc" }, { name: "asc" }],
      select: { id: true, code: true, name: true }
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

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-6 sm:py-10">
      <CrewUploadForm
        tenant={{
          code: tenant.code,
          name: tenant.name,
          appName: tenant.settings?.appName || tenant.name,
          logoUrl: tenant.settings?.logoUrl || null,
          primaryColor: tenant.settings?.primaryColor || "#0F4C81"
        }}
        initialPartner={matchedPartner}
        partners={partners}
        ranks={ranks}
        documentTypes={documentTypes}
      />
    </main>
  );
}

