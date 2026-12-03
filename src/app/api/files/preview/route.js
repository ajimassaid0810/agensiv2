import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { hasAnyPermission } from "@/lib/rbac";
import { readStoredFile, verifySignedPreviewToken } from "@/lib/storage";

const MIME_BY_EXT = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  pdf: "application/pdf"
};

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const token = searchParams.get("token");
  const keyParam = searchParams.get("key");

  let storageKey = null;

  if (token) {
    storageKey = verifySignedPreviewToken(token);
  } else if (keyParam) {
    const session = await getSession();
    if (
      session &&
      hasAnyPermission(session, ["verification:view", "document:view", "crew:view"])
    ) {
      const normalized = String(keyParam).replace(/\\/g, "/");
      if (session.user.isPlatformSuperadmin || normalized.startsWith(`${session.tenantId}/`)) {
        storageKey = normalized;
      }
    }
  }

  if (!storageKey) {
    return NextResponse.json({ error: "Akses file ditolak." }, { status: 403 });
  }

  try {
    const buffer = await readStoredFile(storageKey);
    const ext = storageKey.split(".").pop()?.toLowerCase() || "bin";
    const contentType = MIME_BY_EXT[ext] || "application/octet-stream";

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=300",
        ...(searchParams.get("download") === "1"
          ? { "Content-Disposition": `attachment; filename="${String(searchParams.get("name") || "document").replace(/[^\w.\-]/g, "_")}.${ext}"` }
          : {})
      }
    });
  } catch {
    return NextResponse.json({ error: "File tidak ditemukan." }, { status: 404 });
  }
}

