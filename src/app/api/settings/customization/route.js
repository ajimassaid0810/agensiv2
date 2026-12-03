import { NextResponse } from "next/server";
import {
  buildCustomizationUpdateData,
  parseCustomFieldsSchema
} from "@/lib/customization";
import { prisma } from "@/lib/db";
import { hasAnyPermission, hasPermission, logAudit, requireAuthApi } from "@/lib/rbac";

export async function GET() {
  const { error, session } = await requireAuthApi();
  if (error) return error;

  if (!hasAnyPermission(session, ["settings:branding", "settings:custom_fields"])) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  const settings = await prisma.tenantSetting.findUnique({
    where: { tenantId: session.tenantId }
  });

  return NextResponse.json({
    settings,
    customFields: parseCustomFieldsSchema(settings?.customFieldsSchema)
  });
}

export async function PATCH(request) {
  const { error, session } = await requireAuthApi();
  if (error) return error;

  const allowBranding = hasPermission(session, "settings:branding");
  const allowCustomFields = hasPermission(session, "settings:custom_fields");

  if (!allowBranding && !allowCustomFields) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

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
      allowBranding,
      allowCustomFields
    });
    if (valError) {
      return NextResponse.json({ error: valError }, { status: 400 });
    }

    const updated = await prisma.tenantSetting.update({
      where: { tenantId: session.tenantId },
      data
    });

    const customFields = parseCustomFieldsSchema(updated.customFieldsSchema);

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "CLIENT_CUSTOMIZATION_UPDATED",
      entityType: "TenantSetting",
      entityId: updated.id,
      metadata: {
        updatedKeys: Object.keys(data),
        customFieldsCount: customFields.length
      }
    });

    return NextResponse.json({ settings: updated, customFields });
  } catch (err) {
    console.error("Update customization error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan customisasi klien." },
      { status: 500 }
    );
  }
}

