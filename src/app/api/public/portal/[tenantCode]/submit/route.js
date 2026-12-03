import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { enqueueSubmissionOcr } from "@/lib/ocr-queue";
import { logAudit } from "@/lib/rbac";
import { registerCandidate } from "@/lib/recruitment";
import {
  computeSha256,
  detectAndValidateFileType,
  saveUploadedFile
} from "@/lib/storage";
import {
  checkPublicRateLimit,
  generateSubmissionCode,
  normalizeIndonesianPhone
} from "@/lib/submission-helpers";

const MAX_FILES_PER_SUBMISSION = 15;

export async function POST(request, context) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkPublicRateLimit(`portal:${ip}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan upload. Silakan coba 1 menit lagi." },
      { status: 429 }
    );
  }

  const { tenantCode } = await context.params;
  const code = String(tenantCode || "").trim().toLowerCase();

  const tenant = await prisma.tenant.findUnique({ where: { code } });
  if (!tenant || !tenant.isActive) {
    return NextResponse.json(
      { error: "Portal agensi tidak ditemukan atau tidak aktif." },
      { status: 404 }
    );
  }

  try {
    const formData = await request.formData();
    const firstName = String(formData.get("firstName") || "").trim();
    const lastName = String(formData.get("lastName") || "").trim();
    const applicantName =
      String(formData.get("applicantName") || "").trim() || [firstName, lastName].filter(Boolean).join(" ");
    const phone = normalizeIndonesianPhone(formData.get("phone"));
    const email = formData.get("email") ? String(formData.get("email")).trim().toLowerCase() : null;
    const rankId = formData.get("rankId") ? String(formData.get("rankId")).trim() : null;
    const partnerHint = String(
      formData.get("targetPrincipalId") || formData.get("partner") || ""
    ).trim();
    const passportNoHint = formData.get("passportNoHint")
      ? String(formData.get("passportNoHint")).trim().toUpperCase()
      : null;
    const seamanBookNoHint = formData.get("seamanBookNoHint")
      ? String(formData.get("seamanBookNoHint")).trim().toUpperCase()
      : null;

    let targetPrincipalId = null;
    if (partnerHint) {
      const matchedPartner = await prisma.principal.findFirst({
        where: {
          tenantId: tenant.id,
          isActive: true,
          OR: [{ id: partnerHint }, { code: partnerHint.toLowerCase() }]
        },
        select: { id: true }
      });
      if (matchedPartner) {
        targetPrincipalId = matchedPartner.id;
      }
    }

    if (!applicantName || !phone || phone.length < 9) {
      return NextResponse.json(
        { error: "Nama lengkap dan nomor WhatsApp aktif wajib diisi dengan benar." },
        { status: 400 }
      );
    }

    if (rankId) {
      const rank = await prisma.rank.findFirst({
        where: { id: rankId, tenantId: tenant.id, isActive: true }
      });
      if (!rank) {
        return NextResponse.json({ error: "Posisi/Rank tidak valid." }, { status: 400 });
      }
    }

    const docTypeIds = formData.getAll("documentTypeIds").map((v) => String(v));
    const files = formData.getAll("files");

    // Documents are optional at registration; missing ones are requested later in recruitment.
    if (files.length !== docTypeIds.length) {
      return NextResponse.json(
        { error: "Setiap file harus memiliki jenis dokumen." },
        { status: 400 }
      );
    }

    if (files.length > MAX_FILES_PER_SUBMISSION) {
      return NextResponse.json(
        { error: `Maksimal ${MAX_FILES_PER_SUBMISSION} dokumen per pengiriman.` },
        { status: 400 }
      );
    }

    const validDocTypes = await prisma.documentType.findMany({
      where: { tenantId: tenant.id, id: { in: docTypeIds }, isActive: true },
      select: { id: true, name: true }
    });
    const validDocSet = new Set(validDocTypes.map((d) => d.id));

    const preparedFiles = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const documentTypeId = docTypeIds[i];

      if (!validDocSet.has(documentTypeId)) {
        return NextResponse.json(
          { error: `Jenis dokumen pada baris #${i + 1} tidak valid.` },
          { status: 400 }
        );
      }

      if (!file || typeof file.arrayBuffer !== "function") {
        return NextResponse.json(
          { error: `File pada baris #${i + 1} tidak valid.` },
          { status: 400 }
        );
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      const check = detectAndValidateFileType(buffer);
      if (!check.valid) {
        return NextResponse.json(
          { error: `Baris #${i + 1} (${file.name || "file"}): ${check.error}` },
          { status: 400 }
        );
      }

      preparedFiles.push({
        documentTypeId,
        buffer,
        mimeType: check.mimeType,
        ext: check.ext,
        originalFilename: String(file.name || `dokumen-${i + 1}.${check.ext}`).slice(0, 180),
        fileSizeBytes: buffer.length,
        fileSha256: computeSha256(buffer)
      });
    }

    // Candidate Registration: every application belongs to a Candidate ID (generated here,
    // or the existing one if this person already has an application in progress).
    // No Crew ID is involved at this point.
    const submissionCode = generateSubmissionCode();
    const { submission, candidate } = await prisma.$transaction(async (tx) => {
      const field = (k) => (formData.get(k) ? String(formData.get(k)) : undefined);
      const { candidate } = await registerCandidate(tx, {
        tenantId: tenant.id,
        input: {
          firstName,
          lastName,
          fullName: applicantName,
          phone,
          whatsapp: field("whatsapp") || phone,
          email,
          rankId: rankId || null,
          passportNo: passportNoHint,
          seamanBookNo: seamanBookNoHint,
          birthDate: field("birthDate"),
          gender: field("gender"),
          nationality: field("nationality"),
          previousVesselExperience: field("previousVesselExperience"),
          seaServiceExperience: field("seaServiceExperience"),
          seaServiceMonths: field("seaServiceMonths"),
          applicationSource: field("applicationSource") || "REGISTRATION_LINK"
        },
        proposedPrincipalId: targetPrincipalId,
        actorUserId: null,
        source: `registration link (${submissionCode})`
      });
      // Create submission first so files store cleanly under its ID
      const submission = await tx.documentSubmission.create({
        data: {
          tenantId: tenant.id,
          submissionCode,
          targetPrincipalId,
          applicantName,
          phone,
          email,
          rankId: rankId || null,
          passportNoHint,
          seamanBookNoHint,
          status: "PENDING_OCR",
          currentRevisionRound: 1,
          candidateId: candidate.id
        }
      });
      return { submission, candidate };
    });

    const itemsToCreate = [];
    for (const f of preparedFiles) {
      const storageKey = await saveUploadedFile({
        buffer: f.buffer,
        tenantId: tenant.id,
        submissionId: submission.id,
        ext: f.ext
      });
      itemsToCreate.push({
        submissionId: submission.id,
        documentTypeId: f.documentTypeId,
        storageKey,
        originalFilename: f.originalFilename,
        mimeType: f.mimeType,
        fileSizeBytes: f.fileSizeBytes,
        fileSha256: f.fileSha256,
        revisionRound: 1,
        itemStatus: "UPLOADED"
      });
    }

    if (itemsToCreate.length > 0) {
      await prisma.submissionItem.createMany({ data: itemsToCreate });
      await enqueueSubmissionOcr(submission.id);
    } else {
      // Registration without documents: keep only the candidate; nothing for the document queue.
      await prisma.documentSubmission.delete({ where: { id: submission.id } });
    }

    await logAudit({
      tenantId: tenant.id,
      actorUserId: null,
      action: "CREW_SUBMISSION_CREATED",
      entityType: "DocumentSubmission",
      entityId: submission.id,
      metadata: {
        submissionCode: submission.submissionCode,
        candidateCode: candidate.candidateCode,
        applicantName,
        targetPrincipalId,
        itemCount: itemsToCreate.length
      }
    });

    return NextResponse.json(
      {
        ok: true,
        submissionId: itemsToCreate.length > 0 ? submission.id : null,
        submissionCode: itemsToCreate.length > 0 ? submission.submissionCode : null,
        candidateCode: candidate.candidateCode,
        itemCount: itemsToCreate.length
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Crew portal submit error:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menyimpan berkas." },
      { status: 500 }
    );
  }
}

