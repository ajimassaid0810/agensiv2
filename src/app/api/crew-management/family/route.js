import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { crewInScope } from "@/lib/crew-management";
import { parseFamilyInput, syncNextOfKin } from "@/lib/family-contacts";
import { logAudit, requirePermissionApi } from "@/lib/rbac";

export async function POST(request) {
  const { error, session } = await requirePermissionApi("crew:family_manage");
  if (error) return error;

  const body = await request.json().catch(() => ({}));
  const crew = await crewInScope(session, String(body?.crewId || ""));
  if (!crew) {
    return NextResponse.json({ error: "Crew not found in this Ship Owner workspace." }, { status: 404 });
  }

  const { data, error: inputError } = parseFamilyInput(body);
  if (inputError) return NextResponse.json({ error: inputError }, { status: 400 });

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.crewFamilyContact.create({
      data: { ...data, tenantId: session.tenantId, crewId: crew.id }
    });
    await syncNextOfKin(tx, crew.id);
    return row;
  });

  await logAudit({
    tenantId: session.tenantId,
    actorUserId: session.user.id,
    action: "CREW_FAMILY_CONTACT_CREATED",
    entityType: "CrewFamilyContact",
    entityId: created.id,
    metadata: { crewCode: crew.crewCode, relationship: created.relationship }
  });

  return NextResponse.json({ contact: created }, { status: 201 });
}
