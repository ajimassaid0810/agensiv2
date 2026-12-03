# Step 10: Restyle Settings & Master Data (Role & Hak Akses, Jenis Dokumen, dll.) ke Style Modul Baru

## 1. Tujuan & Ruang Lingkup
Halaman **Settings** dan **Master Data** (dibuat di Step 1, 2, 8, 9) masih memakai tampilan lama, sedangkan modul yang lebih baru (**Crew Management**, **Recruitment**, **Workspace Ship Owner**) sudah memakai style ringkas yang konsisten. Step ini menyamakan seluruh halaman lama ke style modul baru, **tanpa mengubah fungsi, API, maupun database**.

Perbedaan yang terlihat saat ini:

| Aspek | Style lama (Settings / Master) | Style baru (Crew Management / Recruitment) |
| :--- | :--- | :--- |
| Judul halaman | `text-xl font-bold text-slate-900` | `PageHeader`: `text-base font-semibold text-[#17243A]` + deskripsi `text-xs text-slate-500` |
| Card / panel | `rounded-xl` / `rounded-2xl`, `shadow-sm`, `p-5` | `rounded-[10px] border border-slate-200 bg-white`, tanpa shadow, toolbar `px-4 py-3` |
| Tombol | `rounded-lg px-4 py-2 text-sm`, warna lewat `style={{ backgroundColor: var(--brand-primary) }}` | `btnPrimary` / `btnSecondary` (`rounded-md px-3 py-1.5 text-xs`, hijau `#17803A`) |
| Input / select | `text-sm`, padding besar | `inputCls` (`text-xs`, focus ring hijau) |
| Tabel | Tabel manual, tanpa sort / pagination | `DataTable` (header sticky `bg-[#F4F7F5]`, sortable, zebra) + `Pagination` |
| Badge status | Bermacam-macam (pill `rounded-full`) | `Badge` dengan tone `green / blue / amber / orange / red / slate` |
| Modal | Div manual `max-w-md rounded-2xl p-6` | `Modal` (header + body scroll + footer, tutup dengan Esc) |
| Pesan error / sukses | Banner `feedback` manual | `ErrorBox` + teks status ringkas |
| Bahasa UI | Bahasa Indonesia | **English** (label menu workspace sudah English: *Roles & Permissions*, *Master Data*) |
| Sub-navigasi Master | `MasterSubNav` berupa tombol pill besar | Tab garis bawah seperti sub-tab workspace (`border-b-2 text-xs`) |

**Yang diselesaikan di Step 10:**
- UI kit bersama (dipindah dari `crew-management/ui.jsx`) yang bisa dipakai semua modul.
- Restyle **Role & Hak Akses** dan **Jenis Dokumen** (prioritas utama).
- Restyle halaman Settings / Master lainnya: Rank, Principal & Kapal, Document Matrix, Users, Template Kontrak, Business Rules (Customization), Branding, Tenants.
- Sub-navigasi Master Data yang konsisten.

**Di luar ruang lingkup:** perubahan API, skema Prisma, logika RBAC, dan alur bisnis. Semua endpoint `/api/settings/*` dan `/api/master/*` tetap dipakai apa adanya.

---

## 2. Prasyarat
- **Step 1–9** selesai.
- Modul Crew Management sudah ada beserta UI kit-nya di `src/components/crew-management/ui.jsx`.
- Data contoh tersedia (`npm run db:seed` lalu `npm run db:seed:demo`) supaya tabel dan badge bisa dicek dengan data nyata.

---

## 3. Design Tokens (Acuan Wajib)

| Token | Nilai | Dipakai untuk |
| :--- | :--- | :--- |
| Primary | `#17803A` (hover `#0F6A2F`) | Tombol utama, link, sort aktif, focus ring |
| Teks utama | `#17243A` | Judul, isi tabel, label |
| Teks sekunder | `text-slate-500` / `text-slate-600` | Deskripsi, label field, counter |
| Header tabel | `bg-[#F4F7F5]`, `text-[11px] font-semibold` | Semua `DataTable` |
| Border | `border-slate-200` (card), `border-slate-300` (input) | Card, tabel, input |
| Radius | `rounded-[10px]` (card / modal), `rounded-md` (tombol / input), `rounded` (badge) | – |
| Ukuran teks | Judul `text-base`, modal title `text-sm`, isi `text-xs`, meta `text-[11px]`, badge `text-[10px]` | – |
| Ikon | `lucide-react`, `h-3.5 w-3.5` di tombol / aksi baris | – |
| Highlight panel | `border-[#17803A]/20 bg-[#17803A]/[0.04]` | Info / konteks terpilih |
| Shadow | Tidak dipakai, kecuali `shadow-xl` pada modal | – |

