import { redirect } from "next/navigation";
import ClientCustomizationClient from "@/components/settings/ClientCustomizationClient";
import { getSession } from "@/lib/auth";
import { parseCustomFieldsSchema } from "@/lib/customization";
import { hasAnyPermission, hasPermission } from "@/lib/rbac";

export default async function ClientCustomizationPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  if (!hasAnyPermission(session, ["settings:branding", "settings:custom_fields"])) {
    redirect("/");
  }

  const customFields = parseCustomFieldsSchema(session.tenant?.settings?.customFieldsSchema);

  return (
    <ClientCustomizationClient
      initialSettings={session.tenant?.settings}
      initialCustomFields={customFields}
      canEditBranding={hasPermission(session, "settings:branding")}
      canEditCustomFields={hasPermission(session, "settings:custom_fields")}
    />
  );
}

