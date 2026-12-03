import { RELATIONSHIPS } from "@/lib/crew-management-filters";

/** Validate family contact input. Returns { data } or { error }. */
export function parseFamilyInput(body = {}, { partial = false } = {}) {
  const data = {};
  const text = (v, max = 200) => (v === undefined ? undefined : String(v ?? "").trim().slice(0, max) || null);

  if (!partial || body.fullName !== undefined) {
    const name = text(body.fullName, 150);
    if (!name) return { error: "Family member name is required." };
    data.fullName = name;
  }
  if (!partial || body.relationship !== undefined) {
    const rel = text(body.relationship, 40);
    if (!rel) return { error: "Relationship is required." };
    data.relationship = RELATIONSHIPS.find((r) => r.toLowerCase() === rel.toLowerCase()) || rel;
  }
  for (const [key, max] of [["phone", 40], ["email", 150], ["address", 400]]) {
    if (!partial || body[key] !== undefined) data[key] = text(body[key], max);
  }
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    return { error: "Email address is not valid." };
  }
  if (data.email) data.email = data.email.toLowerCase();
  for (const key of ["isEmergencyContact", "isNextOfKin"]) {
    if (!partial || body[key] !== undefined) data[key] = Boolean(body[key]);
  }
  return { data };
}

/**
 * Only one next of kin per crew. Marking a contact as next of kin clears the flag on the
 * crew's other contacts and mirrors the name/phone into CrewProfile.nextOfKinName/Phone,
 * which existing modules (e.g. contract templates) already read. Clearing it empties them.
 */
export async function syncNextOfKin(tx, crewId) {
  const nok = await tx.crewFamilyContact.findFirst({
    where: { crewId, isNextOfKin: true },
    orderBy: { updatedAt: "desc" }
  });
  if (nok) {
    await tx.crewFamilyContact.updateMany({
      where: { crewId, isNextOfKin: true, id: { not: nok.id } },
      data: { isNextOfKin: false }
    });
  }
  await tx.crewProfile.update({
    where: { id: crewId },
    data: { nextOfKinName: nok?.fullName || null, nextOfKinPhone: nok?.phone || null }
  });
}
