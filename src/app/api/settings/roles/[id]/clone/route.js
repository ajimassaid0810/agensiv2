import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { logAudit, requirePermissionApi } from "@/lib/rbac";

export async function POST(_request, context) {
  const { error, session } = await requirePermissionApi("settings:roles_manage");
  if (error) return error;

  const { id } = await context.params;
  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak ditemukan." }, { status: 400 });
  }

  const source = await prisma.role.findFirst({
    where: { id, tenantId: session.tenantId },
    include: { permissions: true }
  });

  if (!source) {
    return NextResponse.json({ error: "Role sumber tidak ditemukan." }, { status: 404 });
  }

  let suffix = 1;
  let candidateCode = `${source.code}_COPY`;
  while (
    await prisma.role.findUnique({
      where: { tenantId_code: { tenantId: session.tenantId, code: candidateCode } }
    })
  ) {
    suffix += 1;
    candidateCode = `${source.code}_COPY_${suffix}`;
  }

  const cloned = await prisma.role.create({
    data: {
      tenantId: session.tenantId,
      code: candidateCode,
      name: `${source.name} (Salinan)`,
      description: source.description,
      isSystem: false,
      isActive: true,
      permissions: {
        create: source.permissions.map((p) => ({ permissionId: p.permissionId }))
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
    action: "ROLE_CLONED",
    entityType: "Role",
    entityId: cloned.id,
    metadata: { sourceRoleId: source.id, newCode: cloned.code }
  });

  return NextResponse.json(
    {
      role: {
        id: cloned.id,
        code: cloned.code,
        name: cloned.name,
        description: cloned.description,
        isSystem: cloned.isSystem,
        isActive: cloned.isActive,
        userCount: cloned._count.users,
        permissionKeys: cloned.permissions.map((rp) => rp.permission.key)
      }
    },
    { status: 201 }
  );
}

