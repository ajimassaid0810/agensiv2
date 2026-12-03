# Step 6: Profil Crew 360° & Dashboard Monitoring Expired

## 1. Tujuan & Ruang Lingkup
Menyediakan pusat pengelolaan seluruh **Crew resmi** yang sudah lolos dari proses Verifikator (Step 5), lengkap dengan halaman profil 360°, riwayat dokumen & verifikasi keaslian, serta **Dashboard Monitoring Expired Date** beserta alur cepat meminta pembaruan dokumen ke crew.

**Yang diselesaikan di Step 6:**
- Halaman Master Database Crew (pencarian, filter lanjutan, import awal CSV/Excel).
- Halaman Profil Crew 360° (Biodata, Dokumen Aktif & Histori Versi, Catatan Verifikasi, Riwayat Upload Ulang, Custom Fields).
- Dashboard Monitoring Expired Date & Daily Cron Job pembaruan status expired.
- Fitur cepat *"Minta Perpanjangan / Upload Dokumen Baru"* langsung dari profil crew (menghasilkan link upload ulang yang terhubung ke crew tersebut).

---

## 2. Prasyarat
- **Step 5** selesai (`crew_profiles` dan `crew_documents` sudah terisi dari hasil kerja Verifikator).

---

## 3. Penambahan Skema Database (Step 6)

### Tabel `crew_sea_services` (Riwayat Berlayar)
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `UUID (PK)` | ID riwayat layar |
| `tenant_id` | `UUID (FK)` | Milik klien |
| `crew_id` | `UUID (FK -> crew_profiles.id)` | Crew terkait |
| `vessel_name` | `VARCHAR` | Nama kapal sebelumnya |
| `vessel_type` | `ENUM` | Jenis kapal |
| `flag` | `VARCHAR (Nullable)` | Bendera kapal |
| `rank_name` | `VARCHAR` | Jabatan saat itu |
| `company_name` | `VARCHAR (Nullable)` | Nama perusahaan/principal |
| `sign_on_date` | `DATE` | Tanggal naik kapal |
| `sign_off_date` | `DATE (Nullable)` | Tanggal turun kapal |

### Tabel `expiry_alerts` (Log Notifikasi Expired)
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `UUID (PK)` | ID alert |
| `tenant_id` | `UUID (FK)` | Milik klien |
| `crew_document_id` | `UUID (FK -> crew_documents.id)` | Dokumen yang mendekati/lewat expired |
| `alert_level` | `ENUM` | `WARNING_90`, `CRITICAL_30`, `URGENT_7`, `EXPIRED` |
| `is_acknowledged` | `BOOLEAN` | Sudah ditindaklanjuti staff atau belum |
| `acknowledged_by_user_id` | `UUID (Nullable)` | Staff yang menindaklanjuti |

---

## 4. Spesifikasi API & Cron Job

1. **Master Crew APIs:**
   - `GET /api/crews` -> Pencarian berdasarkan Nama, Crew Code, No. HP, Passport, Seaman Book; Filter `rank_id`, `operational_status`, dan `has_expired_docs`.
   - `GET /api/crews/[id]` -> Mengembalikan profil lengkap, dokumen aktif (`is_current = true`), arsip dokumen lama (`is_current = false`), riwayat verifikasi keaslian, sea service, dan assignment.
   - `PATCH /api/crews/[id]` -> Edit biodata crew & `custom_data`.
   - `POST /api/crews/[id]/request-document-update` -> Membuat `document_submissions` bertipe update untuk crew tersebut dengan `matched_crew_id = crew.id` dan status `NEED_REUPLOAD`, lalu mengembalikan **Link Upload Khusus** + **Link Chat WA Manual** agar crew bisa meng-upload dokumen perpanjangan/kekurangan langsung (nanti otomatis masuk ke Inbox Verifikator untuk di-assign ke crew ini).
   - `POST /api/crews/import` -> Import data crew massal dari template Excel/CSV (untuk onboarding klien baru yang sebelumnya pakai Excel).
2. **Monitoring Expired APIs & Scheduler:**
   - `GET /api/monitoring/expiring-documents?level=CRITICAL&days=30` -> Daftar dokumen seluruh crew yang akan/sudah expired beserta info kontak crew & status operasional (prioritaskan crew yang `ONBOARD` atau `ASSIGNED`).
   - **Cron Job Harian (`00:00 WIB`):**
     - Scan semua `crew_documents` dengan `is_current = true` dan `expiry_date != null`.
     - Update `expiry_status` (`SAFE`, `WARNING`, `CRITICAL`, `EXPIRED`).
     - Buat entry di `expiry_alerts` jika melewati ambang baru (H-90, H-30, H-7, H-0) agar tidak mengirim alert berulang setiap hari untuk dokumen yang sama.

---

## 5. Spesifikasi UI & Halaman

### A. Halaman Master Crew (`/crews`)
- Ringkasan kartu atas: Total Crew, Standby, Assigned, Onboard, Crew dengan Dokumen Bermasalah.
- Search bar instan + Filter Rank, Status Operasional, Status Dokumen (`Semua Lengkap`, `Ada Warning`, `Ada Expired`).
- Tombol **"Import Excel"** dan tombol **"Link Portal Upload Crew"** (untuk disalin/dibagikan).

### B. Halaman Profil Crew 360° (`/crews/[id]`)
- **Header Profil:** Foto/Avatar inisial, Nama, Crew Code, Rank, Badge Status Operasional, No. WA, Email, tombol cepat **Chat WA**.
- **Tab 1 — Dokumen Aktif & Matrix Check:**
  - Tabel dokumen aktif dengan badge warna `Expiry Status` (Hijau/Kuning/Oranye/Merah) dan badge `Authenticity Status`.
  - Tombol **"Minta Update / Upload Dokumen ke Crew"** -> Staff pilih jenis dokumen yang diminta -> langsung terbit Link Upload + tombol Chat WA Manual.
  - Toggle *"Tampilkan Arsip Dokumen Lama"* untuk melihat versi sertifikat sebelumnya.
- **Tab 2 — Biodata & Custom Fields:** Data diri lengkap + field custom milik klien.
- **Tab 3 — Riwayat Berlayar (Sea Service):** Tambah/edit pengalaman kapal sebelumnya.
- **Tab 4 — Riwayat Penempatan & Kontrak:** Diisi otomatis oleh Step 7 & Step 8.

### C. Halaman Dashboard Monitoring Expired (`/monitoring/expiry`)
- Filter rentang waktu: `Sudah Expired`, `<= 7 Hari`, `<= 30 Hari`, `<= 90 Hari`.
- Menyoroti crew yang berstatus `ASSIGNED` atau `ONBOARD` dengan dokumen kritis.
- Tombol aksi langsung di setiap baris: **"Minta Crew Upload Pembaruan"** (buat link upload + chat WA) atau **"Tandai Sedang Diurus (Acknowledge)"**.

---

## 6. Kriteria Selesai (Definition of Done)
- [ ] Daftar Master Crew menampilkan seluruh crew yang dibuat di Step 5 dan dapat difilter dengan cepat.
- [ ] Profil Crew 360° menampilkan dokumen aktif sekaligus arsip dokumen lama yang tergantikan.
- [ ] Staff dapat meminta pembaruan dokumen dari halaman Profil Crew atau Dashboard Expired, dan hasil upload crew masuk kembali ke Verifikator untuk di-assign ke crew tersebut.
- [ ] Daily cron job / manual trigger sync berhasil memperbarui status expired seluruh dokumen dengan akurat.

