import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { DOCUMENT_CATEGORIES } from "@/lib/master-constants";
import { logAudit, requirePermissionApi } from "@/lib/rbac";

const VALID_CATEGORIES = new Set(DOCUMENT_CATEGORIES.map((c) => c.value));

function normalizeCode(raw) {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export async function GET() {
  const { error, session } = await requirePermissionApi("master:view");
  if (error) return error;

  if (!session.tenantId) return NextResponse.json({ documentTypes: [] });

  const documentTypes = await prisma.documentType.findMany({
    where: { tenantId: session.tenantId },
    orderBy: [{ category: "asc" }, { name: "asc" }],
    include: { _count: { select: { matrices: true } } }
  });

  return NextResponse.json({ documentTypes });
}

export async function POST(request) {
  const { error, session } = await requirePermissionApi("master:manage");
  if (error) return error;

  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const name = String(body?.name || "").trim();
    const code = normalizeCode(body?.code || name);
    const category = VALID_CATEGORIES.has(body?.category) ? body.category : "OTHER";
    const hasExpiry = body?.hasExpiry !== undefined ? Boolean(body.hasExpiry) : true;
    const supportsAuthenticityCheck = Boolean(body?.supportsAuthenticityCheck);
    const verificationPortalUrl = body?.verificationPortalUrl
      ? String(body.verificationPortalUrl).trim()
      : null;

    if (!name || !code) {
      return NextResponse.json(
        { error: "Nama dan kode jenis dokumen wajib diisi." },
        { status: 400 }
      );
    }

    const exists = await prisma.documentType.findUnique({
      where: { tenantId_code: { tenantId: session.tenantId, code } }
    });
    if (exists) {
      return NextResponse.json(
        { error: `Kode dokumen '${code}' sudah ada.` },
        { status: 409 }
      );
    }

    const created = await prisma.documentType.create({
      data: {
        tenantId: session.tenantId,
        code,
        name,
        category,
        hasExpiry,
        supportsAuthenticityCheck,
        verificationPortalUrl,
        isActive: true
      },
      include: { _count: { select: { matrices: true } } }
    });

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "DOCUMENT_TYPE_CREATED",
      entityType: "DocumentType",
      entityId: created.id,
      metadata: { code: created.code, name: created.name }
    });

    return NextResponse.json({ documentType: created }, { status: 201 });
  } catch (err) {
    console.error("Create document type error:", err);
    return NextResponse.json({ error: "Gagal menambah jenis dokumen." }, { status: 500 });
  }
}