Halaman yang memakai warna brand per tenant (`var(--brand-primary)`) tetap boleh memakai variabel itu **hanya** di preview Branding. Komponen lain mengikuti token di atas, sama seperti modul Crew Management.

---

## 4. Langkah Kerja

### 4.1 Pindahkan UI kit menjadi kit bersama
1. Buat `src/components/ui/kit.jsx` berisi seluruh isi `src/components/crew-management/ui.jsx`: `inputCls`, `btnPrimary`, `btnSecondary`, `btnLink`, `PageHeader`, `SearchInput`, `FilterSelect`, `DataTable`, `tdCls`, `Pagination`, `Badge`, `Modal`, `Field`, `ErrorBox`, `sendJson`, `englishError`, `toDateInput`.
2. Ubah `crew-management/ui.jsx` menjadi re-export (`export * from "@/components/ui/kit"`) ditambah konstanta khusus crew (`EMPLOYMENT_TONE`, `SERVICE_TONE`, `EXPIRY_META`, `ExportButtons`). Tujuannya agar import lama tidak rusak.
3. Tambahkan komponen kecil yang dibutuhkan halaman Settings:
   - `Toggle` (switch on/off `text-xs`, warna aktif `#17803A`) untuk *Active*, *Has Expiry*, *Authenticity Check*, *Strict Sign-On Gate*.
   - `Card` (`rounded-[10px] border border-slate-200 bg-white`) dengan slot `title`, `actions`, dan `children`.
   - `ConfirmDialog` (dibangun di atas `Modal`) untuk hapus / nonaktifkan.
   - `SubTabs` (tab garis bawah, gaya yang sama dengan sub-tab di `ShipOwnerWorkspaceShell`).
4. `recruitment/ui.jsx` tidak diubah di step ini. Catat sebagai kandidat penyatuan berikutnya.

### 4.2 Role & Hak Akses (`/settings/roles`, `RolesManagerClient.jsx`), prioritas 1
Layout dua kolom:
- **Kiri (`lg:w-72`)**: daftar role dalam `Card`.
  - Setiap item berisi nama role, `Badge` *System* (slate) atau *Custom* (blue), *Inactive* (amber) bila nonaktif, serta jumlah user (`text-[11px] text-slate-500`).
  - Item aktif memakai border kiri 3px `#17803A` dengan latar `bg-[#17803A]/[0.04]`, seperti submenu vertikal workspace.
  - `SearchInput` di atas daftar dan tombol `btnPrimary` **New Role** di `PageHeader`.
- **Kanan**: detail role dalam `Card`.
  - Header berisi nama role, kode role (`font-mono text-[11px]`), dan aksi `btnSecondary` **Duplicate** serta **Delete** (merah, hanya role custom, lewat `ConfirmDialog`).
  - Form berisi `Field` Name, Description, dan `Toggle` Active. Role sistem tampil read-only beserta keterangannya.
  - **Matriks permission per modul** (dari `groupPermissionsByModule`):
    - Setiap modul menjadi section yang bisa dilipat. Header modul memuat nama, counter `n / total`, dan checkbox *Select all*.
    - Permission ditampilkan dalam grid `sm:grid-cols-2` berisi checkbox, label `text-xs`, dan deskripsi `text-[11px] text-slate-500`.
    - Sediakan `SearchInput` untuk memfilter permission.
  - Footer card sticky: teks "Unsaved changes" saat ada perubahan, tombol **Reset**, dan **Save Changes**.
- Modal **New Role** memakai `Modal` + `Field` (Name, Code, Description).
- Tetap memakai endpoint lama: `GET/POST /api/settings/roles`, `PATCH/DELETE /api/settings/roles/[id]`, `POST /api/settings/roles/[id]/clone`. Request dikirim lewat `sendJson`.

