import { redirect } from "next/navigation";
import BrandingFormClient from "@/components/BrandingFormClient";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";

export default async function BrandingSettingsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasPermission(session, "settings:branding")) {
    redirect("/");
  }

  return <BrandingFormClient initialSettings={session.tenant?.settings} />;
}

