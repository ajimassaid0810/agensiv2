import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { DEFAULT_ROLE_PRESETS } from "@/lib/permissions";
import { seedDefaultMasterDataForTenant } from "@/lib/master-defaults";
import { logAudit, requireSuperadminApi } from "@/lib/rbac";
import { sanitizeHexColor } from "@/lib/tenant";

export async function GET() {
  const { error } = await requireSuperadminApi();
  if (error) return error;

  const tenants = await prisma.tenant.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      settings: true,
      _count: { select: { users: true, roles: true } }
    }
  });

  return NextResponse.json({ tenants });
}

export async function POST(request) {
  const { error, session } = await requireSuperadminApi();
  if (error) return error;

  try {
    const body = await request.json();
    const name = String(body?.name || "").trim();
    const code = String(body?.code || name)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const appName = String(body?.appName || name).trim();
    const logoUrl = body?.logoUrl ? String(body.logoUrl).trim() : null;
    const primaryColor = sanitizeHexColor(body?.primaryColor, "#0F4C81");
    const secondaryColor = sanitizeHexColor(body?.secondaryColor, "#0EA5E9");
    const adminName = String(body?.adminName || "").trim();
    const adminEmail = String(body?.adminEmail || "").trim().toLowerCase();
    const adminPassword = String(body?.adminPassword || "");
    const seedDemoSample = Boolean(body?.seedDemoSample);
    const seedMasterDefaults =
      seedDemoSample ||
      (body?.seedMasterDefaults !== undefined ? Boolean(body.seedMasterDefaults) : true);

    if (!name || !code || !adminName || !adminEmail || adminPassword.length < 6) {
      return NextResponse.json(
        {
          error:
            "Nama perusahaan, kode tenant, nama admin, email admin, dan password (min 6 karakter) wajib diisi."
        },
        { status: 400 }
      );
    }

    const [existingTenant, existingUser, allPermissions] = await Promise.all([
      prisma.tenant.findUnique({ where: { code } }),
      prisma.user.findUnique({ where: { email: adminEmail } }),
      prisma.permission.findMany()
    ]);

    if (existingTenant) {
      return NextResponse.json({ error: `Kode tenant '${code}' sudah dipakai.` }, { status: 409 });
    }
    if (existingUser) {
      return NextResponse.json({ error: `Email '${adminEmail}' sudah terdaftar.` }, { status: 409 });
    }

    const permByKey = new Map(allPermissions.map((p) => [p.key, p]));
    const passwordHash = await hashPassword(adminPassword);

    const created = await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          code,
          name,
          isActive: true,
          settings: {
            create: {
              appName,
              logoUrl,
              primaryColor,
              secondaryColor
            }
          }
        },
        include: { settings: true }
      });

      let clientAdminRoleId = null;
      for (const preset of DEFAULT_ROLE_PRESETS) {
        const targetKeys = preset.permissionKeys.includes("*")
          ? allPermissions.map((p) => p.key)
          : preset.permissionKeys;

        const permData = targetKeys
          .map((k) => permByKey.get(k))
          .filter(Boolean)
          .map((p) => ({ permissionId: p.id }));

        const role = await tx.role.create({
          data: {
            tenantId: tenant.id,
            code: preset.code,
            name: preset.name,
            description: preset.description,
            isSystem: preset.isSystem,
            isActive: true,
            permissions: { create: permData }
          }
        });

        if (preset.code === "CLIENT_ADMIN") {
          clientAdminRoleId = role.id;
        }
      }

      const adminUser = await tx.user.create({
        data: {
          tenantId: tenant.id,
          roleId: clientAdminRoleId,
          fullName: adminName,
          email: adminEmail,
          passwordHash,
          isPlatformSuperadmin: false,
          isActive: true
        }
      });

      if (seedMasterDefaults) {
        await seedDefaultMasterDataForTenant(tx, tenant.id);
      }

      if (seedDemoSample) {
        const partner1 = await tx.principal.create({
          data: {
            tenantId: tenant.id,
            code: "demo-nusantara",
            name: "PT Nusantara Demo Lines",
            country: "Indonesia",
            picName: "Capt. Hadi Demo",
            vessels: {
              create: [
                {
                  tenantId: tenant.id,
                  name: "MV. Demo Nusantara",
                  imoNumber: "9901001",
                  vesselType: "BULK_CARRIER",
                  flag: "Indonesia"
                }
              ]
            }
          }
        });

        await tx.principal.create({
          data: {
            tenantId: tenant.id,
            code: "demo-pacific",
            name: "Pacific Fleet Demo Ltd",
            country: "Singapore",
            picName: "Alex Tan",
            vessels: {
              create: [
                {
                  tenantId: tenant.id,
                  name: "MT. Pacific Demo",
                  imoNumber: "9902002",
                  vesselType: "OIL_TANKER",
                  flag: "Singapore"
                }
              ]
            }
          }
        });

        const demoRank = await tx.rank.findFirst({
          where: { tenantId: tenant.id, isActive: true },
          orderBy: { sortOrder: "asc" }
        });

        await tx.crewProfile.create({
          data: {
            tenantId: tenant.id,
            crewCode: "CRW-0001",
            fullName: "Ahmad Contoh Pelaut",
            phone: "6281200001111",
            currentRankId: demoRank?.id || null,
            operationalStatus: "STANDBY",
            poolVisibility: "AGENCY_POOL",
            partnerLinks: {
              create: {
                tenantId: tenant.id,
                principalId: partner1.id,
                relationshipType: "PRIMARY"
              }
            }
          }
        });
      }

      return { tenant, adminUser };
    });

    await logAudit({
      tenantId: created.tenant.id,
      actorUserId: session.user.id,
      action: "TENANT_CREATED",
      entityType: "Tenant",
      entityId: created.tenant.id,
      metadata: {
        code: created.tenant.code,
        adminEmail,
        seedMasterDefaults,
        seedDemoSample
      }
    });

    return NextResponse.json(
      {
        tenant: created.tenant,
        onboardingSummary: {
          code: created.tenant.code,
          adminEmail,
          portalUploadPath: `/apply/${created.tenant.code}/upload`,
          seedMasterDefaults,
          seedDemoSample
        }
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create tenant error:", err);
    return NextResponse.json({ error: "Gagal membuat tenant baru." }, { status: 500 });
  }
}

