import { redirect } from "next/navigation";
import PrincipalsVesselsClient from "@/components/master/PrincipalsVesselsClient";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { buildPrincipalWhere } from "@/lib/partner-scope";
import { hasPermission } from "@/lib/rbac";

export default async function MasterPrincipalsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasPermission(session, "master:view")) redirect("/");

  const principals = session.tenantId
    ? await prisma.principal.findMany({
        where: {
          AND: [{ tenantId: session.tenantId }, buildPrincipalWhere(session)]
        },
        orderBy: { name: "asc" },
        include: { vessels: { orderBy: { name: "asc" } } }
      })
    : [];

  return (
    <PrincipalsVesselsClient
      initialPrincipals={principals}
      canManage={hasPermission(session, "master:manage")}
    />
  );
}

