import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { buildAssignmentWhere, buildCrewWhere, canAccessPrincipal } from "@/lib/partner-scope";
import { logAudit, requirePermissionApi } from "@/lib/rbac";
import { evaluateAssignmentReadiness, generateAssignmentCode } from "@/lib/readiness";

export async function GET(request) {
  const { error, session } = await requirePermissionApi("assignment:view");
  if (error) return error;

  if (!session.tenantId) return NextResponse.json({ assignments: [] });

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") || "";
  const readiness = searchParams.get("readiness") || "";
  const vesselId = searchParams.get("vesselId") || "";
  const search = String(searchParams.get("search") || "").trim();

  const assignments = await prisma.assignment.findMany({
    where: {
      AND: [
        { tenantId: session.tenantId },
        buildAssignmentWhere(session),
        ...(status ? [{ status }] : []),
        ...(readiness ? [{ readinessStatus: readiness }] : []),
        ...(vesselId ? [{ vesselId }] : []),
        ...(search
          ? [
              {
                OR: [
                  { assignmentCode: { contains: search } },
                  { crew: { fullName: { contains: search } } },
                  { vessel: { name: { contains: search } } }
                ]
              }
            ]
          : [])
      ]
    },
    orderBy: [{ plannedSignOnDate: "asc" }, { createdAt: "desc" }],
    include: {
      crew: {
        select: { id: true, crewCode: true, fullName: true, phone: true, operationalStatus: true }
      },
      vessel: {
        select: {
          id: true,
          name: true,
          vesselType: true,
          principal: { select: { id: true, name: true } }
        }
      },
      rank: { select: { id: true, code: true, name: true } }
    }
  });

  return NextResponse.json({ assignments });
}

export async function POST(request) {
  const { error, session } = await requirePermissionApi("assignment:manage");
  if (error) return error;

  if (!session.tenantId) {
    return NextResponse.json({ error: "Tenant tidak aktif." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const crewId = String(body?.crewId || "");
    const vesselId = String(body?.vesselId || "");
    const rankId = String(body?.rankId || "");
    const plannedSignOnDate = body?.plannedSignOnDate ? new Date(body.plannedSignOnDate) : null;
    const durationMonths = Math.max(1, Math.min(24, Number(body?.contractDurationMonths || 6)));
    const embarkationPort = body?.embarkationPort
      ? String(body.embarkationPort).trim()
      : null;

    if (!crewId || !vesselId || !rankId || !plannedSignOnDate || Number.isNaN(plannedSignOnDate.getTime())) {
      return NextResponse.json(
        { error: "Crew, kapal, rank, dan tanggal rencana sign-on wajib diisi." },
        { status: 400 }
      );
    }

    const [crew, vessel, rank] = await Promise.all([
      prisma.crewProfile.findFirst({
        where: {
          AND: [{ id: crewId }, { tenantId: session.tenantId }, buildCrewWhere(session)]
        }
      }),
      prisma.vessel.findFirst({ where: { id: vesselId, tenantId: session.tenantId } }),
      prisma.rank.findFirst({ where: { id: rankId, tenantId: session.tenantId } })
    ]);

    if (!crew || !vessel || !rank) {
      return NextResponse.json(
        { error: "Data Crew, Kapal, atau Rank tidak valid atau di luar cakupan partner Anda." },
        { status: 400 }
      );
    }

    if (!canAccessPrincipal(session, vessel.principalId)) {
      return NextResponse.json(
        { error: "Anda tidak memiliki akses ke Business Partner kapal tujuan ini." },
        { status: 403 }
      );
    }

    const plannedSignOffDate = new Date(plannedSignOnDate);
    plannedSignOffDate.setMonth(plannedSignOffDate.getMonth() + durationMonths);

    const created = await prisma.assignment.create({
      data: {
        tenantId: session.tenantId,
        assignmentCode: generateAssignmentCode(),
        crewId: crew.id,
        vesselId: vessel.id,
        rankId: rank.id,
        plannedSignOnDate,
        contractDurationMonths: durationMonths,
        plannedSignOffDate,
        embarkationPort,
        status: "PLANNED"
      }
    });

    await prisma.crewPartnerLink.upsert({
      where: {
        crewId_principalId: {
          crewId: crew.id,
          principalId: vessel.principalId
        }
      },
      update: {},
      create: {
        tenantId: session.tenantId,
        crewId: crew.id,
        principalId: vessel.principalId,
        relationshipType: "PRIMARY"
      }
    });

    const evaluated = await evaluateAssignmentReadiness(prisma, created.id);

    await logAudit({
      tenantId: session.tenantId,
      actorUserId: session.user.id,
      action: "ASSIGNMENT_CREATED",
      entityType: "Assignment",
      entityId: created.id,
      metadata: {
        assignmentCode: created.assignmentCode,
        crewCode: crew.crewCode,
        vesselName: vessel.name,
        readinessScorePct: evaluated?.readinessScorePct
      }
    });

    const full = await prisma.assignment.findUnique({
      where: { id: created.id },
      include: {
        crew: {
          select: { id: true, crewCode: true, fullName: true, phone: true, operationalStatus: true }
        },
        vessel: {
          select: {
            id: true,
            name: true,
            vesselType: true,
            principal: { select: { id: true, name: true } }
          }
        },
        rank: { select: { id: true, code: true, name: true } }
      }
    });

    return NextResponse.json({ assignment: full }, { status: 201 });
  } catch (err) {
    console.error("Create assignment error:", err);
    return NextResponse.json({ error: "Gagal membuat rencana sign-on." }, { status: 500 });
  }
}

