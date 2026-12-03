"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { RELATIONSHIPS, sortRows } from "@/lib/crew-management-filters";
import {
  Badge,
  DataTable,
  ErrorBox,
  Field,
  FilterSelect,
  Modal,
  PageHeader,
  Pagination,
  SearchInput,
  btnPrimary,
  btnSecondary,
  inputCls,
  sendJson,
  tdCls
} from "./ui";

const BASE_COLUMNS = [
  { key: "no", label: "No.", sortable: false },
  { key: "crewCode", label: "Crew ID" },
  { key: "crewName", label: "Crew Name" },
  { key: "fullName", label: "Family Member Name" },
  { key: "relationship", label: "Relationship" },
  { key: "phone", label: "Phone Number" },
  { key: "email", label: "Email Address" },
  { key: "address", label: "Address" },
  { key: "isEmergencyContact", label: "Emergency Contact" },
  { key: "isNextOfKin", label: "Next of Kin" }
];

const norm = (v) => String(v || "").trim().toLowerCase();
const EMPTY = { crewId: "", fullName: "", relationship: "", phone: "", email: "", address: "", isEmergencyContact: false, isNextOfKin: false };

function ContactModal({ contact, crews, defaultCrewId, onClose, onSaved }) {
  const isEdit = Boolean(contact?.id);
  const [form, setForm] = useState(() =>
    isEdit
      ? { ...EMPTY, ...contact }
      : { ...EMPTY, crewId: defaultCrewId || "" }
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const crewHasNok = !isEdit || !contact.isNextOfKin;

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (!form.crewId) return setError("Please select a crew member.");
    if (!form.fullName.trim()) return setError("Family member name is required.");
    if (!form.relationship) return setError("Relationship is required.");
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return setError("Email address is not valid.");
    setSaving(true);
    const { crewId, fullName, relationship, phone, email, address, isEmergencyContact, isNextOfKin } = form;
    const payload = { fullName, relationship, phone, email, address, isEmergencyContact, isNextOfKin };
    const res = isEdit
      ? await sendJson(`/api/crew-management/family/${contact.id}`, "PATCH", payload)
      : await sendJson("/api/crew-management/family", "POST", { ...payload, crewId });
    setSaving(false);
    if (!res.ok) return setError(res.error);
    onSaved();
  }

  return (
    <Modal
      title={isEdit ? "Edit Family Contact" : "Add Family Contact"}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnSecondary} onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="family-form" className={btnPrimary} disabled={saving}>
            {saving ? "Saving..." : isEdit ? "Save Changes" : "Add Contact"}
          </button>
        </>
      }
    >
      <form id="family-form" onSubmit={submit} noValidate>
        <ErrorBox message={error} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Crew Member" required span={2}>
            <select className={inputCls} value={form.crewId} onChange={set("crewId")} disabled={isEdit}>
              <option value="">Select crew member</option>
              {crews.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} ({c.crewCode})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Family Member Name" required>
            <input className={inputCls} value={form.fullName} onChange={set("fullName")} autoFocus />
          </Field>
          <Field label="Relationship" required>
            <select className={inputCls} value={form.relationship} onChange={set("relationship")}>
              <option value="">Select relationship</option>
              {[...new Set([...RELATIONSHIPS, form.relationship].filter(Boolean))].map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Phone Number">
            <input className={inputCls} value={form.phone} onChange={set("phone")} />
          </Field>
          <Field label="Email Address">
            <input type="email" className={inputCls} value={form.email} onChange={set("email")} />
          </Field>
          <Field label="Address" span={2}>
            <textarea rows={2} className={inputCls} value={form.address} onChange={set("address")} />
          </Field>
        </div>
        <div className="mt-3 space-y-2">
          <label className="flex items-center gap-2 text-xs text-[#17243A]">
            <input type="checkbox" checked={form.isEmergencyContact} onChange={set("isEmergencyContact")} className="h-3.5 w-3.5 accent-[#17803A]" />
            Emergency contact
          </label>
          <label className="flex items-center gap-2 text-xs text-[#17243A]">
            <input type="checkbox" checked={form.isNextOfKin} onChange={set("isNextOfKin")} className="h-3.5 w-3.5 accent-[#17803A]" />
            Next of kin
          </label>
          {form.isNextOfKin && crewHasNok && (
            <p className="text-[11px] text-slate-500">
              A crew member has one next of kin. Saving replaces any existing next of kin for this crew member.
            </p>
          )}
        </div>
      </form>
    </Modal>
  );
}

