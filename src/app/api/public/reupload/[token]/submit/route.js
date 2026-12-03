import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { enqueueSubmissionOcr } from "@/lib/ocr-queue";
import { logAudit } from "@/lib/rbac";
import {
  computeSha256,
  detectAndValidateFileType,
  saveUploadedFile
} from "@/lib/storage";
import { checkPublicRateLimit } from "@/lib/submission-helpers";

export async function POST(request, context) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkPublicRateLimit(`reupload:${ip}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan. Silakan coba sebentar lagi." },
      { status: 429 }
    );
  }

  const { token } = await context.params;
  const cleanToken = String(token || "").trim();

  const submission = await prisma.documentSubmission.findUnique({
    where: { reuploadToken: cleanToken },
    include: { items: true }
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
      { error: "Link upload ulang sudah kedaluwarsa." },
      { status: 410 }
    );
  }

  try {
    const formData = await request.formData();
    const replaceItemIds = formData.getAll("replaceItemIds").map((v) => String(v));
    const replaceFiles = formData.getAll("replaceFiles");

    const additionalDocTypeIds = formData
      .getAll("additionalDocumentTypeIds")
      .map((v) => String(v));
    const additionalFiles = formData.getAll("additionalFiles");

    if (replaceFiles.length !== replaceItemIds.length) {
      return NextResponse.json(
        { error: "Data file pengganti tidak cocok." },
        { status: 400 }
      );
    }
    if (additionalFiles.length !== additionalDocTypeIds.length) {
      return NextResponse.json(
        { error: "Data dokumen tambahan tidak cocok." },
        { status: 400 }
      );
    }

    if (replaceFiles.length === 0 && additionalFiles.length === 0) {
      return NextResponse.json(
        { error: "Pilih minimal 1 dokumen untuk di-upload ulang." },
        { status: 400 }
      );
    }

    const itemById = new Map(submission.items.map((it) => [it.id, it]));
    const nextRound = submission.currentRevisionRound + 1;

    const validAdditionalDocTypes = await prisma.documentType.findMany({
      where: {
        tenantId: submission.tenantId,
        id: { in: additionalDocTypeIds },
        isActive: true
      },
      select: { id: true }
    });
    const validAddDocSet = new Set(validAdditionalDocTypes.map((d) => d.id));

    const preparedReplacements = [];
    for (let i = 0; i < replaceItemIds.length; i++) {
      const targetItem = itemById.get(replaceItemIds[i]);
      const file = replaceFiles[i];
      if (!targetItem || targetItem.itemStatus !== "NEEDS_REUPLOAD") {
        return NextResponse.json(
          { error: "Item dokumen yang diganti tidak valid." },
          { status: 400 }
        );
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      const check = detectAndValidateFileType(buffer);
      if (!check.valid) {
        return NextResponse.json({ error: check.error }, { status: 400 });
      }

      preparedReplacements.push({
        oldItemId: targetItem.id,
        documentTypeId: targetItem.documentTypeId,
        buffer,
        mimeType: check.mimeType,
        ext: check.ext,
        originalFilename: String(file.name || `reupload-${i + 1}.${check.ext}`).slice(0, 180),
        fileSizeBytes: buffer.length,
        fileSha256: computeSha256(buffer)
      });
    }

    const preparedAdditionals = [];
    for (let i = 0; i < additionalDocTypeIds.length; i++) {
      const docTypeId = additionalDocTypeIds[i];
      const file = additionalFiles[i];
      if (!validAddDocSet.has(docTypeId)) {
        return NextResponse.json(
          { error: "Jenis dokumen tambahan tidak valid." },
          { status: 400 }
        );
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      const check = detectAndValidateFileType(buffer);
      if (!check.valid) {
        return NextResponse.json({ error: check.error }, { status: 400 });
      }

      preparedAdditionals.push({
        documentTypeId: docTypeId,
        buffer,
        mimeType: check.mimeType,
        ext: check.ext,
        originalFilename: String(file.name || `tambahan-${i + 1}.${check.ext}`).slice(0, 180),
        fileSizeBytes: buffer.length,
        fileSha256: computeSha256(buffer)
      });
    }

    const newItemsData = [];
    for (const item of [...preparedReplacements, ...preparedAdditionals]) {
      const storageKey = await saveUploadedFile({
        buffer: item.buffer,
        tenantId: submission.tenantId,
        submissionId: submission.id,
        ext: item.ext
      });
      newItemsData.push({
        submissionId: submission.id,
        documentTypeId: item.documentTypeId,
        storageKey,
        originalFilename: item.originalFilename,
        mimeType: item.mimeType,
        fileSizeBytes: item.fileSizeBytes,
        fileSha256: item.fileSha256,
        revisionRound: nextRound,
        itemStatus: "UPLOADED"
      });
    }

    const oldIds = preparedReplacements.map((r) => r.oldItemId);
    await prisma.$transaction(async (tx) => {
      if (oldIds.length > 0) {
        await tx.submissionItem.updateMany({
          where: { id: { in: oldIds } },
          data: { itemStatus: "REPLACED" }
        });
      }

      await tx.submissionItem.createMany({ data: newItemsData });

      await tx.documentSubmission.update({
        where: { id: submission.id },
        data: {
          currentRevisionRound: nextRound,
          status: "PENDING_OCR",
          reuploadToken: null,
          reuploadTokenExpiresAt: null
        }
      });
    });

    await enqueueSubmissionOcr(submission.id);

    await logAudit({
      tenantId: submission.tenantId,
      actorUserId: null,
      action: "CREW_REUPLOAD_SUBMITTED",
      entityType: "DocumentSubmission",
      entityId: submission.id,
      metadata: {
        submissionCode: submission.submissionCode,
        revisionRound: nextRound,
        uploadedCount: newItemsData.length
      }
    });

    return NextResponse.json({
      ok: true,
      submissionCode: submission.submissionCode,
      revisionRound: nextRound,
      uploadedCount: newItemsData.length
    });
  } catch (err) {
    console.error("Reupload submit error:", err);
    return NextResponse.json(
      { error: "Gagal memproses upload ulang." },
      { status: 500 }
    );
  }
}