### 4.3 Jenis Dokumen (`/master/document-types`, `DocumentTypesClient.jsx`), prioritas 1
- `PageHeader` berjudul "Document Types" dengan deskripsi singkat. Aksi: **Load Default Documents** (`btnSecondary`, endpoint `seed-defaults`) dan **Add Document Type** (`btnPrimary`).
- Toolbar card berisi `SearchInput` (kode/nama), `FilterSelect` kategori (Identity, Certificate of Competency, Certificate of Proficiency, Medical, Visa & Travel, Other), `FilterSelect` status (Active/Inactive), dan counter "x of y document types".
- `DataTable` + `Pagination` dengan kolom:
  - No, Code (`font-mono`), Name, Category (`Badge`; tone per kategori: Identity=blue, COC=green, COP=green, Medical=orange, Visa=amber, Other=slate)
  - Has Expiry (`Toggle` atau Yes/No), Authenticity Check, Verification Portal (link ikon), Used in Matrix (jumlah `_count.matrices`), Status (`Badge` Active/Inactive), Actions (ikon Pencil).
- Modal Add/Edit memakai `Modal` + grid `sm:grid-cols-2` berisi `Field`: Code (dikunci saat edit), Name, Category, Verification Portal URL, serta `Toggle` Has Expiry, Authenticity Check, dan Active.
- Jenis dokumen yang masih dipakai di Document Matrix tidak dihapus. Tampilkan sebagai *Deactivate* dengan peringatan di `ConfirmDialog`.

### 4.4 Sub-navigasi Master Data (`MasterSubNav.jsx`)
- Ganti tombol pill dengan `SubTabs` (garis bawah, `text-xs`), isi: **Document Types · Ranks · Principals & Vessels · Document Matrix**.
- Di workspace horizontal, tab ini menjadi tingkat ketiga di bawah menu *Settings → Master Data*. Pastikan jaraknya (`mb-3`) tidak bertabrakan dengan sub-tab shell.

### 4.5 Halaman Settings / Master lainnya
Pola yang sama berlaku untuk semua halaman: `PageHeader` → `Card` dengan toolbar → `DataTable` / form → `Modal` untuk tambah/ubah.

| Halaman | Komponen | Catatan restyle |
| :--- | :--- | :--- |
| Ranks | `master/RanksClient.jsx` | Tabel diurutkan `sortOrder`, `Badge` department (Deck=blue, Engine=orange, Catering=slate) |
| Principals & Vessels | `master/PrincipalsVesselsClient.jsx` | Daftar principal di kiri, tabel kapal di kanan (pola master-detail seperti Roles) |
| Document Matrix | `master/DocumentMatrixClient.jsx` | Filter Principal / Vessel Type / Rank memakai `FilterSelect`, matriks berupa `DataTable` dengan checkbox *Mandatory* dan input *Min. Validity (days)* |
| Users | `UsersManagerClient.jsx` | `DataTable` (Name, Email, Role badge, Partner Access, Last Login, Status), modal Add/Edit dengan pilihan partner |
| Contract Templates | `contracts/ContractTemplatesClient.jsx` | Daftar template sebagai `Card`, editor dan preview dalam `Modal wide` |
| Business Rules | `settings/ClientCustomizationClient.jsx` | Section dalam `Card` (Expiry Rules, Sign-On Gate, Numbering, Custom Fields). Custom fields memakai `DataTable` |
| Branding | `BrandingFormClient.jsx` | Form di `Card` kiri, live preview di kanan (preview boleh memakai `--brand-primary`) |
| Tenants (superadmin) | `TenantsAdminClient.jsx` | `DataTable` + modal onboarding tenant |

### 4.6 Bahasa
- Semua label, tombol, placeholder, empty state, dan pesan diubah ke **English**, mengikuti modul Crew Management.
- Error API yang masih berbahasa Indonesia ditangani dengan `englishError`. Tambahkan pola regex baru di kit bila perlu, misalnya untuk "role sistem tidak dapat dihapus" dan "kode sudah dipakai".

---

## 5. Prompt Siap Pakai (untuk AI coding assistant / developer)

> Kerjakan per bagian: pertama 4.1 + 4.2 + 4.3 + 4.4, lalu 4.5 per halaman. Setiap bagian bisa memakai prompt di bawah dengan mengganti nama halaman.

