import { NextResponse } from "next/server";
import { recruitmentOverview } from "@/lib/recruitment-queries";
import { requireRecruitment } from "../_shared";

export async function GET(request) {
  const { error, session } = await requireRecruitment("recruitment:view");
  if (error) return error;
  const sp = new URL(request.url).searchParams;
  const f = Object.fromEntries(["from", "to", "rankId", "nationality", "principalId", "stage"].map((k) => [k, sp.get(k) || ""]));
  return NextResponse.json(await recruitmentOverview(session, f));
}