export default function FamilyContactsClient({ rows, crews, initialCrewId, canManage, shipOwnerName }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [relationship, setRelationship] = useState("");
  const [crewId, setCrewId] = useState(initialCrewId);
  const [sort, setSort] = useState({ key: "crewCode", dir: "asc" });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [editing, setEditing] = useState(null); // {} = add, contact = edit
  const [deleting, setDeleting] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [busy, setBusy] = useState(false);

  const columns = canManage ? [...BASE_COLUMNS, { key: "actions", label: "Actions", sortable: false }] : BASE_COLUMNS;
  const relOptions = useMemo(() => [...new Set([...RELATIONSHIPS, ...rows.map((r) => r.relationship)])], [rows]);

  const visible = useMemo(() => {
    const nq = norm(q);
    const filtered = rows.filter(
      (r) =>
        (!nq || norm(r.crewName).includes(nq) || norm(r.fullName).includes(nq) || norm(r.crewCode).includes(nq)) &&
        (!relationship || r.relationship === relationship) &&
        (!crewId || r.crewId === crewId)
    );
    return sortRows(
      filtered.map((r) => ({ ...r, isEmergencyContact: r.isEmergencyContact ? "Yes" : "", isNextOfKin: r.isNextOfKin ? "Yes" : "", _raw: r })),
      sort.key,
      sort.dir
    );
  }, [rows, q, relationship, crewId, sort]);

  const pages = Math.max(1, Math.ceil(visible.length / pageSize));
  const current = Math.min(page, pages);
  const pageRows = visible.slice((current - 1) * pageSize, current * pageSize);
  const selectedCrew = crews.find((c) => c.id === crewId);

  async function confirmDelete() {
    setBusy(true);
    setDeleteError("");
    const res = await sendJson(`/api/crew-management/family/${deleting.id}`, "DELETE");
    setBusy(false);
    if (!res.ok) return setDeleteError(res.error);
    setDeleting(null);
    router.refresh();
  }

  return (
    <div>
      <PageHeader
        title="Family & Emergency Contacts"
        description={`Family members, emergency contacts and next of kin of crew under ${shipOwnerName || "this Ship Owner"}. Confidential information.`}
        actions={
          canManage && (
            <button type="button" className={btnPrimary} onClick={() => setEditing({})} disabled={crews.length === 0}>
              <Plus className="h-3.5 w-3.5" />
              Add Family Contact
            </button>
          )
        }
      />

      {selectedCrew && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-md border border-[#17803A]/20 bg-[#17803A]/[0.04] px-3 py-2 text-xs text-[#17243A]">
          Showing contacts of
          <Link href={`/crew-management/profile/${selectedCrew.id}`} className="font-semibold text-[#17803A] hover:underline">
            {selectedCrew.fullName} ({selectedCrew.crewCode})
          </Link>
          <button
            type="button"
            className="ml-auto text-[11px] font-medium text-slate-500 hover:text-[#17803A]"
            onClick={() => {
              setCrewId("");
              router.replace("/crew-management/family");
            }}
          >
            Show all crew
          </button>
        </div>
      )}

      <div className="overflow-hidden rounded-[10px] border border-slate-200 bg-white">
        <div className="flex flex-col gap-2 border-b border-slate-200 px-4 py-3 sm:flex-row sm:items-center">
          <SearchInput
            value={q}
            onChange={(v) => {
              setQ(v);
              setPage(1);
            }}
            placeholder="Search crew or family member name"
            className="sm:w-72"
          />
          <FilterSelect
            label="Relationships"
            value={relationship}
            onChange={(v) => {
              setRelationship(v);
              setPage(1);
            }}
            options={relOptions}
          />
          <span className="text-[11px] text-slate-500 sm:ml-auto">
            {visible.length} of {rows.length} contacts
          </span>
        </div>

        <DataTable
          columns={columns}
          rows={pageRows}
          sort={sort}
          onSort={(key) => setSort((s) => ({ key, dir: s.key === key && s.dir === "asc" ? "desc" : "asc" }))}
          startIndex={(current - 1) * pageSize}
          empty={rows.length === 0 ? "No family contacts have been recorded yet." : "No contacts match the current search or filters."}
          renderRow={(r, i, zebra) => (
            <tr key={r.id} className={`${zebra} border-b border-slate-100`}>
              <td className={`${tdCls} text-slate-500`}>{i + 1}</td>
              <td className={tdCls}>
                <Link href={`/crew-management/profile/${r.crewId}`} className="font-medium text-[#17803A] hover:underline">
                  {r.crewCode}
                </Link>
              </td>
              <td className={tdCls}>{r.crewName}</td>
              <td className={`${tdCls} font-medium`}>{r.fullName}</td>
              <td className={tdCls}>{r.relationship}</td>
              <td className={tdCls}>{r.phone || "–"}</td>
              <td className={tdCls}>{r.email || "–"}</td>
              <td className={`${tdCls} max-w-[240px] truncate`} title={r.address}>
                {r.address || "–"}
              </td>
              <td className={tdCls}>{r.isEmergencyContact ? <Badge tone="red">Emergency</Badge> : <span className="text-slate-400">No</span>}</td>
              <td className={tdCls}>{r.isNextOfKin ? <Badge tone="blue">Next of Kin</Badge> : <span className="text-slate-400">No</span>}</td>
              {canManage && (
                <td className={tdCls}>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEditing(r._raw)}
                      className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-[#17803A]"
                      title="Edit"
                      aria-label={`Edit ${r.fullName}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteError("");
                        setDeleting(r._raw);
                      }}
                      className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-600"
                      title="Delete"
                      aria-label={`Delete ${r.fullName}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              )}
            </tr>
          )}
        />
        <Pagination
          page={current}
          pageSize={pageSize}
          total={visible.length}
          onPage={setPage}
          onPageSize={(n) => {
            setPageSize(n);
            setPage(1);
          }}
        />
      </div>

      {editing && (
        <ContactModal
          contact={editing.id ? editing : null}
          crews={crews}
          defaultCrewId={crewId}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            router.refresh();
          }}
        />
      )}

      {deleting && (
        <Modal
          title="Delete Family Contact"
          onClose={() => setDeleting(null)}
          footer={
            <>
              <button type="button" className={btnSecondary} onClick={() => setDeleting(null)} disabled={busy}>
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {busy ? "Deleting..." : "Delete"}
              </button>
            </>
          }
        >
          <ErrorBox message={deleteError} />
          <p className="text-xs text-[#17243A]">
            Delete <strong>{deleting.fullName}</strong> ({deleting.relationship}) from the contacts of {deleting.crewName}?
            {deleting.isNextOfKin && " This contact is the next of kin; the crew member will have no next of kin recorded."}
          </p>
        </Modal>
      )}
    </div>
  );
}