```text
Context: Next.js 15 (App Router, JSX) + Tailwind 3 + Prisma (SQLite), project "cms-crewing-1pintu".
The newer modules (src/components/crew-management/*, src/components/workspace/*) use a compact
design kit in src/components/crew-management/ui.jsx. The older Settings & Master Data pages
(src/components/RolesManagerClient.jsx, src/components/master/DocumentTypesClient.jsx, etc.)
still use an older, larger style and Indonesian copy.

Task: restyle <PAGE / COMPONENT> so it looks and behaves like the Crew Management pages
(reference: src/components/crew-management/FamilyContactsClient.jsx and CrewDatabaseClient.jsx).

Rules:
1. Visual only. Do NOT change API routes, request/response shapes, Prisma schema, permission
   checks in page.jsx, or business logic. Keep every existing feature (create, edit, clone,
   delete, toggles, load defaults, etc.).
2. Use the shared kit (src/components/ui/kit.jsx; create it first by moving
   crew-management/ui.jsx there and re-exporting from the old path): PageHeader, SearchInput,
   FilterSelect, DataTable + tdCls, Pagination, Badge, Modal, Field, ErrorBox, inputCls,
   btnPrimary, btnSecondary, sendJson. Add Toggle, Card, ConfirmDialog, SubTabs to the kit if missing.
3. Design tokens: primary #17803A (hover #0F6A2F), text #17243A, table header bg #F4F7F5,
   cards "rounded-[10px] border border-slate-200 bg-white" without shadow, buttons/inputs text-xs,
   page title text-base font-semibold, meta text-[11px], badges text-[10px], lucide icons h-3.5 w-3.5.
4. Layout pattern: PageHeader (title, description, actions) -> Card with toolbar
   (search, filters, "x of y" counter) -> DataTable with sortable columns, zebra rows,
   icon-only row actions with aria-labels -> Pagination. Forms open in Modal; destructive
   actions go through ConfirmDialog.
5. All UI copy in English. Map Indonesian API errors to English via englishError.
6. Accessibility: labels on every input, aria-label on icon buttons, Esc closes modals,
   visible focus ring.
7. After the change: run `npm run build` (must pass), open the page as admin@maritim.id /
   Admin123! in both the classic sidebar workspace and the Royal Caribbean (horizontal nav)
   workspace, and verify every action still works.

Page-specific requirements:
<paste the matching section from plans/step-10, e.g. 4.2 Roles or 4.3 Document Types>
```

---

## 6. Urutan Pengerjaan & Estimasi

| No | Pekerjaan | Estimasi |
| :--- | :--- | :--- |
| 1 | UI kit bersama + komponen tambahan (4.1) | 0,5 hari |
| 2 | Role & Hak Akses (4.2) | 1 hari |
| 3 | Jenis Dokumen + MasterSubNav (4.3, 4.4) | 0,5 hari |
| 4 | Ranks, Principals & Vessels, Document Matrix | 1 hari |
| 5 | Users, Contract Templates | 1 hari |
| 6 | Business Rules, Branding, Tenants | 1 hari |
| 7 | QA lintas workspace + bahasa | 0,5 hari |

---

## 7. Kriteria Selesai (Definition of Done)
- [ ] `src/components/ui/kit.jsx` menjadi sumber tunggal komponen UI, dan modul Crew Management tetap berjalan tanpa perubahan tampilan.
- [ ] `/settings/roles` memakai layout master-detail baru. Buat, ubah, duplikasi, hapus role, serta centang permission per modul tetap berfungsi dan tersimpan.
- [ ] `/master/document-types` memakai `DataTable` dengan search, filter kategori/status, sort, dan pagination. Tambah, ubah, toggle, dan *Load Default Documents* tetap berfungsi.
- [ ] Semua halaman di menu Settings (Document Requirements, Master Data, Contract Templates, Users, Roles & Permissions, Business Rules, Branding, Tenants) memakai token dan pola yang sama: tidak ada lagi `text-xl font-bold`, `rounded-2xl`, atau `shadow-sm` pada card.
- [ ] Seluruh teks UI di halaman tersebut berbahasa English.
- [ ] Tampilan dicek di sidebar klasik dan workspace Royal Caribbean (menu horizontal), di layar desktop dan mobile (≥ 375px).
- [ ] `npm run build` lulus tanpa error, dan tidak ada perubahan pada `prisma/schema.prisma` maupun `src/app/api/**`.
