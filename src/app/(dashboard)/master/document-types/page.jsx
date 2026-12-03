import { redirect } from "next/navigation";
import DocumentTypesClient from "@/components/master/DocumentTypesClient";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasPermission } from "@/lib/rbac";

export default async function MasterDocumentTypesPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasPermission(session, "master:view")) redirect("/");

  const documentTypes = session.tenantId
    ? await prisma.documentType.findMany({
        where: { tenantId: session.tenantId },
        orderBy: [{ category: "asc" }, { name: "asc" }],
        include: { _count: { select: { matrices: true } } }
      })
    : [];

  return (
    <DocumentTypesClient
      initialDocs={documentTypes}
      canManage={hasPermission(session, "master:manage")}
    />
  );
}

