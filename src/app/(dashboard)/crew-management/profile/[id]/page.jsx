import { notFound } from "next/navigation";
import CrewProfileClient from "@/components/crew-management/CrewProfileClient";
import { prisma } from "@/lib/db";
import { getCrewProfile } from "@/lib/crew-management";
import { requireCrewManagement } from "@/lib/crew-management-guard";
import { hasPermission } from "@/lib/rbac";
import { createSignedPreviewToken } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const metadata = { title: "Crew Profile | Crewing Management System" };

export default async function CrewProfilePage({ params, searchParams }) {
  const session = await requireCrewManagement("crew:view");
  const { id } = await params;
  const sp = await searchParams;

  const profile = await getCrewProfile(session, id);
  if (!profile) notFound();

  const canEdit = hasPermission(session, "crew:edit");
  const ranks = canEdit
    ? await prisma.rank.findMany({
        where: { tenantId: session.tenantId, isActive: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: { id: true, name: true }
      })
    : [];
  const { photoStorageKey, ...crew } = profile;

  return (
    <CrewProfileClient
      crew={crew}
      photoUrl={photoStorageKey ? `/api/files/preview?token=${encodeURIComponent(createSignedPreviewToken(photoStorageKey))}` : null}
      ranks={ranks}
      openEdit={sp?.edit === "1" && canEdit}
      access={{
        canEdit,
        canViewFamily: hasPermission(session, "crew:family_view"),
        canViewDocuments: hasPermission(session, "document:view"),
        canViewExpiry: hasPermission(session, "expiry:view"),
        canViewVerification: hasPermission(session, "verification:view")
      }}
    />
  );
}
