import { notFound } from "next/navigation";
import ShipOwnerCandidatesClient from "@/components/recruitment/ShipOwnerCandidatesClient";
import { getRecruitmentContext, serialize } from "@/lib/recruitment-page-data";
import { listCandidates } from "@/lib/recruitment-queries";
import { getShipOwnerLogo } from "@/lib/ship-owner-images";
import { prisma } from "@/lib/db";

export default async function ShipOwnerCandidatesPage({ params }) {
  const { principalId } = await params;
  const ctx = await getRecruitmentContext();
  // Isolation: only Ship Owners this user may access are listed.
  const shipOwner = ctx.shipOwners.find((s) => s.id === principalId);
  if (!shipOwner) notFound();
  const full = await prisma.principal.findUnique({ where: { id: principalId }, select: { code: true } });
  const candidates = await listCandidates(ctx.session, "shipowner", { principalId });
  return (
    <ShipOwnerCandidatesClient
      shipOwner={{ ...shipOwner, logoUrl: getShipOwnerLogo(full?.code) }}
      initial={serialize(candidates)}
      ranks={ctx.ranks}
      nationalities={ctx.nationalities}
      shipOwners={ctx.shipOwners}
      vessels={ctx.vessels}
      perms={ctx.perms}
    />
  );
}
