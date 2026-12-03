"use client";

import { useState } from "react";
import Link from "next/link";
import { ErrorBox, Field, Modal, btnPrimary, btnSecondary, inputCls, sendJson, toDateInput } from "./ui";

const EMPTY = {
  firstName: "",
  lastName: "",
  fullName: "",
  birthDate: "",
  birthPlace: "",
  gender: "",
  nationality: "",
  maritalStatus: "",
  passportNo: "",
  seamanBookNo: "",
  nationalIdNo: "",
  phone: "",
  email: "",
  address: "",
  city: "",
  country: "",
  employeeId: "",
  currentRankId: "",
  joiningDate: ""
};

function fromProfile(p) {
  return {
    firstName: p.firstName || p.displayFirstName || "",
    lastName: p.lastName || p.displayLastName || "",
    fullName: p.fullName || "",
    birthDate: toDateInput(p.birthDate),
    birthPlace: p.birthPlace || "",
    gender: p.gender || "",
    nationality: p.nationality || "",
    maritalStatus: p.maritalStatus || "",
    passportNo: p.passportNo || "",
    seamanBookNo: p.seamanBookNo || "",
    nationalIdNo: p.nationalIdNo || "",
    phone: p.phone || "",
    email: p.email || "",
    address: p.address || "",
    city: p.city || "",
    country: p.country || "",
    employeeId: p.employeeId || "",
    currentRankId: p.rankId || "",
    joiningDate: toDateInput(p.joiningDate)
  };
}

