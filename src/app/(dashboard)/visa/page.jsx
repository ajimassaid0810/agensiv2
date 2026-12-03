import { redirect } from "next/navigation";
import DocumentCategoryView from "@/components/workspace/DocumentCategoryView";
import { getSession } from "@/lib/auth";
import { getDocumentCategoryOverview } from "@/lib/document-category-overview";
import { hasPermission } from "@/lib/rbac";

export const dynamic = "force-dynamic";
export const metadata = { title: "Visa Management | Crewing Management System" };

export default async function VisaManagementPage({ searchParams }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!session.activePartnerId) redirect("/partners");
  if (!hasPermission(session, "document:view")) redirect("/");

  const sp = await searchParams;
  const overview = await getDocumentCategoryOverview(session, "VISA_TRAVEL");

  return (
    <DocumentCategoryView
      title="Visa Management"
      description={`Visa and travel document status for crew of ${session.activePartner?.name || "this workspace"}, including validity against planned sign-off.`}
      overview={overview}
      basePath="/visa"
      view={sp?.view}
      documentTypesLabel={overview.documentTypes.map((d) => d.name).join(", ")}
      canOpenCrew={hasPermission(session, "crew:view")}
    />
  );
}
