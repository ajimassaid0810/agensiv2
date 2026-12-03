import { redirect } from "next/navigation";
import RanksClient from "@/components/master/RanksClient";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasPermission } from "@/lib/rbac";

export default async function MasterRanksPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasPermission(session, "master:view")) redirect("/");

  const ranks = session.tenantId
    ? await prisma.rank.findMany({
        where: { tenantId: session.tenantId },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }]
      })
    : [];

  return (
    <RanksClient
      initialRanks={ranks}
      canManage={hasPermission(session, "master:manage")}
    />
  );
}

