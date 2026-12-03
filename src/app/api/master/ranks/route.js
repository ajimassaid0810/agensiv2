import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { RANK_DEPARTMENTS } from "@/lib/master-constants";
import { logAudit, requirePermissionApi } from "@/lib/rbac";

const VALID_DEPARTMENTS = new Set(RANK_DEPARTMENTS.map((d) => d.value));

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

  if (!session.tenantId) return NextResponse.json({ ranks: [] });

  const ranks = await prisma.rank.findMany({
    where: { tenantId: session.tenantId },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { matrices: true } } }
  });

  return NextResponse.json({ ranks });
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
    const department = VALID_DEPARTMENTS.has(body?.department) ? body.department : "DECK";
    const sortOrder = Number.isFinite(Number(body?.sortOrder)) ? Number(body.sortOrder) : 100;

    if (!name || !code) {
      return NextResponse.json({ error: "Nama dan kode rank wajib diisi." }, { status: 400 });
    }

    const exists = await prisma.rank.findUnique({
      where: { tenantId_code: { tenantId: session.tenantId, code } }
    });
    if (exists) {
      return NextResponse.json({ error: `Kode rank '${code}' sudah ada.` }, { status: 409 });
    }

    const created = await prisma.rank.create({
      data: {
        tenantId: session.tenantId,
        code,
        name,
        department,
        sortOrder,
        isActive: true
      },
      include: { _count: { select: { matrices: true } } }
    });

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "RANK_CREATED",
      entityType: "Rank",
      entityId: created.id,
      metadata: { code: created.code, name: created.name }
    });

    return NextResponse.json({ rank: created }, { status: 201 });
  } catch (err) {
    console.error("Create rank error:", err);
    return NextResponse.json({ error: "Gagal menambah rank." }, { status: 500 });
  }
}

