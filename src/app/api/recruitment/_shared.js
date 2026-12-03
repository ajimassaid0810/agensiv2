import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasPermission } from "@/lib/rbac";
import { StageError, buildCandidateWhere } from "@/lib/recruitment";

/** Session + any-of permission check for recruitment routes. */
export async function requireRecruitment(perms) {
  const session = await getSession();
  if (!session) return { error: NextResponse.json({ error: "Session expired. Please sign in again." }, { status: 401 }) };
  if (!session.tenantId) return { error: NextResponse.json({ error: "No active tenant." }, { status: 400 }) };
  const list = Array.isArray(perms) ? perms : [perms];
  if (!list.some((p) => hasPermission(session, p))) {
    return { error: NextResponse.json({ error: `Access denied. Required permission: ${list.join(" or ")}` }, { status: 403 }) };
  }
  return { session };
}

export function findScopedCandidate(db, session, id) {
  return db.candidate.findFirst({ where: { AND: [{ id }, { tenantId: session.tenantId }, buildCandidateWhere(session)] } });
}

export function errorResponse(err, fallback) {
  if (err instanceof StageError) return NextResponse.json({ error: err.message }, { status: err.status });
  if (err?.code === "P2002") return NextResponse.json({ error: "Duplicate identifier detected. Please retry." }, { status: 409 });
  console.error(fallback, err);
  return NextResponse.json({ error: fallback }, { status: 500 });
}

export { prisma };
