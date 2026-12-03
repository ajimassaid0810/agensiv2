import { NextResponse } from "next/server";
import { createCrewDocumentUpdateRequest } from "@/lib/crew-update-request";
import { prisma } from "@/lib/db";
import { buildCrewWhere } from "@/lib/partner-scope";
import { requirePermissionApi } from "@/lib/rbac";

export async function POST(request, context) {
  const { error, session } = await requirePermissionApi("crew:request_update");
  if (error) return error;

  const { id } = await context.params;
  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  const crew = await prisma.crewProfile.findFirst({
    where: {
      AND: [{ id }, { tenantId: session.tenantId }, buildCrewWhere(session)]
    }
  });
  if (!crew) {
    return NextResponse.json({ error: "Profil Crew tidak ditemukan." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const documentTypeIds = Array.isArray(body?.documentTypeIds)
      ? body.documentTypeIds.map(String)
      : [];
    const staffRequestNote = body?.staffRequestNote
      ? String(body.staffRequestNote).trim()
      : "";

    const baseUrl = process.env.APP_BASE_URL || new URL(request.url).origin;
    const resData = await createCrewDocumentUpdateRequest({
      tenantId: session.tenantId,
      crew,
      documentTypeIds,
      staffRequestNote,
      actorUserId: session.user.id,
      baseUrl
    });

    return NextResponse.json({ ok: true, ...resData }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err?.message || "Gagal membuat permintaan update dokumen." },
      { status: 400 }
    );
  }
}

