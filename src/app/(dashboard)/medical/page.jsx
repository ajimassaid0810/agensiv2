import { redirect } from "next/navigation";
import DocumentCategoryView from "@/components/workspace/DocumentCategoryView";
import { getSession } from "@/lib/auth";
import { getDocumentCategoryOverview } from "@/lib/document-category-overview";
import { hasPermission } from "@/lib/rbac";

export const dynamic = "force-dynamic";
export const metadata = { title: "Medical Management | Crewing Management System" };

export default async function MedicalManagementPage({ searchParams }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!session.activePartnerId) redirect("/partners");
  if (!hasPermission(session, "document:view")) redirect("/");

  const sp = await searchParams;
  const overview = await getDocumentCategoryOverview(session, "MEDICAL");

  return (
    <DocumentCategoryView
      title="Medical Management"
      description={`Medical examination and vaccination status for crew of ${session.activePartner?.name || "this workspace"}.`}
      overview={overview}
      basePath="/medical"
      view={sp?.view}
      documentTypesLabel={overview.documentTypes.map((d) => d.name).join(", ")}
      canOpenCrew={hasPermission(session, "crew:view")}
    />
  );
}
