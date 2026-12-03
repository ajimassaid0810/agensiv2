# Step 8: Automatic Contract Crew Based on Template (PKL / SEA Generator)

## 1. Tujuan & Ruang Lingkup
Menghilangkan pekerjaan mengetik kontrak kerja pelaut secara manual. Dari data **Crew** + **Principal** + **Kapal** + **Assignment** yang sudah lolos verifikasi Step 7, sistem otomatis mengisi **Template Kontrak milik klien** dan menghasilkan file **PDF PKL / SEA (Seafarer Employment Agreement)** siap tanda tangan beserta pencatatan versi.

**Yang diselesaikan di Step 8:**
- **Contract Template Manager** (per klien dan opsional spesifik per Principal / Rank).
- **Variable Mapping & Wage Scale** (komponen gaji pokok, lembur, cuti, bonus dalam format mata uang).
- **PDF Contract Generator** & **Contract Archive / Versioning**.

---

## 2. Prasyarat
- **Step 7** (`assignments` dan kelengkapan sign-on) selesai.

---

## 3. Desain Database (Step 8)

### Tabel `contract_templates`
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `UUID (PK)` | ID template |
| `tenant_id` | `UUID (FK -> tenants.id)` | Milik klien |
| `principal_id` | `UUID (Nullable, FK)` | Null jika template standar agensi; terisi jika principal punya format SEA khusus |
| `name` | `VARCHAR` | Nama template (misal `PKL Standar Tanker 2026`) |
| `template_type` | `ENUM` | `HTML_TEMPLATE`, `DOCX_TEMPLATE` |
| `html_content` | `TEXT (Nullable)` | Isi HTML template dengan placeholder `{{...}}` |
| `docx_storage_key` | `TEXT (Nullable)` | Lokasi file `.docx` jika klien upload file Word |
| `paper_size` | `ENUM` | `A4`, `LETTER` |
| `is_default` | `BOOLEAN` | Template default untuk tenant |
| `is_active` | `BOOLEAN` | Status aktif |

### Tabel `generated_contracts`
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `UUID (PK)` | ID kontrak terbit |
| `tenant_id` | `UUID (FK)` | Milik klien |
| `assignment_id` | `UUID (FK -> assignments.id)` | Terhubung ke rencana sign-on |
| `template_id` | `UUID (FK -> contract_templates.id)` | Template yang dipakai |
| `contract_number` | `VARCHAR (Unique per tenant)` | Nomor surat otomatis (misal `SEA/KNT/2026/11/0012`) |
| `version` | `INT` | Versi kontrak (`1`, `2`, dst. jika ada revisi gaji/tanggal) |
| `wage_payload_json` | `JSONB` | Rincian gaji (`currency`, `basic_wage`, `fixed_overtime`, `leave_pay`, `total_monthly`) |
| `resolved_variables_json` | `JSONB` | Snapshot seluruh nilai placeholder saat kontrak digenerate (agar histori kontrak lama tidak berubah meski profil crew diedit nanti) |
| `pdf_storage_key` | `TEXT` | Lokasi file PDF hasil generate |
| `status` | `ENUM` | `DRAFT`, `GENERATED`, `SIGNED_UPLOADED`, `SUPERSEDED` |
| `signed_pdf_storage_key` | `TEXT (Nullable)` | Scan PDF yang sudah ditandatangani basah/digital |
| `generated_by_user_id` | `UUID (FK -> users.id)` | Staff penerbit kontrak |
| `generated_at` | `TIMESTAMP` | Waktu terbit |

---

## 4. Daftar Variabel Placeholder Standar

