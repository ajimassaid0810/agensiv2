import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { buildOwnerCrewWhere } from "@/lib/crew-management";
import { parseFamilyInput, syncNextOfKin } from "@/lib/family-contacts";
import { logAudit, requirePermissionApi } from "@/lib/rbac";

async function findInScope(session, id) {
  return prisma.crewFamilyContact.findFirst({
    where: { id, tenantId: session.tenantId, crew: buildOwnerCrewWhere(session) },
    include: { crew: { select: { crewCode: true } } }
  });
}

export async function PATCH(request, context) {
  const { error, session } = await requirePermissionApi("crew:family_manage");
  if (error) return error;
  const { id } = await context.params;

  const existing = await findInScope(session, id);
  if (!existing) return NextResponse.json({ error: "Family record not found." }, { status: 404 });

  const body = await request.json().catch(() => ({}));
  const { data, error: inputError } = parseFamilyInput(body, { partial: true });
  if (inputError) return NextResponse.json({ error: inputError }, { status: 400 });

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.crewFamilyContact.update({ where: { id: existing.id }, data });
    await syncNextOfKin(tx, existing.crewId);
    return row;
  });

  await logAudit({
    tenantId: session.tenantId,
    actorUserId: session.user.id,
    action: "CREW_FAMILY_CONTACT_UPDATED",
    entityType: "CrewFamilyContact",
    entityId: existing.id,
    metadata: { crewCode: existing.crew.crewCode, fields: Object.keys(data) }
  });

  return NextResponse.json({ contact: updated });
}

export async function DELETE(_request, context) {
  const { error, session } = await requirePermissionApi("crew:family_manage");
  if (error) return error;
  const { id } = await context.params;

  const existing = await findInScope(session, id);
  if (!existing) return NextResponse.json({ error: "Family record not found." }, { status: 404 });

  await prisma.$transaction(async (tx) => {
    await tx.crewFamilyContact.delete({ where: { id: existing.id } });
    await syncNextOfKin(tx, existing.crewId);
  });

  await logAudit({
    tenantId: session.tenantId,
    actorUserId: session.user.id,
    action: "CREW_FAMILY_CONTACT_DELETED",
    entityType: "CrewFamilyContact",
    entityId: existing.id,
    metadata: { crewCode: existing.crew.crewCode, fullName: existing.fullName, relationship: existing.relationship }
  });

  return NextResponse.json({ ok: true });
}
