import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(_request, context) {
  const { token } = await context.params;
  const cleanToken = String(token || "").trim();

  if (!cleanToken) {
    return NextResponse.json({ error: "Token tidak valid." }, { status: 400 });
  }

  const submission = await prisma.documentSubmission.findUnique({
    where: { reuploadToken: cleanToken },
    include: {
      tenant: { include: { settings: true } },
      rank: { select: { id: true, name: true, code: true } },
      items: {
        include: {
          documentType: { select: { id: true, code: true, name: true, category: true } }
        },
        orderBy: { createdAt: "asc" }
      }
    }
  });

  if (!submission) {
    return NextResponse.json(
      { error: "Link upload ulang tidak ditemukan atau sudah digunakan." },
      { status: 404 }
    );
  }

  if (
    submission.reuploadTokenExpiresAt &&
    new Date(submission.reuploadTokenExpiresAt) < new Date()
  ) {
    return NextResponse.json(
      { error: "Link upload ulang sudah kedaluwarsa. Hubungi staff kami untuk link baru." },
      { status: 410 }
    );
  }

  const documentTypes = await prisma.documentType.findMany({
    where: { tenantId: submission.tenantId, isActive: true },
    orderBy: [{ category: "asc" }, { name: "asc" }],
    select: { id: true, code: true, name: true, category: true }
  });

  const itemsNeedingReupload = submission.items.filter(
    (item) => item.itemStatus === "NEEDS_REUPLOAD"
  );
  const alreadyApprovedItems = submission.items.filter(
    (item) => item.itemStatus === "APPROVED"
  );

  return NextResponse.json({
    tenant: {
      code: submission.tenant.code,
      name: submission.tenant.name,
      appName: submission.tenant.settings?.appName || submission.tenant.name,
      logoUrl: submission.tenant.settings?.logoUrl || null,
      primaryColor: submission.tenant.settings?.primaryColor || "#0F4C81"
    },
    submission: {
      id: submission.id,
      submissionCode: submission.submissionCode,
      applicantName: submission.applicantName,
      rankName: submission.rank?.name || "-",
      staffRequestNote: submission.staffRequestNote,
      currentRevisionRound: submission.currentRevisionRound
    },
    itemsNeedingReupload,
    alreadyApprovedItems,
    documentTypes
  });
}