Template mendukung penulisan variabel dengan format `{{...}}`:
- **Agensi (Tenant):** `{{tenant.name}}`, `{{tenant.logo_img}}`
- **Crew:** `{{crew.full_name}}`, `{{crew.crew_code}}`, `{{crew.birth_place}}`, `{{crew.birth_date}}`, `{{crew.address}}`, `{{crew.passport_no}}`, `{{crew.passport_expiry}}`, `{{crew.seaman_book_no}}`, `{{crew.seaman_book_expiry}}`, `{{crew.next_of_kin_name}}`, `{{crew.next_of_kin_phone}}`
- **Assignment & Kapal:** `{{assignment.rank_name}}`, `{{assignment.sign_on_date}}`, `{{assignment.sign_off_date}}`, `{{assignment.duration_months}}`, `{{assignment.embarkation_port}}`, `{{vessel.name}}`, `{{vessel.imo_number}}`, `{{vessel.flag}}`, `{{vessel.vessel_type}}`, `{{principal.name}}`
- **Gaji & Kontrak:** `{{contract.number}}`, `{{contract.generated_date}}`, `{{wage.currency}}`, `{{wage.basic}}`, `{{wage.overtime}}`, `{{wage.leave_pay}}`, `{{wage.total_monthly}}`
- **Custom Fields:** `{{crew.custom.ukuran_sepatu}}` (otomatis membaca `crew_profiles.custom_data`).

---

## 5. Spesifikasi API & Engine Render

1. **Template CRUD & Preview:**
   - `GET/POST/PATCH /api/contracts/templates`
   - `POST /api/contracts/templates/[id]/preview` -> Render contoh HTML/PDF memakai data dummy atau 1 assignment pilihan agar admin bisa cek kerapian tata letak sebelum dipakai.
2. **Generate Contract API:**
   - `POST /api/assignments/[id]/contracts/generate`
   - **Validasi:** Cek apakah `assignment.readiness_status` adalah `READY` atau `OVERRIDDEN` (jika belum lengkap & gate aktif, tolak dengan pesan dokumen belum lengkap).
   - **Proses Render:**
     - Kumpulkan data Crew, Dokumen identitas aktif (`Passport`, `Seaman Book`), Kapal, Principal, dan input komponen gaji.
     - Jika tipe template `HTML_TEMPLATE` -> inject variabel (escape HTML aman) -> render ke PDF via **Puppeteer / Playwright / Gotenberg** dengan header/footer nomor halaman.
     - Jika tipe template `DOCX_TEMPLATE` -> render via `docxtemplater` -> konversi ke PDF (via LibreOffice headless / Gotenberg) agar hasil akhir tetap PDF konsisten.
     - Jika sudah ada kontrak versi sebelumnya pada assignment yang sama, tandai versi lama sebagai `SUPERSEDED` dan naikkan `version + 1`.
   - `POST /api/contracts/[contractId]/upload-signed` -> Upload balik hasil scan PKL/SEA yang sudah ditandatangani oleh crew & perusahaan.

---

## 6. Spesifikasi UI & Halaman

1. **Halaman Master Template Kontrak (`/contracts/templates`)**
   - Daftar template milik klien + tombol **"+ Buat Template Baru"** (pilihan editor visual HTML dengan panel daftar `{{placeholder}}` tinggal klik-sisip, atau upload `.docx`).
   - Disediakan 1 **Template Bawaan Standar PKL/SEA** siap pakai saat tenant baru dibuat.
2. **Modal / Halaman Generate Kontrak (Terintegrasi di `/assignments/[id]`)**
   - Pilih Template Kontrak (otomatis menyarankan template khusus Principal jika ada).
   - Form singkat Komponen Gaji (`Mata Uang USD/IDR`, `Basic Wage`, `Fixed Overtime`, `Leave Pay`, otomatis hitung Total Bulanan).
   - Tombol **"Preview Kontrak"** -> **"Generate & Simpan PDF"**.
   - Daftar histori kontrak pada assignment tersebut + tombol **Download PDF** dan **Upload Kontrak Bertanda Tangan**.

---

## 7. Kriteria Selesai (Definition of Done)
- [ ] Klien dapat membuat atau mengedit template kontrak dengan placeholder variabel dinamis.
- [ ] Dari halaman Assignment yang sudah lolos Step 7, 1 klik menghasilkan file PDF PKL/SEA rapi lengkap dengan logo agensi, data crew, nomor passport/seaman book, data kapal, dan rincian gaji.
- [ ] Mengubah data crew di masa depan tidak merusak arsip PDF kontrak lama karena `resolved_variables_json` dan file PDF sudah tersimpan permanen.

