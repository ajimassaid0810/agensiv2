import { redirect } from "next/navigation";
import ContractTemplatesClient from "@/components/contracts/ContractTemplatesClient";
import { getSession } from "@/lib/auth";
import { parseCustomFieldsSchema } from "@/lib/customization";
import { prisma } from "@/lib/db";
import { buildPrincipalWhere, getTargetPrincipalIds } from "@/lib/partner-scope";
import { hasPermission } from "@/lib/rbac";

export default async function ContractTemplatesPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasPermission(session, "contract_template:manage")) redirect("/");

  const targetIds = getTargetPrincipalIds(session);
  const templatePartnerFilter =
    targetIds === null
      ? {}
      : { OR: [{ principalId: null }, { principalId: { in: targetIds } }] };

  const [templates, principals] = session.tenantId
    ? await Promise.all([
        prisma.contractTemplate.findMany({
          where: {
            AND: [{ tenantId: session.tenantId }, templatePartnerFilter]
          },
          orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
          include: {
            principal: { select: { id: true, name: true } },
            _count: { select: { contracts: true } }
          }
        }),
        prisma.principal.findMany({
          where: {
            AND: [{ tenantId: session.tenantId }, { isActive: true }, buildPrincipalWhere(session)]
          },
          orderBy: { name: "asc" },
          select: { id: true, name: true }
        })
      ])
    : [[], []];

  const customFields = parseCustomFieldsSchema(
    session.tenant?.settings?.customFieldsSchema
  ).filter((cf) => cf.entity === "CREW");

  return (
    <ContractTemplatesClient
      initialTemplates={templates}
      principals={principals}
      customFields={customFields}
    />
  );
}

