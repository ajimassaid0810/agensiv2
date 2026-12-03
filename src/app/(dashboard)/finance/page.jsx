import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { buildAssignmentWhere } from "@/lib/partner-scope";
import { hasPermission } from "@/lib/rbac";

export const dynamic = "force-dynamic";
export const metadata = { title: "Financial Management | Crewing Management System" };

const ACTIVE_STATUSES = ["PLANNED", "READY_TO_SIGN_ON", "ONBOARD"];
const STATUS_LABEL = { PLANNED: "Planned", READY_TO_SIGN_ON: "Ready to Sign-On", ONBOARD: "Onboard" };

function parseWage(json) {
  try {
    const w = JSON.parse(json || "{}");
    const basic = Number(w.basic || 0);
    const overtime = Number(w.overtime || 0);
    const leavePay = Number(w.leavePay || 0);
    return {
      currency: String(w.currency || "USD").toUpperCase(),
      basic,
      overtime,
      leavePay,
      total: Number(w.totalMonthly ?? basic + overtime + leavePay)
    };
  } catch {
    return null;
  }
}

function money(n, currency) {
  const digits = currency === "IDR" ? 0 : 2;
  return `${currency} ${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

/**
 * Crew wage commitments for the active Ship Owner, taken from the latest issued
 * contract of each active assignment (existing GeneratedContract.wagePayloadJson).
 */
export default async function FinancialManagementPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!session.activePartnerId) redirect("/partners");
  if (!hasPermission(session, "assignment:view")) redirect("/");

  const assignments = session.tenantId
    ? await prisma.assignment.findMany({
        where: {
          AND: [{ tenantId: session.tenantId }, buildAssignmentWhere(session), { status: { in: ACTIVE_STATUSES } }]
        },
        orderBy: { plannedSignOnDate: "asc" },
        select: {
          id: true,
          assignmentCode: true,
          status: true,
          crew: { select: { id: true, fullName: true, crewCode: true } },
          rank: { select: { code: true } },
          vessel: { select: { name: true } },
          contracts: {
            where: { status: { not: "SUPERSEDED" } },
            orderBy: { version: "desc" },
            take: 1,
            select: { contractNumber: true, status: true, wagePayloadJson: true }
          }
        }
      })
    : [];

  const rows = assignments.map((a) => {
    const contract = a.contracts[0] || null;
    return { ...a, contract, wage: contract ? parseWage(contract.wagePayloadJson) : null };
  });

  // Monthly totals per currency, split by assignment status
  const totals = {};
  for (const r of rows) {
    if (!r.wage) continue;
    const t = (totals[r.wage.currency] ||= { onboard: 0, upcoming: 0 });
    if (r.status === "ONBOARD") t.onboard += r.wage.total;
    else t.upcoming += r.wage.total;
  }
  const withoutContract = rows.filter((r) => !r.contract).length;
  const currencies = Object.keys(totals);
  const canOpenAssignment = hasPermission(session, "assignment:view");

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-[#17243A]">Financial Management</h1>
        <p className="text-xs text-slate-500">
          Monthly crew wage commitments for {session.activePartner?.name || "this workspace"}, based on issued
          contracts.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Active Assignments" value={rows.length} />
        <Tile label="Without Contract" value={withoutContract} tone={withoutContract > 0 ? "text-amber-700" : undefined} />
        <Tile
          label="Monthly Payroll – Onboard"
          value={currencies.length ? currencies.map((c) => money(totals[c].onboard, c)).join(" · ") : "-"}
          small
        />
        <Tile
          label="Monthly Payroll – Upcoming"
          value={currencies.length ? currencies.map((c) => money(totals[c].upcoming, c)).join(" · ") : "-"}
          small
        />
      </div>

      <div className="overflow-hidden rounded-[10px] border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2 font-medium">Crew</th>
                <th className="px-3 py-2 font-medium">Rank</th>
                <th className="px-3 py-2 font-medium">Vessel</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Contract</th>
                <th className="px-3 py-2 text-right font-medium">Basic</th>
                <th className="px-3 py-2 text-right font-medium">Overtime</th>
                <th className="px-3 py-2 text-right font-medium">Leave Pay</th>
                <th className="px-3 py-2 text-right font-medium">Total / Month</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[#17243A]">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-3 py-10 text-center text-slate-400">
                    No active assignments for this Ship Owner.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/60">
                    <td className="px-3 py-2">
                      <div className="font-medium">{r.crew.fullName}</div>
                      <div className="text-[10px] text-slate-400">{r.crew.crewCode}</div>
                    </td>
                    <td className="px-3 py-2">{r.rank.code}</td>
                    <td className="px-3 py-2">{r.vessel.name}</td>
                    <td className="px-3 py-2">{STATUS_LABEL[r.status] || r.status}</td>
                    <td className="px-3 py-2">
                      {r.contract ? (
                        canOpenAssignment ? (
                          <Link href={`/assignments/${r.id}`} className="text-[#17803A] hover:underline">
                            {r.contract.contractNumber}
                          </Link>
                        ) : (
                          r.contract.contractNumber
                        )
                      ) : (
                        <span className="text-amber-700">Not issued</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right">{r.wage ? money(r.wage.basic, r.wage.currency) : "-"}</td>
                    <td className="px-3 py-2 text-right">{r.wage ? money(r.wage.overtime, r.wage.currency) : "-"}</td>
                    <td className="px-3 py-2 text-right">{r.wage ? money(r.wage.leavePay, r.wage.currency) : "-"}</td>
                    <td className="px-3 py-2 text-right font-semibold">
                      {r.wage ? money(r.wage.total, r.wage.currency) : "-"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-[11px] text-slate-400">
        Wages come from the latest issued contract of each assignment. Expense and invoice records are not yet stored in
        the system.
      </p>
    </div>
  );
}

function Tile({ label, value, tone = "text-[#17243A]", small = false }) {
  return (
    <div className="rounded-[10px] border border-slate-200 bg-white px-4 py-3">
      <div className="text-[11px] font-medium text-slate-500">{label}</div>
      <div className={`mt-1 font-semibold ${small ? "text-sm" : "text-xl"} ${tone}`}>{value}</div>
    </div>
  );
}
