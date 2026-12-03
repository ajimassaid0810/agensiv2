"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileWarning,
  MessageCircle,
  RefreshCw,
  RotateCw,
  Save,
  UserCheck,
  UserPlus,
  ZoomIn,
  ZoomOut
} from "lucide-react";

function toDateInput(d) {
  if (!d) return "";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toISOString().slice(0, 10);
}

const EXPIRY_BADGE = {
  SAFE: "bg-emerald-100 text-emerald-800",
  WARNING: "bg-amber-100 text-amber-800",
  CRITICAL: "bg-orange-100 text-orange-800",
  EXPIRED: "bg-red-100 text-red-700",
  NO_EXPIRY: "bg-slate-100 text-slate-600"
};

const AUTH_BADGE = {
  VALID: "bg-emerald-100 text-emerald-800",
  NEEDS_MANUAL_CHECK: "bg-sky-100 text-sky-800",
  SUSPECT_MISMATCH: "bg-amber-100 text-amber-800",
  EXPIRED_DOC: "bg-red-100 text-red-700",
  REJECTED: "bg-red-100 text-red-700"
};

export default function VerificationDetailClient({
  initialSubmission,
  documentTypes,
  ranks,
  crewCandidates,
  matrixRequirements,
  permissions,
  accessiblePartners = [],
  activePartnerId = null,
  canCreateAssignment = false
}) {
  const router = useRouter();
  const [submission, setSubmission] = useState(initialSubmission);
  const activeItems = useMemo(
    () => submission.items.filter((it) => it.itemStatus !== "REPLACED"),
    [submission.items]
  );
  const uploadedItems = useMemo(
    () => activeItems.filter((it) => Boolean(it.storageKey)),
    [activeItems]
  );

  const [selectedItemId, setSelectedItemId] = useState(
    uploadedItems[0]?.id || activeItems[0]?.id || null
  );
  const selectedItem = useMemo(
    () => activeItems.find((it) => it.id === selectedItemId) || activeItems[0] || null,
    [activeItems, selectedItemId]
  );

  const [approvedIds, setApprovedIds] = useState(() =>
    uploadedItems.map((it) => it.id)
  );

  // Viewer controls
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  // OCR Form Draft for selected item
  const [ocrDraft, setOcrDraft] = useState(() =>
    selectedItem
      ? {
          documentTypeId: selectedItem.documentTypeId,
          detectedDocNumber: selectedItem.detectedDocNumber || "",
          detectedIssueDate: toDateInput(selectedItem.detectedIssueDate),
          detectedExpiryDate: toDateInput(selectedItem.detectedExpiryDate),
          detectedHolderName: selectedItem.detectedHolderName || "",
          authenticityStatus: selectedItem.authenticityStatus || "NEEDS_MANUAL_CHECK"
        }
      : {}
  );

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const defaultPrincipalId =
    initialSubmission.targetPrincipalId ||
    (activePartnerId && activePartnerId !== "ALL" ? activePartnerId : "");

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState(() => {
    const passportItem = uploadedItems.find((i) => i.documentType?.code === "PASSPORT");
    const sbItem = uploadedItems.find((i) => i.documentType?.code === "SEAMAN_BOOK");
    return {
      fullName: submission.applicantName,
      phone: submission.phone,
      email: submission.email || "",
      currentRankId: submission.rankId || "",
      passportNo: submission.passportNoHint || passportItem?.detectedDocNumber || "",
      seamanBookNo: submission.seamanBookNoHint || sbItem?.detectedDocNumber || "",
      principalId: defaultPrincipalId,
      poolVisibility: "AGENCY_POOL"
    };
  });

  const [showAssignModal, setShowAssignModal] = useState(false);
  const [crewSearch, setCrewSearch] = useState("");
  const [targetCrewId, setTargetCrewId] = useState(
    submission.matchedCrewId || crewCandidates[0]?.id || ""
  );
  const [assignPrincipalId, setAssignPrincipalId] = useState(defaultPrincipalId);
  const [replaceSameType, setReplaceSameType] = useState(true);

  const [showReuploadModal, setShowReuploadModal] = useState(false);
  const [reuploadRejectedMap, setReuploadRejectedMap] = useState({});
  const [missingDocIds, setMissingDocIds] = useState([]);
  const [staffRequestNote, setStaffRequestNote] = useState("");
  const [reuploadResult, setReuploadResult] = useState(null);

  const canEditOcr = permissions.includes("verification:edit_ocr");
  const canCreateCrew = permissions.includes("verification:create_crew");
  const canAssignCrew = permissions.includes("verification:assign_crew");
  const canRequestReupload = permissions.includes("verification:request_reupload");

  const isClosed = ["LINKED_TO_CANDIDATE", "CONVERTED_TO_NEW_CREW", "ASSIGNED_TO_EXISTING_CREW"].includes(
    submission.status
  );
  // A person still in recruitment has a Candidate ID only; their documents cannot be
  // attached to a crew record until Crew ID assignment after final approval.
  const inRecruitment = Boolean(submission.candidate && !submission.candidate.crewId);

  function selectItem(item) {
    setSelectedItemId(item.id);
    setZoom(1);
    setRotation(0);
    setOcrDraft({
      documentTypeId: item.documentTypeId,
      detectedDocNumber: item.detectedDocNumber || "",
      detectedIssueDate: toDateInput(item.detectedIssueDate),
      detectedExpiryDate: toDateInput(item.detectedExpiryDate),
      detectedHolderName: item.detectedHolderName || "",
      authenticityStatus: item.authenticityStatus || "NEEDS_MANUAL_CHECK"
    });
  }

  function toggleApprove(itemId) {
    setApprovedIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  }

  // Matrix readiness check against uploaded docs
  const uploadedDocTypeIds = useMemo(
    () => new Set(uploadedItems.map((i) => i.documentTypeId)),
    [uploadedItems]
  );
  const missingMatrixItems = useMemo(
    () =>
      matrixRequirements.filter(
        (m) => m.isMandatory && !uploadedDocTypeIds.has(m.documentTypeId)
      ),
    [matrixRequirements, uploadedDocTypeIds]
  );

  function openReuploadModalPrefilled() {
    setMissingDocIds(missingMatrixItems.map((m) => m.documentTypeId));
    setReuploadResult(null);
    setShowReuploadModal(true);
  }

  async function handleSaveOcr(e) {
    e.preventDefault();
    if (!selectedItem) return;
    setBusy(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch(`/api/verifications/items/${selectedItem.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(ocrDraft)
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal menyimpan koreksi OCR." });
        return;
      }
      setSubmission((prev) => ({
        ...prev,
        items: prev.items.map((it) =>
          it.id === data.item.id ? { ...it, ...data.item } : it
        )
      }));
      setFeedback({ type: "success", text: "Koreksi data OCR & keaslian disimpan." });
    } finally {
      setBusy(false);
    }
  }

  async function handleReprocessOcr() {
    setBusy(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch("/api/ocr/reprocess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ submissionId: submission.id })
      });
      if (res.ok) {
        setFeedback({ type: "success", text: "OCR berhasil dijalankan ulang." });
        router.refresh();
        window.location.reload();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateCrew(e) {
    e.preventDefault();
    setBusy(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch(
        `/api/verifications/submissions/${submission.id}/register-candidate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: createForm.fullName,
            phone: createForm.phone,
            email: createForm.email,
            rankId: createForm.currentRankId,
            passportNo: createForm.passportNo,
            seamanBookNo: createForm.seamanBookNo,
            proposedPrincipalId: createForm.principalId,
            approvedItemIds: approvedIds
          })
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal menyetujui dokumen kandidat." });
        return;
      }
      setShowCreateModal(false);
      setSubmission((prev) => ({
        ...prev,
        status: "LINKED_TO_CANDIDATE",
        candidate: { ...(prev.candidate || {}), id: data.candidate.id, candidateCode: data.candidate.candidateCode }
      }));
      setFeedback({
        type: "success",
        text: `${data.docsCount} dokumen disetujui untuk kandidat '${data.candidate.fullName}' (${data.candidate.candidateCode}). Crew ID baru diterbitkan setelah final approval rekrutmen.`
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleAssignCrew(e) {
    e.preventDefault();
    setBusy(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await fetch(
        `/api/verifications/submissions/${submission.id}/assign-to-crew`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            targetCrewId,
            principalId: assignPrincipalId,
            approvedItemIds: approvedIds,
            replaceExistingSameType: replaceSameType
          })
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Gagal meng-assign dokumen." });
        return;
      }
      setShowAssignModal(false);
      setSubmission((prev) => ({
        ...prev,
        status: "ASSIGNED_TO_EXISTING_CREW",
        resolvedCrewId: data.crew.id
      }));
      setFeedback({
        type: "success",
        text: `Berhasil! ${data.docsCount} dokumen di-assign ke '${data.crew.fullName}' (${data.crew.crewCode}).`
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestReupload(e) {
    e.preventDefault();
    setBusy(true);
    setFeedback({ type: "", text: "" });
    try {
      const rejectedItems = Object.entries(reuploadRejectedMap)
        .filter(([, val]) => val?.checked)
        .map(([itemId, val]) => ({ itemId, verifierNote: val.note || "" }));

      const res = await fetch(
        `/api/verifications/submissions/${submission.id}/request-reupload`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rejectedItems,
            missingDocumentTypeIds: missingDocIds,
            approvedItemIds: approvedIds,
            staffRequestNote
          })
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Gagal mengirim permintaan upload ulang."
        });
        return;
      }
      setReuploadResult(data);
      setSubmission((prev) => ({ ...prev, status: "NEED_REUPLOAD" }));
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const filteredCrews = crewCandidates.filter(
    (c) =>
      c.fullName.toLowerCase().includes(crewSearch.toLowerCase()) ||
      c.crewCode.toLowerCase().includes(crewSearch.toLowerCase()) ||
      c.phone.includes(crewSearch)
  );

  let ocrMeta = null;
  if (selectedItem?.ocrResultJson) {
    try {
      ocrMeta = JSON.parse(selectedItem.ocrResultJson);
    } catch {}
  }

  return (
    <div className="space-y-4 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/verifications"
            className="rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-slate-500">
                {submission.submissionCode}
              </span>
              <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                {submission.status}
              </span>
              {submission.targetPrincipal?.name && (
                <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800">
                  Partner: {submission.targetPrincipal.name}
                </span>
              )}
              {submission.currentRevisionRound > 1 && (
                <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[11px] font-semibold text-purple-800">
                  Revisi #{submission.currentRevisionRound}
                </span>
              )}
            </div>
            <h1 className="text-xl font-bold text-slate-900">
              {submission.applicantName}{" "}
              <span className="text-sm font-normal text-slate-500">
                • {submission.rank?.name || "Tanpa Rank"} • {submission.phone}
              </span>
            </h1>
            {submission.candidate && (
              <Link
                href={`/recruitment/candidates/${submission.candidate.id}`}
                className="mt-1 inline-flex items-center gap-1.5 rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
              >
                Candidate ID: <span className="font-mono">{submission.candidate.candidateCode}</span>
              </Link>
            )}
          </div>
        </div>

        {!isClosed && canEditOcr && (
          <button
            type="button"
            onClick={handleReprocessOcr}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Jalankan Ulang OCR</span>
          </button>
        )}
      </div>

      {submission.matchedCrew && !isClosed && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          <div className="flex items-center gap-2.5">
            <UserCheck className="h-5 w-5 text-blue-600 shrink-0" />
            <div>
              <div className="font-semibold">
                Deteksi Auto-Match: Kemungkinan sudah terdaftar di Master Crew
              </div>
              <div className="text-xs text-blue-700">
                {submission.matchReason ||
                  `${submission.matchedCrew.fullName} (${submission.matchedCrew.crewCode})`}
              </div>
              {inRecruitment && (
                <div className="mt-1 text-xs text-blue-700">
                  Kandidat ini sedang direkrut. Jika benar crew lama, aplikasinya akan ditautkan ke Crew ID
                  tersebut saat Crew ID assignment (tanpa Crew ID baru).
                </div>
              )}
            </div>
          </div>
          {canAssignCrew && !inRecruitment && (
            <button
              type="button"
              onClick={() => {
                setTargetCrewId(submission.matchedCrew.id);
                setShowAssignModal(true);
              }}
              className="rounded-lg bg-brand-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:brightness-90"
            >
              Assign ke Crew Ini
            </button>
          )}
        </div>
      )}

      {isClosed && submission.resolvedCrewId && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
            <div>
              <div className="font-semibold">Verifikasi Selesai &amp; Tersimpan ke Profil Crew</div>
              <div className="text-xs text-emerald-700">
                Lanjutkan langsung ke profil crew atau jadwalkan sign-on kapal.
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/crews/${submission.resolvedCrewId}`}
              className="rounded-lg border border-emerald-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition"
            >
              Buka Profil Crew →
            </Link>
            {canCreateAssignment && (
              <Link
                href={`/assignments?crewId=${submission.resolvedCrewId}`}
                className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 transition"
              >
                Jadwalkan Sign-On →
              </Link>
            )}
          </div>
        </div>
      )}

      {feedback.text && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* LEFT PANEL: Document selector + Split Preview */}
        <div className="space-y-3 lg:col-span-6">
          <div className="flex flex-wrap gap-2">
            {activeItems.map((it) => {
              const isSelected = selectedItem?.id === it.id;
              const isApproved = approvedIds.includes(it.id);
              return (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => selectItem(it)}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                    isSelected
                      ? "border-brand-primary bg-white ring-2 ring-brand-primary/20 text-slate-900"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                  }`}
                >
                  <span>{it.documentType?.name}</span>
                  {!it.storageKey ? (
                    <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[10px] text-orange-800">
                      Diminta
                    </span>
                  ) : isApproved ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div className="text-xs font-semibold text-slate-700">
                {selectedItem?.originalFilename || selectedItem?.documentType?.name || "Preview"}
              </div>
              {selectedItem?.previewUrl && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                    className="rounded border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                    title="Zoom Out"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(2.5, z + 0.25))}
                    className="rounded border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                    title="Zoom In"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRotation((r) => (r + 90) % 360)}
                    className="rounded border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                    title="Putar 90°"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                  </button>
                  <a
                    href={selectedItem.previewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Buka</span>
                  </a>
                </div>
              )}
            </div>

            {selectedItem?.previewUrl ? (
              selectedItem.mimeType === "application/pdf" ? (
                <iframe
                  src={selectedItem.previewUrl}
                  title="PDF Preview"
                  className="h-[460px] w-full rounded-lg border border-slate-200"
                />
              ) : (
                <div className="flex h-[460px] items-center justify-center overflow-auto rounded-lg bg-slate-900/5 p-3">
                  <img
                    src={selectedItem.previewUrl}
                    alt={selectedItem.originalFilename || "Dokumen"}
                    style={{
                      transform: `scale(${zoom}) rotate(${rotation}deg)`,
                      transition: "transform 0.15s ease"
                    }}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
              )
            ) : (
              <div className="flex h-64 flex-col items-center justify-center rounded-lg border border-dashed border-orange-200 bg-orange-50/40 p-6 text-center text-sm text-orange-800">
                <FileWarning className="mb-2 h-8 w-8 text-orange-500" />
                <div>Dokumen ini merupakan permintaan kekurangan dan belum diunggah oleh crew.</div>
              </div>
            )}

            {selectedItem?.documentType?.verificationPortalUrl && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-900">
                <span>Portal Cek Keaslian Resmi tersedia untuk jenis dokumen ini.</span>
                <a
                  href={selectedItem.qrPayload || selectedItem.documentType.verificationPortalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold underline"
                >
                  <span>Buka Portal Verifikasi</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT PANEL: OCR Review Form + Matrix Checklist */}
        <div className="space-y-4 lg:col-span-6">
          {selectedItem && (
            <form
              onSubmit={handleSaveOcr}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Hasil Pembacaan OCR & Keaslian
                  </h2>
                  {ocrMeta?.engineUsed && (
                    <p className="text-[11px] text-slate-500">
                      Engine: <span className="font-mono">{ocrMeta.engineUsed}</span> • Keyakinan:{" "}
                      {Math.round((ocrMeta.confidence || 0) * 100)}%
                    </p>
                  )}
                </div>
                <div className="flex gap-1.5">
                  {selectedItem.expiryStatus && (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        EXPIRY_BADGE[selectedItem.expiryStatus] || "bg-slate-100"
                      }`}
                    >
                      {selectedItem.expiryStatus}
                    </span>
                  )}
                  {selectedItem.authenticityStatus && (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        AUTH_BADGE[selectedItem.authenticityStatus] || "bg-slate-100"
                      }`}
                    >
                      {selectedItem.authenticityStatus}
                    </span>
                  )}
                </div>
              </div>

              {ocrMeta?.qualityWarning && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  {ocrMeta.qualityWarning}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Jenis Dokumen
                  </label>
                  <select
                    disabled={!canEditOcr || isClosed}
                    value={ocrDraft.documentTypeId || ""}
                    onChange={(e) =>
                      setOcrDraft({ ...ocrDraft, documentTypeId: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {documentTypes.map((dt) => (
                      <option key={dt.id} value={dt.id}>
                        {dt.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Nomor Dokumen / Sertifikat
                  </label>
                  <input
                    type="text"
                    disabled={!canEditOcr || isClosed}
                    value={ocrDraft.detectedDocNumber || ""}
                    onChange={(e) =>
                      setOcrDraft({ ...ocrDraft, detectedDocNumber: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Nama Pemegang (Di Dokumen)
                  </label>
                  <input
                    type="text"
                    disabled={!canEditOcr || isClosed}
                    value={ocrDraft.detectedHolderName || ""}
                    onChange={(e) =>
                      setOcrDraft({ ...ocrDraft, detectedHolderName: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Tanggal Terbit
                  </label>
                  <input
                    type="date"
                    disabled={!canEditOcr || isClosed}
                    value={ocrDraft.detectedIssueDate || ""}
                    onChange={(e) =>
                      setOcrDraft({ ...ocrDraft, detectedIssueDate: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Tanggal Expired
                  </label>
                  <input
                    type="date"
                    disabled={!canEditOcr || isClosed}
                    value={ocrDraft.detectedExpiryDate || ""}
                    onChange={(e) =>
                      setOcrDraft({ ...ocrDraft, detectedExpiryDate: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Status Keaslian
                  </label>
                  <select
                    disabled={!canEditOcr || isClosed}
                    value={ocrDraft.authenticityStatus || "NEEDS_MANUAL_CHECK"}
                    onChange={(e) =>
                      setOcrDraft({ ...ocrDraft, authenticityStatus: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="VALID">VALID (Terverifikasi)</option>
                    <option value="NEEDS_MANUAL_CHECK">PERLU CEK MANUAL / PORTAL</option>
                    <option value="SUSPECT_MISMATCH">TIDAK COCOK / MENCURIGAKAN</option>
                    <option value="EXPIRED_DOC">DOKUMEN EXPIRED</option>
                    <option value="REJECTED">DITOLAK / PALSU</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                {selectedItem.storageKey && !isClosed && (
                  <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
                    <input
                      type="checkbox"
                      checked={approvedIds.includes(selectedItem.id)}
                      onChange={() => toggleApprove(selectedItem.id)}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    <span>Setujui dokumen ini untuk disimpan ke Crew</span>
                  </label>
                )}

                {canEditOcr && !isClosed && (
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Simpan Koreksi OCR</span>
                  </button>
                )}
              </div>
            </form>
          )}

          {/* Document Matrix Comparison */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900">
              Kelengkapan vs Standar Matrix ({submission.rank?.name || "Tanpa Rank"})
            </h3>
            {matrixRequirements.length === 0 ? (
              <p className="text-xs text-slate-500">
                Belum ada aturan Document Matrix umum untuk rank ini.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {matrixRequirements.map((req) => {
                  const hasIt = uploadedDocTypeIds.has(req.documentTypeId);
                  return (
                    <span
                      key={req.id}
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                        hasIt
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-red-100 text-red-700"
                      }`}
                    >
                      {hasIt ? "✓" : "✕"} {req.documentType.name}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* STICKY BOTTOM DECISION BAR */}
      {!isClosed && (
        <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur px-4 py-3 md:left-64">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              <strong>{approvedIds.length}</strong> dari <strong>{uploadedItems.length}</strong>{" "}
              dokumen dicentang untuk disetujui.
            </div>
            <div className="flex flex-wrap gap-2">
              {canRequestReupload && (
                <button
                  type="button"
                  onClick={openReuploadModalPrefilled}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50 px-3.5 py-2 text-xs font-semibold text-orange-800 hover:bg-orange-100"
                >
                  <AlertTriangle className="h-4 w-4" />
                  <span>Minta Upload Ulang / Kekurangan</span>
                </button>
              )}

              {canAssignCrew && !inRecruitment && (
                <button
                  type="button"
                  onClick={() => setShowAssignModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand-primary px-3.5 py-2 text-xs font-semibold text-white hover:brightness-90"
                >
                  <UserCheck className="h-4 w-4" />
                  <span>Assign ke Crew Sudah Ada</span>
                </button>
              )}

              {canCreateCrew && (
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>{submission.candidate ? "Setujui untuk Kandidat" : "Daftarkan sebagai Kandidat"}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: CREATE NEW CREW */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">
              {submission.candidate ? `Setujui Dokumen untuk ${submission.candidate.candidateCode}` : "Daftarkan sebagai Kandidat"}
            </h2>
            <p className="text-xs text-slate-500">
              {approvedIds.length} dokumen akan disetujui untuk berkas rekrutmen kandidat. Orang ini tetap
              berstatus <strong>Kandidat</strong> (Candidate ID saja). Crew ID hanya diterbitkan setelah
              interview, verifikasi dokumen, dan final approval.
            </p>
            <form onSubmit={handleCreateCrew} className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">Nama Lengkap *</label>
                  <input
                    type="text"
                    required
                    value={createForm.fullName}
                    onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">No. WhatsApp *</label>
                  <input
                    type="text"
                    required
                    value={createForm.phone}
                    onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Email</label>
                  <input
                    type="email"
                    value={createForm.email}
                    onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">Posisi / Rank</label>
                  <select
                    value={createForm.currentRankId}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, currentRankId: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">-- Pilih Rank --</option>
                    {ranks.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">No. Passport</label>
                  <input
                    type="text"
                    value={createForm.passportNo}
                    onChange={(e) => setCreateForm({ ...createForm, passportNo: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">No. Buku Pelaut</label>
                  <input
                    type="text"
                    value={createForm.seamanBookNo}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, seamanBookNo: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Ship Owner yang Diusulkan
                  </label>
                  <select
                    value={createForm.principalId}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, principalId: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">Belum ditentukan</option>
                    {accessiblePartners.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  {busy ? "Menyimpan..." : "Konfirmasi Setujui untuk Kandidat"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: ASSIGN TO EXISTING CREW */}
      {showAssignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">Assign Dokumen ke Crew Existing</h2>
            <form onSubmit={handleAssignCrew} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Cari Crew</label>
                <input
                  type="text"
                  value={crewSearch}
                  onChange={(e) => setCrewSearch(e.target.value)}
                  placeholder="Ketik nama, CRW-..., atau No. HP..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Pilih Crew *</label>
                <select
                  required
                  value={targetCrewId}
                  onChange={(e) => setTargetCrewId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">-- Pilih Profil Crew --</option>
                  {filteredCrews.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.crewCode}) — {c.phone}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Tautkan ke Business Partner (Opsional)
                </label>
                <select
                  value={assignPrincipalId}
                  onChange={(e) => setAssignPrincipalId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Tidak perlu ubah tautan partner</option>
                  {accessiblePartners.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={replaceSameType}
                  onChange={(e) => setReplaceSameType(e.target.checked)}
                />
                <span>Arsipkan dokumen lama jika jenis dokumen sama (simpan histori)</span>
              </label>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAssignModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-brand-primary px-4 py-2 text-sm font-semibold text-white hover:brightness-90"
                >
                  {busy ? "Menyimpan..." : "Konfirmasi Assign"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: REQUEST REUPLOAD / MISSING DOCS */}
      {showReuploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl my-8">
            <h2 className="text-lg font-bold text-slate-900">
              Minta Kekurangan / Upload Ulang ke Crew
            </h2>

            {reuploadResult ? (
              <div className="mt-4 space-y-4">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                  Permintaan upload ulang dibuat! Kirim tautan di bawah ini secara manual ke WhatsApp Crew.
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Link Upload Ulang Crew (Berlaku 7 Hari)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      readOnly
                      value={reuploadResult.reuploadUrl}
                      className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => navigator.clipboard.writeText(reuploadResult.reuploadUrl)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>Salin</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap justify-between gap-2 pt-2">
                  <a
                    href={reuploadResult.whatsappUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>Kirim Chat WhatsApp Manual ke Crew</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setShowReuploadModal(false)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleRequestReupload} className="mt-4 space-y-4">
                <div>
                  <div className="mb-2 text-xs font-semibold text-slate-700">
                    1. Dokumen yang Sudah Diunggah Tapi Perlu Upload Ulang:
                  </div>
                  <div className="space-y-2 max-h-40 overflow-y-auto">
                    {uploadedItems.map((it) => {
                      const entry = reuploadRejectedMap[it.id] || { checked: false, note: "" };
                      return (
                        <div key={it.id} className="rounded-lg border border-slate-200 p-2.5 space-y-1.5">
                          <label className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                            <input
                              type="checkbox"
                              checked={entry.checked}
                              onChange={(e) =>
                                setReuploadRejectedMap((prev) => ({
                                  ...prev,
                                  [it.id]: { ...entry, checked: e.target.checked }
                                }))
                              }
                            />
                            <span>{it.documentType?.name}</span>
                          </label>
                          {entry.checked && (
                            <input
                              type="text"
                              value={entry.note}
                              onChange={(e) =>
                                setReuploadRejectedMap((prev) => ({
                                  ...prev,
                                  [it.id]: { ...entry, note: e.target.value }
                                }))
                              }
                              placeholder="Alasan (misal: Foto buram / terpotong / sudah expired)"
                              className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="mb-2 text-xs font-semibold text-slate-700">
                    2. Dokumen Kurang / Belum Diunggah Sama Sekali:
                  </div>
                  <div className="grid max-h-40 grid-cols-2 gap-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2.5">
                    {documentTypes
                      .filter((dt) => !uploadedDocTypeIds.has(dt.id))
                      .map((dt) => {
                        const checked = missingDocIds.includes(dt.id);
                        return (
                          <label key={dt.id} className="flex items-center gap-2 text-xs text-slate-700">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setMissingDocIds((prev) =>
                                  checked
                                    ? prev.filter((id) => id !== dt.id)
                                    : [...prev, dt.id]
                                )
                              }
                            />
                            <span className="truncate">{dt.name}</span>
                          </label>
                        );
                      })}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Pesan Ringkas Staff untuk Crew
                  </label>
                  <textarea
                    rows={2}
                    value={staffRequestNote}
                    onChange={(e) => setStaffRequestNote(e.target.value)}
                    placeholder="Contoh: Mohon lengkapi MCU terbaru dan foto ulang BST yang tidak buram."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowReuploadModal(false)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
                  >
                    {busy ? "Membuat Link..." : "Buat Link Upload Ulang & Chat WA"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

