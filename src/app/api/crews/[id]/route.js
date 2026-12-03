import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { buildCrewWhere, canAccessPrincipal } from "@/lib/partner-scope";
import { logAudit, requirePermissionApi } from "@/lib/rbac";
import { createSignedPreviewToken } from "@/lib/storage";
import { normalizeIndonesianPhone } from "@/lib/submission-helpers";
import { duplicateMessage, findDuplicateCrew, parseExtendedCrewFields, resolveFullName } from "@/lib/crew-fields";

const VALID_STATUSES = new Set(["STANDBY", "ASSIGNED", "ONBOARD", "INACTIVE"]);

function parseOptionalDate(val) {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function GET(_request, context) {
  const { error, session } = await requirePermissionApi("crew:view");
  if (error) return error;

  const { id } = await context.params;
  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  const crew = await prisma.crewProfile.findFirst({
    where: {
      AND: [{ id }, { tenantId: session.tenantId }, buildCrewWhere(session)]
    },
    include: {
      currentRank: true,
      partnerLinks: {
        include: {
          principal: { select: { id: true, name: true, code: true } }
        }
      },
      documents: {
        orderBy: [{ isCurrent: "desc" }, { verifiedAt: "desc" }],
        include: {
          documentType: true,
          verifiedBy: { select: { id: true, fullName: true } },
          verifications: { orderBy: { checkedAt: "desc" }, take: 5 }
        }
      },
      seaServices: { orderBy: { signOnDate: "desc" } }
    }
  });

  if (!crew) {
    return NextResponse.json({ error: "Profil Crew tidak ditemukan." }, { status: 404 });
  }

  const submissions = await prisma.documentSubmission.findMany({
    where: {
      tenantId: session.tenantId,
      OR: [{ resolvedCrewId: crew.id }, { matchedCrewId: crew.id }]
    },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      submissionCode: true,
      status: true,
      currentRevisionRound: true,
      staffRequestNote: true,
      createdAt: true,
      updatedAt: true
    }
  });

  const documentsWithPreview = crew.documents.map((doc) => ({
    ...doc,
    previewUrl: doc.storageKey
      ? `/api/files/preview?token=${encodeURIComponent(createSignedPreviewToken(doc.storageKey))}`
      : null
  }));

  return NextResponse.json({
    crew: { ...crew, documents: documentsWithPreview },
    submissions
  });
}

