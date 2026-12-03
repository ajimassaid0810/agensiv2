import { redirect } from "next/navigation";
import VerificationsInboxClient from "@/components/verifications/VerificationsInboxClient";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { buildSubmissionWhere } from "@/lib/partner-scope";
import { hasPermission } from "@/lib/rbac";

export default async function VerificationsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasPermission(session, "verification:view")) redirect("/");

  const submissions = session.tenantId
    ? await prisma.documentSubmission.findMany({
        where: {
          AND: [
            { tenantId: session.tenantId },
            buildSubmissionWhere(session),
            { status: { in: ["PENDING_REVIEW", "PENDING_OCR"] } }
          ]
        },
        orderBy: { updatedAt: "desc" },
        include: {
          rank: { select: { id: true, code: true, name: true } },
          targetPrincipal: { select: { id: true, code: true, name: true } },
          candidate: { select: { id: true, candidateCode: true } },
      matchedCrew: {
            select: { id: true, crewCode: true, fullName: true, phone: true }
          },
          items: {
            where: { itemStatus: { not: "REPLACED" } },
            select: {
              id: true,
              itemStatus: true,
              expiryStatus: true,
              authenticityStatus: true,
              storageKey: true
            }
          }
        }
      })
    : [];

  return <VerificationsInboxClient initialSubmissions={submissions} />;
}

