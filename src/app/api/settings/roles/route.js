import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { logAudit, requirePermissionApi } from "@/lib/rbac";

function normalizeRoleCode(input) {
  return String(input || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export async function GET() {
  const { error, session } = await requirePermissionApi("settings:roles_manage");
  if (error) return error;

  if (!session.tenantId) {
    return NextResponse.json({ roles: [] });
  }

  const roles = await prisma.role.findMany({
    where: { tenantId: session.tenantId },
    orderBy: [{ isSystem: "desc" }, { name: "asc" }],
    include: {
      permissions: { include: { permission: true } },
      _count: { select: { users: true } }
    }
  });

  return NextResponse.json({
    roles: roles.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      description: r.description,
      isSystem: r.isSystem,
      isActive: r.isActive,
      userCount: r._count.users,
      permissionKeys: r.permissions.map((rp) => rp.permission.key),
      createdAt: r.createdAt
    }))
  });
}

export async function POST(request) {
  const { error, session } = await requirePermissionApi("settings:roles_manage");
  if (error) return error;

  if (!session.tenantId) {
    return NextResponse.json({ error: "Pilih tenant terlebih dahulu." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const name = String(body?.name || "").trim();
    const code = normalizeRoleCode(body?.code || name);
    const description = body?.description ? String(body.description).trim() : null;
    const permissionKeys = Array.isArray(body?.permissionKeys) ? body.permissionKeys : [];

    if (!name || !code) {
      return NextResponse.json(
        { error: "Nama role dan kode role wajib diisi." },
        { status: 400 }
      );
    }

    const existing = await prisma.role.findUnique({
      where: { tenantId_code: { tenantId: session.tenantId, code } }
    });
    if (existing) {
      return NextResponse.json(
        { error: `Kode role '${code}' sudah ada di perusahaan ini.` },
        { status: 409 }
      );
    }

    const validPerms = await prisma.permission.findMany({
      where: { key: { in: permissionKeys } }
    });

    const created = await prisma.role.create({
      data: {
        tenantId: session.tenantId,
        code,
        name,
        description,
        isSystem: false,
        isActive: true,
        permissions: {
          create: validPerms.map((p) => ({ permissionId: p.id }))
        }
      },
      include: {
        permissions: { include: { permission: true } },
        _count: { select: { users: true } }
      }
    });

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "ROLE_CREATED",
      entityType: "Role",
      entityId: created.id,
      metadata: {
        code: created.code,
        name: created.name,
        permissionKeys: validPerms.map((p) => p.key)
      }
    });

    return NextResponse.json(
      {
        role: {
          id: created.id,
          code: created.code,
          name: created.name,
          description: created.description,
          isSystem: created.isSystem,
          isActive: created.isActive,
          userCount: created._count.users,
          permissionKeys: created.permissions.map((rp) => rp.permission.key)
        }
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create role error:", err);
    return NextResponse.json({ error: "Gagal membuat role baru." }, { status: 500 });
  }
}