export async function PATCH(request, context) {
  const { error, session } = await requirePermissionApi("crew:edit");
  if (error) return error;

  const { id } = await context.params;
  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  const existing = await prisma.crewProfile.findFirst({
    where: {
      AND: [{ id }, { tenantId: session.tenantId }, buildCrewWhere(session)]
    }
  });
  if (!existing) {
    return NextResponse.json({ error: "Profil Crew tidak ditemukan atau di luar cakupan partner Anda." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const fullName =
      body?.fullName !== undefined || body?.firstName !== undefined || body?.lastName !== undefined
        ? resolveFullName(body, existing.fullName)
        : existing.fullName;
    const extended = parseExtendedCrewFields(body || {});
    const nextIds = {
      passportNo: body?.passportNo !== undefined ? (body.passportNo ? String(body.passportNo).trim().toUpperCase() : null) : existing.passportNo,
      seamanBookNo: body?.seamanBookNo !== undefined ? (body.seamanBookNo ? String(body.seamanBookNo).trim().toUpperCase() : null) : existing.seamanBookNo,
      nationalIdNo: extended.nationalIdNo !== undefined ? extended.nationalIdNo : existing.nationalIdNo
    };
    const duplicate = await findDuplicateCrew(prisma, session.tenantId, nextIds, existing.id);
    if (duplicate) {
      return NextResponse.json(
        { error: duplicateMessage(duplicate, nextIds), duplicateCrewId: duplicate.id },
        { status: 409 }
      );
    }
    const phone =
      body?.phone !== undefined ? normalizeIndonesianPhone(body.phone) : existing.phone;

    if (!fullName || !phone) {
      return NextResponse.json(
        { error: "Nama lengkap dan nomor HP wajib diisi." },
        { status: 400 }
      );
    }

    const customDataStr =
      body?.customData !== undefined
        ? JSON.stringify(typeof body.customData === "object" && body.customData ? body.customData : {})
        : existing.customData;

    const nextPoolVisibility =
      body?.poolVisibility !== undefined
        ? body.poolVisibility === "PARTNER_DEDICATED"
          ? "PARTNER_DEDICATED"
          : "AGENCY_POOL"
        : existing.poolVisibility;

    const primaryPrincipalIdProvided = body?.primaryPrincipalId !== undefined;
    const nextPrimaryPrincipalId = primaryPrincipalIdProvided
      ? body.primaryPrincipalId
        ? String(body.primaryPrincipalId)
        : null
      : undefined;

    if (nextPrimaryPrincipalId) {
      if (!canAccessPrincipal(session, nextPrimaryPrincipalId)) {
        return NextResponse.json(
          { error: "Anda tidak memiliki akses ke Business Partner tersebut." },
          { status: 403 }
        );
      }
      const validPrincipal = await prisma.principal.findFirst({
        where: { id: nextPrimaryPrincipalId, tenantId: session.tenantId, isActive: true },
        select: { id: true }
      });
      if (!validPrincipal) {
        return NextResponse.json({ error: "Business Partner tidak valid." }, { status: 400 });
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.crewProfile.update({
        where: { id: existing.id },
        data: {
          fullName,
          phone,
          email:
            body?.email !== undefined
              ? body.email
                ? String(body.email).trim().toLowerCase()
                : null
              : existing.email,
          currentRankId:
            body?.currentRankId !== undefined
              ? body.currentRankId
                ? String(body.currentRankId)
                : null
              : existing.currentRankId,
          passportNo:
            body?.passportNo !== undefined
              ? body.passportNo
                ? String(body.passportNo).trim().toUpperCase()
                : null
              : existing.passportNo,
          seamanBookNo:
            body?.seamanBookNo !== undefined
              ? body.seamanBookNo
                ? String(body.seamanBookNo).trim().toUpperCase()
                : null
              : existing.seamanBookNo,
          birthPlace:
            body?.birthPlace !== undefined
              ? body.birthPlace
                ? String(body.birthPlace).trim()
                : null
              : existing.birthPlace,
          birthDate:
            body?.birthDate !== undefined ? parseOptionalDate(body.birthDate) : existing.birthDate,
          address:
            body?.address !== undefined
              ? body.address
                ? String(body.address).trim()
                : null
              : existing.address,
          nextOfKinName:
            body?.nextOfKinName !== undefined
              ? body.nextOfKinName
                ? String(body.nextOfKinName).trim()
                : null
              : existing.nextOfKinName,
          nextOfKinPhone:
            body?.nextOfKinPhone !== undefined
              ? body.nextOfKinPhone
                ? normalizeIndonesianPhone(body.nextOfKinPhone)
                : null
              : existing.nextOfKinPhone,
          operationalStatus: VALID_STATUSES.has(body?.operationalStatus)
            ? body.operationalStatus
            : existing.operationalStatus,
          poolVisibility: nextPoolVisibility,
          customData: customDataStr,
          ...extended
        }
      });

      if (primaryPrincipalIdProvided) {
        if (nextPrimaryPrincipalId) {
          await tx.crewPartnerLink.upsert({
            where: {
              crewId_principalId: {
                crewId: existing.id,
                principalId: nextPrimaryPrincipalId
              }
            },
            update: { relationshipType: "PRIMARY" },
            create: {
              tenantId: session.tenantId,
              crewId: existing.id,
              principalId: nextPrimaryPrincipalId,
              relationshipType: "PRIMARY"
            }
          });
        } else {
          await tx.crewPartnerLink.deleteMany({
            where: { crewId: existing.id, relationshipType: "PRIMARY" }
          });
        }
      }

      return tx.crewProfile.findUnique({
        where: { id: existing.id },
        include: {
          currentRank: true,
          partnerLinks: {
            include: {
              principal: { select: { id: true, name: true, code: true } }
            }
          }
        }
      });
    });

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "CREW_PROFILE_UPDATED",
      entityType: "CrewProfile",
      entityId: updated.id,
      metadata: { crewCode: updated.crewCode, operationalStatus: updated.operationalStatus }
    });

    return NextResponse.json({ crew: updated });
  } catch (err) {
    console.error("Update crew error:", err);
    return NextResponse.json({ error: "Gagal memperbarui profil Crew." }, { status: 500 });
  }
}

