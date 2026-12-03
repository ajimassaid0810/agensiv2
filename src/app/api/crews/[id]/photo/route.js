import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { buildCrewWhere } from "@/lib/partner-scope";
import { logAudit, requirePermissionApi } from "@/lib/rbac";
import { createSignedPreviewToken, detectAndValidateFileType, saveUploadedFile } from "@/lib/storage";

const MAX_PHOTO_BYTES = 3 * 1024 * 1024;

/** Upload or replace a crew profile photo (JPG / PNG, max 3 MB). */
export async function POST(request, context) {
  const { error, session } = await requirePermissionApi("crew:edit");
  if (error) return error;
  const { id } = await context.params;

  const crew = await prisma.crewProfile.findFirst({
    where: { AND: [{ id }, { tenantId: session.tenantId }, buildCrewWhere(session)] },
    select: { id: true, crewCode: true }
  });
  if (!crew) return NextResponse.json({ error: "Crew not found." }, { status: 404 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("photo");
  if (!file || typeof file.arrayBuffer !== "function") {
    return NextResponse.json({ error: "Please choose a photo to upload." }, { status: 400 });
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.length > MAX_PHOTO_BYTES) {
    return NextResponse.json({ error: "Photo must be 3 MB or smaller." }, { status: 400 });
  }
  const type = detectAndValidateFileType(buffer);
  if (!type.valid || !["image/jpeg", "image/png"].includes(type.mimeType)) {
    return NextResponse.json({ error: "Photo must be a JPG or PNG image." }, { status: 400 });
  }

  const storageKey = await saveUploadedFile({
    buffer,
    tenantId: session.tenantId,
    submissionId: `crew-photos-${crew.id}`,
    ext: type.ext
  });
  await prisma.crewProfile.update({ where: { id: crew.id }, data: { photoStorageKey: storageKey } });

  await logAudit({
    tenantId: session.tenantId,
    actorUserId: session.user.id,
    action: "CREW_PHOTO_UPDATED",
    entityType: "CrewProfile",
    entityId: crew.id,
    metadata: { crewCode: crew.crewCode }
  });

  return NextResponse.json({
    photoUrl: `/api/files/preview?token=${encodeURIComponent(createSignedPreviewToken(storageKey))}`
  });
}
