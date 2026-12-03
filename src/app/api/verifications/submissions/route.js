import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { buildSubmissionWhere } from "@/lib/partner-scope";
import { requirePermissionApi } from "@/lib/rbac";

export async function GET(request) {
  const { error, session } = await requirePermissionApi("verification:view");
  if (error) return error;

  if (!session.tenantId) {
    return NextResponse.json({ submissions: [] });
  }

  const { searchParams } = new URL(request.url);
  const statusFilter = searchParams.get("status") || "PENDING_REVIEW";
  const search = String(searchParams.get("search") || "").trim();

  let statusWhere = {};
  if (statusFilter === "PENDING_REVIEW") {
    statusWhere = { status: { in: ["PENDING_REVIEW", "PENDING_OCR"] } };
  } else if (statusFilter === "NEED_REUPLOAD") {
    statusWhere = { status: "NEED_REUPLOAD" };
  } else if (statusFilter === "DONE") {
    statusWhere = {
      status: { in: ["LINKED_TO_CANDIDATE", "CONVERTED_TO_NEW_CREW", "ASSIGNED_TO_EXISTING_CREW", "REJECTED"] }
    };
  }

  const submissions = await prisma.documentSubmission.findMany({
    where: {
      AND: [
        { tenantId: session.tenantId },
        buildSubmissionWhere(session),
        statusWhere,
        ...(search
          ? [
              {
                OR: [
                  { submissionCode: { contains: search } },
                  { applicantName: { contains: search } },
                  { phone: { contains: search } }
                ]
              }
            ]
          : [])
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
  });

  return NextResponse.json({ submissions });
}

