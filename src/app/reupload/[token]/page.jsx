import CrewReuploadForm from "@/components/portal/CrewReuploadForm";
import { prisma } from "@/lib/db";

export default async function CrewReuploadPage({ params }) {
  const { token } = await params;
  const cleanToken = String(token || "").trim();

  const submission = cleanToken
    ? await prisma.documentSubmission.findUnique({
        where: { reuploadToken: cleanToken },
        include: {
          tenant: { include: { settings: true } },
          rank: { select: { id: true, name: true, code: true } },
          items: {
            include: {
              documentType: { select: { id: true, code: true, name: true } }
            },
            orderBy: { createdAt: "asc" }
          }
        }
      })
    : null;

  const isExpired =
    submission?.reuploadTokenExpiresAt &&
    new Date(submission.reuploadTokenExpiresAt) < new Date();

  if (!submission || isExpired) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm">
          <h1 className="text-lg font-bold text-slate-900">
            {isExpired ? "Link Upload Ulang Kedaluwarsa" : "Link Tidak Ditemukan"}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {isExpired
              ? "Masa berlaku tautan upload ulang sudah habis. Silakan hubungi staff crewing kami untuk mendapatkan tautan baru."
              : "Tautan ini tidak valid atau dokumen perbaikan sudah berhasil dikirim sebelumnya."}
          </p>
        </div>
      </main>
    );
  }

  const documentTypes = await prisma.documentType.findMany({
    where: { tenantId: submission.tenantId, isActive: true },
    orderBy: [{ category: "asc" }, { name: "asc" }],
    select: { id: true, code: true, name: true }
  });

  const itemsNeedingReupload = submission.items.filter(
    (it) => it.itemStatus === "NEEDS_REUPLOAD"
  );
  const alreadyApprovedItems = submission.items.filter(
    (it) => it.itemStatus === "APPROVED"
  );

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-6 sm:py-10">
      <CrewReuploadForm
        token={cleanToken}
        tenant={{
          code: submission.tenant.code,
          name: submission.tenant.name,
          appName: submission.tenant.settings?.appName || submission.tenant.name,
          logoUrl: submission.tenant.settings?.logoUrl || null,
          primaryColor: submission.tenant.settings?.primaryColor || "#0F4C81"
        }}
        submission={{
          submissionCode: submission.submissionCode,
          applicantName: submission.applicantName,
          rankName: submission.rank?.name || "-",
          staffRequestNote: submission.staffRequestNote
        }}
        itemsNeedingReupload={itemsNeedingReupload}
        alreadyApprovedItems={alreadyApprovedItems}
        documentTypes={documentTypes}
      />
    </main>
  );
}

