import { redirect } from "next/navigation";
import DocumentMatrixClient from "@/components/master/DocumentMatrixClient";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { buildPrincipalWhere } from "@/lib/partner-scope";
import { hasPermission } from "@/lib/rbac";

export default async function MasterDocumentMatrixPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasPermission(session, "master:view")) redirect("/");

  const [ranks, principals, documentTypes] = session.tenantId
    ? await Promise.all([
        prisma.rank.findMany({
          where: { tenantId: session.tenantId, isActive: true },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }]
        }),
        prisma.principal.findMany({
          where: {
            AND: [{ tenantId: session.tenantId }, { isActive: true }, buildPrincipalWhere(session)]
          },
          orderBy: { name: "asc" }
        }),
        prisma.documentType.findMany({
          where: { tenantId: session.tenantId, isActive: true },
          orderBy: [{ category: "asc" }, { name: "asc" }]
        })
      ])
    : [[], [], []];

  return (
    <DocumentMatrixClient
      ranks={ranks}
      principals={principals}
      documentTypes={documentTypes}
      canManageMatrix={hasPermission(session, "matrix:manage")}
    />
  );
}

