import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { buildCrewWhere, canAccessPrincipal } from "@/lib/partner-scope";
import { logAudit, requirePermissionApi } from "@/lib/rbac";
import { normalizeIndonesianPhone } from "@/lib/submission-helpers";
import { generateNextCrewCode } from "@/lib/verifications";
import { duplicateMessage, findDuplicateCrew, parseExtendedCrewFields, resolveFullName } from "@/lib/crew-fields";

export async function GET(request) {
  const { error, session } = await requirePermissionApi("crew:view");
  if (error) return error;

  if (!session.tenantId) return NextResponse.json({ crews: [] });

  const { searchParams } = new URL(request.url);
  const search = String(searchParams.get("search") || "").trim();
  const rankId = searchParams.get("rankId") || "";
  const status = searchParams.get("status") || "";
  const docHealth = searchParams.get("docHealth") || "";

  const crews = await prisma.crewProfile.findMany({
    where: {
      AND: [
        { tenantId: session.tenantId },
        buildCrewWhere(session),
        ...(rankId ? [{ currentRankId: rankId }] : []),
        ...(status ? [{ operationalStatus: status }] : []),
        ...(search
          ? [
              {
                OR: [
                  { fullName: { contains: search } },
                  { crewCode: { contains: search } },
                  { phone: { contains: search } },
                  { passportNo: { contains: search } },
                  { seamanBookNo: { contains: search } }
                ]
              }
            ]
          : [])
      ]
    },
    orderBy: { updatedAt: "desc" },
    include: {
      currentRank: { select: { id: true, code: true, name: true } },
      partnerLinks: {
        select: {
          principalId: true,
          relationshipType: true,
          principal: { select: { id: true, name: true, code: true } }
        }
      },
      documents: {
        where: { isCurrent: true },
        select: { id: true, expiryStatus: true, authenticityStatus: true }
      }
    }
  });

  const enriched = crews
    .map((c) => {
      const expiredCount = c.documents.filter((d) => d.expiryStatus === "EXPIRED").length;
      const warningCount = c.documents.filter((d) =>
        ["WARNING", "CRITICAL"].includes(d.expiryStatus)
      ).length;
      return {
        ...c,
        docStats: {
          totalActive: c.documents.length,
          expiredCount,
          warningCount
        }
      };
    })
    .filter((c) => {
      if (docHealth === "EXPIRED") return c.docStats.expiredCount > 0;
      if (docHealth === "WARNING")
        return c.docStats.expiredCount === 0 && c.docStats.warningCount > 0;
      if (docHealth === "SAFE")
        return c.docStats.expiredCount === 0 && c.docStats.warningCount === 0;
      return true;
    });

  return NextResponse.json({ crews: enriched });
}

export async function POST(request) {
  const { error, session } = await requirePermissionApi("crew:create");
  if (error) return error;

  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const fullName = resolveFullName(body || {});
    const extended = parseExtendedCrewFields(body || {});
    const phone = normalizeIndonesianPhone(body?.phone);
    const email = body?.email ? String(body.email).trim().toLowerCase() : null;
    const currentRankId = body?.currentRankId ? String(body.currentRankId) : null;
    const passportNo = body?.passportNo
      ? String(body.passportNo).trim().toUpperCase()
      : null;
    const seamanBookNo = body?.seamanBookNo
      ? String(body.seamanBookNo).trim().toUpperCase()
      : null;
    const poolVisibility =
      body?.poolVisibility === "PARTNER_DEDICATED" ? "PARTNER_DEDICATED" : "AGENCY_POOL";
    const explicitPrincipalId =
      body?.primaryPrincipalId !== undefined
        ? body.primaryPrincipalId
          ? String(body.primaryPrincipalId)
          : null
        : session.activePartnerId && session.activePartnerId !== "ALL"
          ? session.activePartnerId
          : null;

    if (!fullName || !phone) {
      return NextResponse.json(
        { error: "Nama lengkap dan nomor WhatsApp wajib diisi." },
        { status: 400 }
      );
    }

    if (explicitPrincipalId) {
      if (!canAccessPrincipal(session, explicitPrincipalId)) {
        return NextResponse.json(
          { error: "Anda tidak memiliki akses ke Business Partner yang dipilih." },
          { status: 403 }
        );
      }
      const validPrincipal = await prisma.principal.findFirst({
        where: { id: explicitPrincipalId, tenantId: session.tenantId, isActive: true },
        select: { id: true }
      });
      if (!validPrincipal) {
        return NextResponse.json({ error: "Business Partner tidak valid." }, { status: 400 });
      }
    }

    const duplicate = await findDuplicateCrew(prisma, session.tenantId, {
      passportNo,
      seamanBookNo,
      nationalIdNo: extended.nationalIdNo
    });
    if (duplicate) {
      return NextResponse.json(
        { error: duplicateMessage(duplicate, { passportNo, seamanBookNo, nationalIdNo: extended.nationalIdNo }), duplicateCrewId: duplicate.id },
        { status: 409 }
      );
    }

    const created = await prisma.$transaction(async (tx) => {
      const crewCode = await generateNextCrewCode(tx, session.tenantId);
      const crew = await tx.crewProfile.create({
        data: {
          tenantId: session.tenantId,
          crewCode,
          fullName,
          phone,
          email,
          currentRankId,
          passportNo,
          seamanBookNo,
          ...extended,
          birthPlace: body?.birthPlace ? String(body.birthPlace).trim() : null,
          birthDate: body?.birthDate && !Number.isNaN(new Date(body.birthDate).getTime()) ? new Date(body.birthDate) : null,
          address: body?.address ? String(body.address).trim() : null,
          operationalStatus: "STANDBY",
          poolVisibility
        }
      });

      if (explicitPrincipalId) {
        await tx.crewPartnerLink.create({
          data: {
            tenantId: session.tenantId,
            crewId: crew.id,
            principalId: explicitPrincipalId,
            relationshipType: "PRIMARY"
          }
        });
      }

      return tx.crewProfile.findUnique({
        where: { id: crew.id },
        include: {
          currentRank: { select: { id: true, code: true, name: true } },
          partnerLinks: {
            select: {
              principalId: true,
              relationshipType: true,
              principal: { select: { id: true, name: true, code: true } }
            }
          }
        }
      });
    });

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "CREW_CREATED_MANUAL",
      entityType: "CrewProfile",
      entityId: created.id,
      metadata: { crewCode: created.crewCode, fullName: created.fullName }
    });

    return NextResponse.json({ crew: created }, { status: 201 });
  } catch (err) {
    console.error("Create crew error:", err);
    return NextResponse.json({ error: "Gagal menambah profil Crew." }, { status: 500 });
  }
}

