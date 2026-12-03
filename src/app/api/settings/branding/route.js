import { NextResponse } from "next/server";
import { buildCustomizationUpdateData } from "@/lib/customization";
import { prisma } from "@/lib/db";
import { logAudit, requirePermissionApi } from "@/lib/rbac";

export async function GET() {
  const { error, session } = await requirePermissionApi("settings:branding");
  if (error) return error;

  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: session.tenantId },
    include: { settings: true }
  });

  return NextResponse.json({ tenant });
}

export async function PATCH(request) {
  const { error, session } = await requirePermissionApi("settings:branding");
  if (error) return error;

  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const existingSettings = await prisma.tenantSetting.findUnique({
      where: { tenantId: session.tenantId }
    });

    const { error: valError, data } = buildCustomizationUpdateData(body, {
      existingSettings,
      allowBranding: true,
      allowCustomFields: false
    });
    if (valError) {
      return NextResponse.json({ error: valError }, { status: 400 });
    }

    const updated = await prisma.tenantSetting.update({
      where: { tenantId: session.tenantId },
      data
    });

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "BRANDING_UPDATED",
      entityType: "TenantSetting",
      entityId: updated.id,
      metadata: {
        appName: updated.appName,
        primaryColor: updated.primaryColor,
        secondaryColor: updated.secondaryColor,
        sharedCrewPoolEnabled: updated.sharedCrewPoolEnabled
      }
    });

    return NextResponse.json({ settings: updated });
  } catch (err) {
    console.error("Update branding error:", err);
    return NextResponse.json({ error: "Gagal memperbarui branding." }, { status: 500 });
  }
}

