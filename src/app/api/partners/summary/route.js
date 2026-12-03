import { NextResponse } from "next/server";
import { getAgencyPartnersSummary } from "@/lib/partner-summary";
import { requireAuthApi } from "@/lib/rbac";

export async function GET() {
  const { error, session } = await requireAuthApi();
  if (error) return error;

  if (!session.tenantId) {
    return NextResponse.json({ partners: [], activePartnerId: null });
  }

  const partners = await getAgencyPartnersSummary(session);
  return NextResponse.json({
    partners,
    activePartnerId: session.activePartnerId
  });
}
