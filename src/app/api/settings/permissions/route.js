import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { groupPermissionsByModule } from "@/lib/permissions";
import { requirePermissionApi } from "@/lib/rbac";

export async function GET() {
  const { error } = await requirePermissionApi("settings:roles_manage");
  if (error) return error;

  const permissions = await prisma.permission.findMany({
    orderBy: { sortOrder: "asc" }
  });

  return NextResponse.json({
    modules: groupPermissionsByModule(permissions),
    total: permissions.length
  });
}

