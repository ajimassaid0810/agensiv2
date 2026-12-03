import { NextResponse } from "next/server";
import { DEFAULT_SEA_HTML_TEMPLATE } from "@/lib/contract-defaults";
import { prisma } from "@/lib/db";
import { canAccessPrincipal, getTargetPrincipalIds } from "@/lib/partner-scope";
import { hasAnyPermission, logAudit, requireAuthApi, requirePermissionApi } from "@/lib/rbac";

export async function GET() {
  const { error, session } = await requireAuthApi();
  if (error) return error;

  if (!hasAnyPermission(session, ["contract_template:manage", "contract:generate", "assignment:view"])) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  if (!session.tenantId) return NextResponse.json({ templates: [] });

  const targetIds = getTargetPrincipalIds(session);
  const partnerFilter =
    targetIds === null
      ? {}
      : {
          OR: [{ principalId: null }, { principalId: { in: targetIds } }]
        };

  const templates = await prisma.contractTemplate.findMany({
    where: {
      AND: [{ tenantId: session.tenantId }, partnerFilter]
    },
    orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
    include: {
      principal: { select: { id: true, name: true } },
      _count: { select: { contracts: true } }
    }
  });

  return NextResponse.json({ templates });
}

export async function POST(request) {
  const { error, session } = await requirePermissionApi("contract_template:manage");
  if (error) return error;

  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const name = String(body?.name || "").trim();
    const principalId = body?.principalId ? String(body.principalId) : null;
    const paperSize = body?.paperSize === "LETTER" ? "LETTER" : "A4";
    const isDefault = Boolean(body?.isDefault);
    const htmlContent = body?.htmlContent
      ? String(body.htmlContent)
      : DEFAULT_SEA_HTML_TEMPLATE;

    if (!name) {
      return NextResponse.json({ error: "Nama template wajib diisi." }, { status: 400 });
    }

    if (principalId) {
      const p = await prisma.principal.findFirst({
        where: { id: principalId, tenantId: session.tenantId }
      });
      if (!p) {
        return NextResponse.json({ error: "Principal tidak valid." }, { status: 400 });
      }
      if (!canAccessPrincipal(session, p.id)) {
        return NextResponse.json(
          { error: "Anda tidak memiliki akses ke Business Partner ini." },
          { status: 403 }
        );
      }
    }

    const created = await prisma.$transaction(async (tx) => {
      if (isDefault) {
        await tx.contractTemplate.updateMany({
          where: { tenantId: session.tenantId, isDefault: true },
          data: { isDefault: false }
        });
      }

      return tx.contractTemplate.create({
        data: {
          tenantId: session.tenantId,
          principalId,
          name,
          templateType: "HTML_TEMPLATE",
          htmlContent,
          paperSize,
          isDefault,
          isActive: true
        },
        include: {
          principal: { select: { id: true, name: true } },
          _count: { select: { contracts: true } }
        }
      });
    });

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "CONTRACT_TEMPLATE_CREATED",
      entityType: "ContractTemplate",
      entityId: created.id,
      metadata: { name: created.name }
    });

    return NextResponse.json({ template: created }, { status: 201 });
  } catch (err) {
    console.error("Create contract template error:", err);
    return NextResponse.json({ error: "Gagal membuat template kontrak." }, { status: 500 });
  }
}