function Section({ title, children }) {
  return (
    <fieldset className="mb-4">
      <legend className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#17803A]">{title}</legend>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

/**
 * Add / edit crew. `crew` = full profile (from getCrewProfile) for edit, null for add.
 * Creates through POST /api/crews (linked to the active Ship Owner) and updates through
 * PATCH /api/crews/[id]; duplicate passport / seaman book / national ID numbers are refused (409).
 */
export default function CrewFormModal({ crew, ranks, shipOwnerId, onClose, onSaved }) {
  const isEdit = Boolean(crew);
  const [form, setForm] = useState(() => (isEdit ? fromProfile(crew) : EMPTY));
  const [nameTouched, setNameTouched] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [duplicateId, setDuplicateId] = useState(null);

  const set = (key) => (e) => {
    const value = e.target.value;
    setForm((f) => {
      const next = { ...f, [key]: value };
      if (!nameTouched && (key === "firstName" || key === "lastName")) {
        next.fullName = [next.firstName, next.lastName].map((s) => s.trim()).filter(Boolean).join(" ");
      }
      return next;
    });
  };

  async function submit(e) {
    e.preventDefault();
    setError("");
    setDuplicateId(null);
    if (!form.firstName.trim() && !form.fullName.trim()) return setError("First name or full name is required.");
    if (!form.phone.trim()) return setError("Phone number is required.");
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return setError("Email address is not valid.");

    const payload = { ...form, fullName: form.fullName.trim() || undefined };
    if (!isEdit) {
      if (shipOwnerId) payload.primaryPrincipalId = shipOwnerId;
      payload.poolVisibility = "PARTNER_DEDICATED";
    }
    setSaving(true);
    const res = await sendJson(isEdit ? `/api/crews/${crew.id}` : "/api/crews", isEdit ? "PATCH" : "POST", payload);
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      if (res.data?.duplicateCrewId) setDuplicateId(res.data.duplicateCrewId);
      return;
    }
    onSaved(res.data?.crew?.id || crew?.id);
  }

  return (
    <Modal
      title={isEdit ? `Edit Crew – ${crew.crewCode}` : "Add New Crew"}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className={btnSecondary} onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="crew-form" className={btnPrimary} disabled={saving}>
            {saving ? "Saving..." : isEdit ? "Save Changes" : "Add Crew"}
          </button>
        </>
      }
    >
      <form id="crew-form" onSubmit={submit} noValidate>
        <ErrorBox message={error} />
        {duplicateId && (
          <p className="-mt-2 mb-3 text-[11px]">
            <Link href={`/crew-management/profile/${duplicateId}`} className="font-medium text-[#17803A] hover:underline">
              Open the existing crew profile
            </Link>
          </p>
        )}
        {!isEdit && (
          <p className="mb-3 text-[11px] text-slate-500">
            The Crew ID is generated automatically. The new crew is registered under this Ship Owner with status Standby.
          </p>
        )}

        <Section title="Personal Information">
          <Field label="First Name" required>
            <input className={inputCls} value={form.firstName} onChange={set("firstName")} autoFocus />
          </Field>
          <Field label="Last Name">
            <input className={inputCls} value={form.lastName} onChange={set("lastName")} />
          </Field>
          <Field label="Full Name" span={2}>
            <input
              className={inputCls}
              value={form.fullName}
              onChange={(e) => {
                setNameTouched(true);
                set("fullName")(e);
              }}
              placeholder="Generated from first and last name"
            />
          </Field>
          <Field label="Date of Birth">
            <input type="date" className={inputCls} value={form.birthDate} onChange={set("birthDate")} />
          </Field>
          <Field label="Place of Birth">
            <input className={inputCls} value={form.birthPlace} onChange={set("birthPlace")} />
          </Field>
          <Field label="Gender">
            <select className={inputCls} value={form.gender} onChange={set("gender")}>
              <option value="">Select gender</option>
              <option value="MALE">Male</option>
              <option value="FEMALE">Female</option>
            </select>
          </Field>
          <Field label="Nationality">
            <input className={inputCls} value={form.nationality} onChange={set("nationality")} placeholder="e.g. Indonesian" />
          </Field>
          <Field label="Marital Status">
            <select className={inputCls} value={form.maritalStatus} onChange={set("maritalStatus")}>
              <option value="">Select status</option>
              <option value="SINGLE">Single</option>
              <option value="MARRIED">Married</option>
              <option value="DIVORCED">Divorced</option>
              <option value="WIDOWED">Widowed</option>
            </select>
          </Field>
        </Section>

        <Section title="Identification">
          <Field label="Passport Number">
            <input className={`${inputCls} uppercase`} value={form.passportNo} onChange={set("passportNo")} />
          </Field>
          <Field label="Seaman Book Number">
            <input className={`${inputCls} uppercase`} value={form.seamanBookNo} onChange={set("seamanBookNo")} />
          </Field>
          <Field label="National ID Number">
            <input className={`${inputCls} uppercase`} value={form.nationalIdNo} onChange={set("nationalIdNo")} />
          </Field>
        </Section>

        <Section title="Contact Information">
          <Field label="Phone Number" required>
            <input className={inputCls} value={form.phone} onChange={set("phone")} placeholder="e.g. 0812 3456 7890" />
          </Field>
          <Field label="Email Address">
            <input type="email" className={inputCls} value={form.email} onChange={set("email")} />
          </Field>
          <Field label="Home Address" span={2}>
            <input className={inputCls} value={form.address} onChange={set("address")} />
          </Field>
          <Field label="City">
            <input className={inputCls} value={form.city} onChange={set("city")} />
          </Field>
          <Field label="Country">
            <input className={inputCls} value={form.country} onChange={set("country")} />
          </Field>
        </Section>

        <Section title="Employment Information">
          <Field label="Employee ID">
            <input className={`${inputCls} uppercase`} value={form.employeeId} onChange={set("employeeId")} />
          </Field>
          <Field label="Position / Rank">
            <select className={inputCls} value={form.currentRankId} onChange={set("currentRankId")}>
              <option value="">Select rank</option>
              {ranks.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Joining Date">
            <input type="date" className={inputCls} value={form.joiningDate} onChange={set("joiningDate")} />
          </Field>
        </Section>
      </form>
    </Modal>
  );
}
