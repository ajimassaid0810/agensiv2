"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Camera, FileText, HeartHandshake, History, Pencil, UserRound } from "lucide-react";
import { EMPLOYMENT_STATUS_LABEL, GENDER_LABEL, fmtDate } from "@/lib/crew-management-filters";
import CrewFormModal from "./CrewFormModal";
import { Badge, EMPLOYMENT_TONE, EXPIRY_META, ErrorBox, btnPrimary, btnSecondary } from "./ui";

const MARITAL_LABEL = { SINGLE: "Single", MARRIED: "Married", DIVORCED: "Divorced", WIDOWED: "Widowed" };
const DEPARTMENT_LABEL = { DECK: "Deck", ENGINE: "Engine", CATERING: "Catering", HOTEL: "Hotel" };

function Item({ label, children }) {
  const empty = children === null || children === undefined || children === "";
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-medium uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className={`mt-0.5 break-words text-xs ${empty ? "text-slate-400" : "font-medium text-[#17243A]"}`}>
        {empty ? "Not recorded" : children}
      </dd>
    </div>
  );
}

function Card({ letter, title, children, action }) {
  return (
    <section className="rounded-[10px] border border-slate-200 bg-white">
      <header className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
        <h2 className="text-xs font-semibold text-[#17243A]">
          <span className="mr-1.5 text-[#17803A]">{letter}.</span>
          {title}
        </h2>
        {action}
      </header>
      <div className="px-4 py-3">{children}</div>
    </section>
  );
}

const grid = "grid gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-3";

