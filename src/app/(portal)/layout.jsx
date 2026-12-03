import { redirect } from "next/navigation";
import PortalHeader from "@/components/partners/PortalHeader";
import { getSession } from "@/lib/auth";

/**
 * Layout for the Ship Owner Selection (Main Menu).
 * Intentionally independent from the (dashboard) layout: no sidebar and no
 * operational navigation. The sidebar appears once a Ship Owner workspace is opened.
 */
export default async function PortalLayout({ children }) {
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <div className="min-h-screen bg-[#F6F8F7]">
      <PortalHeader
        user={{
          fullName: session.user?.fullName,
          email: session.user?.email,
          roleName: session.user?.roleName
        }}
      />
      <main className="mx-auto w-full max-w-[1400px] px-4 py-8 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}
