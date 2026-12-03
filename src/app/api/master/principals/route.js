import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { buildPrincipalWhere } from "@/lib/partner-scope";
import { logAudit, requirePermissionApi } from "@/lib/rbac";

export async function GET() {
  const { error, session } = await requirePermissionApi("master:view");
  if (error) return error;

  if (!session.tenantId) return NextResponse.json({ principals: [] });

  const principals = await prisma.principal.findMany({
    where: {
      AND: [{ tenantId: session.tenantId }, buildPrincipalWhere(session)]
    },
    orderBy: { name: "asc" },
    include: {
      vessels: { orderBy: { name: "asc" } }
    }
  });

  return NextResponse.json({ principals });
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
    const codeRaw = body?.code ? String(body.code).trim().toLowerCase() : "";
    const code = codeRaw
      ? codeRaw.replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "")
      : null;
    const country = String(body?.country || "Indonesia").trim();
    const picName = body?.picName ? String(body.picName).trim() : null;
    const picEmail = body?.picEmail ? String(body.picEmail).trim() : null;
    const picPhone = body?.picPhone ? String(body.picPhone).trim() : null;

    if (!name) {
      return NextResponse.json({ error: "Nama principal wajib diisi." }, { status: 400 });
    }

    if (code) {
      const existingCode = await prisma.principal.findFirst({
        where: { tenantId: session.tenantId, code }
      });
      if (existingCode) {
        return NextResponse.json(
          { error: `Kode partner "${code}" sudah digunakan.` },
          { status: 409 }
        );
      }
    }

    const created = await prisma.$transaction(async (tx) => {
      const principal = await tx.principal.create({
        data: {
          tenantId: session.tenantId,
          code,
          name,
          country: country || "Indonesia",
          picName,
          picEmail,
          picPhone,
          isActive: true
        },
        include: { vessels: true }
      });

      if (session.user?.partnerAccessMode === "SELECTED_PARTNERS") {
        await tx.userPartnerAccess.create({
          data: {
            userId: session.user.id,
            principalId: principal.id
          }
        });
      }

      return principal;
    });

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "PRINCIPAL_CREATED",
      entityType: "Principal",
      entityId: created.id,
      metadata: { name: created.name }
    });

    return NextResponse.json({ principal: created }, { status: 201 });
  } catch (err) {
    console.error("Create principal error:", err);
    return NextResponse.json({ error: "Gagal menambah principal." }, { status: 500 });
  }
}