export default function CrewProfileClient({ crew, photoUrl, ranks, openEdit, access }) {
  const router = useRouter();
  const [editing, setEditing] = useState(openEdit);
  const [photo, setPhoto] = useState(photoUrl);
  const [photoError, setPhotoError] = useState("");
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);

  async function uploadPhoto(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPhotoError("");
    if (!["image/jpeg", "image/png"].includes(file.type)) return setPhotoError("Photo must be a JPG or PNG image.");
    if (file.size > 3 * 1024 * 1024) return setPhotoError("Photo must be 3 MB or smaller.");
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("photo", file);
      const res = await fetch(`/api/crews/${crew.id}/photo`, { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setPhotoError(res.status === 403 ? "You do not have permission to change the photo." : data.error || "Upload failed.");
      else setPhoto(data.photoUrl);
    } catch {
      setPhotoError("Network error. Please try again.");
    } finally {
      setUploading(false);
    }
  }

  const joining = crew.joiningDate || crew.firstSignOnDate;
  const docsHref = `/crews/${crew.id}`;

  return (
    <div>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Link href="/crew-management/database" className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-[#17803A]">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Crew Database
        </Link>
        <div className="flex flex-wrap gap-2">
          {access.canViewFamily && (
            <Link href={`/crew-management/family?crewId=${crew.id}`} className={btnSecondary}>
              <HeartHandshake className="h-3.5 w-3.5" />
              Family Contacts ({crew.familyCount})
            </Link>
          )}
          <Link href={`/crew-management/service-history?crewId=${crew.id}`} className={btnSecondary}>
            <History className="h-3.5 w-3.5" />
            Service History ({crew.serviceCount})
          </Link>
          {access.canEdit && (
            <button type="button" className={btnPrimary} onClick={() => setEditing(true)}>
              <Pencil className="h-3.5 w-3.5" />
              Edit Profile
            </button>
          )}
        </div>
      </div>

      {/* Profile header */}
      <div className="mb-4 flex flex-col gap-4 rounded-[10px] border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <div className="relative h-24 w-20 shrink-0 overflow-hidden rounded-md border border-slate-200 bg-slate-50">
          {photo ? (
            <img src={photo} alt={`Photo of ${crew.fullName}`} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-slate-300">
              <UserRound className="h-10 w-10" />
            </div>
          )}
          {access.canEdit && (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-[#17243A]/75 py-1 text-[10px] font-medium text-white hover:bg-[#17243A]/90 disabled:opacity-70"
            >
              <Camera className="h-3 w-3" />
              {uploading ? "Uploading..." : photo ? "Change" : "Upload"}
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/jpeg,image/png" className="hidden" onChange={uploadPhoto} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-medium text-[#17803A]">{crew.crewCode}</div>
          <h1 className="truncate text-lg font-semibold text-[#17243A]">{crew.fullName}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
            <span>{crew.rank || "Rank not set"}</span>
            {crew.nationality && <span>· {crew.nationality}</span>}
            {crew.currentVessel && <span>· {crew.currentVessel}</span>}
            <Badge tone={EMPLOYMENT_TONE[crew.employmentStatus]}>
              {EMPLOYMENT_STATUS_LABEL[crew.employmentStatus] || crew.employmentStatus}
            </Badge>
          </div>
          {photoError && (
            <div className="mt-2 max-w-md">
              <ErrorBox message={photoError} />
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card letter="A" title="Personal Information">
          <dl className={grid}>
            <Item label="Crew ID">{crew.crewCode}</Item>
            <Item label="First Name">{crew.firstName || crew.displayFirstName}</Item>
            <Item label="Last Name">{crew.lastName || crew.displayLastName}</Item>
            <Item label="Full Name">{crew.fullName}</Item>
            <Item label="Date of Birth">{fmtDate(crew.birthDate)}</Item>
            <Item label="Place of Birth">{crew.birthPlace}</Item>
            <Item label="Gender">{GENDER_LABEL[crew.gender]}</Item>
            <Item label="Nationality">{crew.nationality}</Item>
            <Item label="Marital Status">{MARITAL_LABEL[crew.maritalStatus]}</Item>
          </dl>
        </Card>

        <Card letter="B" title="Identification Information">
          <dl className={grid}>
            <Item label="Passport Number">{crew.passportNo}</Item>
            <Item label="Passport Issue Date">{fmtDate(crew.passportIssueDate)}</Item>
            <Item label="Passport Expiry Date">{fmtDate(crew.passportExpiryDate)}</Item>
            <Item label="Seaman Book Number">{crew.seamanBookNo}</Item>
            <Item label="Seaman Book Expiry Date">{fmtDate(crew.seamanBookExpiryDate)}</Item>
            <Item label="National ID Number">{crew.nationalIdNo}</Item>
          </dl>
          <p className="mt-3 text-[10px] text-slate-400">Issue and expiry dates are taken from the crew&apos;s current verified documents.</p>
        </Card>

        <Card letter="C" title="Contact Information">
          <dl className={grid}>
            <Item label="Phone Number">{crew.phone}</Item>
            <Item label="Email Address">{crew.email}</Item>
            <Item label="City">{crew.city}</Item>
            <Item label="Country">{crew.country}</Item>
            <div className="sm:col-span-2 lg:col-span-3">
              <Item label="Home Address">{crew.address}</Item>
            </div>
          </dl>
        </Card>

        <Card letter="D" title="Employment Information">
          <dl className={grid}>
            <Item label="Employee ID">{crew.employeeId}</Item>
            <Item label="Position / Rank">{crew.rank}</Item>
            <Item label="Department">{DEPARTMENT_LABEL[crew.department] || crew.department}</Item>
            <Item label="Employment Status">{EMPLOYMENT_STATUS_LABEL[crew.employmentStatus] || crew.employmentStatus}</Item>
            <Item label="Joining Date">
              {joining ? (
                <>
                  {fmtDate(joining)}
                  {!crew.joiningDate && <span className="ml-1 text-[10px] font-normal text-slate-400">(first sign-on)</span>}
                </>
              ) : null}
            </Item>
            <Item label="Current Vessel">{crew.currentVessel}</Item>
            <Item label="Current Sign-On Date">{fmtDate(crew.currentSignOnDate)}</Item>
            <Item label="Current Sign-On Port">{crew.currentSignOnPort}</Item>
          </dl>
        </Card>
      </div>

      <div className="mt-4">
        <Card
          letter="E"
          title="Document Summary"
          action={
            access.canViewDocuments && (
              <Link href={docsHref} className="inline-flex items-center gap-1 text-[11px] font-medium text-[#17803A] hover:underline">
                <FileText className="h-3.5 w-3.5" />
                Open Crew Documents
              </Link>
            )
          }
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {crew.documentSummary.map((d) => {
              const meta = EXPIRY_META[d.status] || EXPIRY_META.NOT_AVAILABLE;
              return (
                <div key={d.key} className="rounded-md border border-slate-200 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-[#17243A]">{d.label}</span>
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                  </div>
                  <div className="mt-2 space-y-0.5 text-[11px] text-slate-500">
                    {d.count === 0 ? (
                      <div>No document on file</div>
                    ) : (
                      <>
                        <div>{d.docNumber ? `No. ${d.docNumber}` : `${d.count} document${d.count > 1 ? "s" : ""}`}</div>
                        <div>{d.nearestExpiry ? `Expires ${fmtDate(d.nearestExpiry)}` : "No expiry date"}</div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {(access.canViewVerification || access.canViewExpiry) && (
            <div className="mt-3 flex flex-wrap gap-3 border-t border-slate-100 pt-2.5 text-[11px]">
              <span className="text-slate-400">Document Management:</span>
              {access.canViewVerification && (
                <Link href="/verifications" className="font-medium text-[#17803A] hover:underline">
                  Verification Queue
                </Link>
              )}
              {access.canViewExpiry && (
                <Link href="/monitoring/expiry" className="font-medium text-[#17803A] hover:underline">
                  Expiry Monitoring
                </Link>
              )}
            </div>
          )}
        </Card>
      </div>

      {editing && (
        <CrewFormModal
          crew={crew}
          ranks={ranks}
          onClose={() => {
            setEditing(false);
            if (openEdit) router.replace(`/crew-management/profile/${crew.id}`);
          }}
          onSaved={() => {
            setEditing(false);
            router.replace(`/crew-management/profile/${crew.id}`);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
