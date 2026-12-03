# Step 7: Verifikasi Kelengkapan Dokumen Otomatis Sebelum Sign-On (Pre-Sign-On Gate)

## 1. Tujuan & Ruang Lingkup
Memastikan tidak ada crew yang berangkat naik kapal (*Sign-On*) dengan dokumen kurang, tidak valid, atau mendekati expired. Sistem melakukan **pencocokan otomatis** antara dokumen aktif milik Crew (Step 5/6) dengan **Document Matrix** (Step 2) sebelum status berubah menjadi `READY_TO_SIGN_ON`.

**Yang diselesaikan di Step 7:**
- Manajemen Penempatan / Rencana Sign-On (`Assignments`).
- **Pre-Sign-On Readiness Engine** (kalkulator otomatis kelengkapan & validitas dokumen saat tanggal keberangkatan).
- Integrasi langsung dengan alur **"Minta Upload Kekurangan ke Crew"** jika ada syarat yang belum terpenuhi.
- Strict Gate vs Manager Override (sesuai pengaturan klien).

---

## 2. Prasyarat
- **Step 2** (`principals`, `vessels`, `ranks`, `document_matrices`), **Step 5** (`crew_profiles`, `crew_documents`), dan **Step 6** selesai.

---

## 3. Desain Database (Step 7)

### Tabel `assignments` (Rencana Sign-On & Rotasi Crew)
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `UUID (PK)` | ID assignment |
| `tenant_id` | `UUID (FK)` | Milik klien |
| `assignment_code` | `VARCHAR (Unique)` | Misal `ASG-202611-0018` |
| `crew_id` | `UUID (FK -> crew_profiles.id)` | Crew yang dijadwalkan |
| `vessel_id` | `UUID (FK -> vessels.id)` | Kapal tujuan (terhubung ke Principal) |
| `rank_id` | `UUID (FK -> ranks.id)` | Jabatan saat naik kapal |
| `planned_sign_on_date` | `DATE` | Tanggal rencana embarkasi / sign-on |
| `actual_sign_on_date` | `DATE (Nullable)` | Tanggal aktual naik kapal |
| `contract_duration_months` | `INT` | Durasi kontrak (misal `6` atau `9` bulan) |
| `planned_sign_off_date` | `DATE` | Estimasi turun kapal |
| `embarkation_port` | `VARCHAR (Nullable)` | Pelabuhan naik (misal `Tanjung Priok` / `Singapore`) |
| `readiness_status` | `ENUM` | `INCOMPLETE`, `WARNING`, `READY`, `OVERRIDDEN` |
| `readiness_score_pct` | `INT` | `0` sampai `100` |
| `readiness_snapshot_json` | `JSONB` | Rincian tiap item matrix (`VALID`, `MISSING`, `EXPIRED`, `INSUFFICIENT_VALIDITY`) |
| `override_reason` | `TEXT (Nullable)` | Alasan jika manager meloloskan secara manual |
| `override_by_user_id` | `UUID (Nullable)` | ID Manager/Admin yang melakukan override |
| `status` | `ENUM` | `PLANNED`, `READY_TO_SIGN_ON`, `ONBOARD`, `SIGNED_OFF`, `CANCELLED` |

---

## 4. Logika Mesin Verifikasi Sign-On (`ReadinessService`)

Ketika assignment dibuat atau tombol **"Cek Ulang Kelengkapan"** ditekan (dan otomatis dijalankan ulang setiap kali dokumen baru di-assign ke crew di Step 5):

1. **Resolusi Aturan Matrix:**
   - Cari aturan di `document_matrices` berdasarkan prioritas paling spesifik:
     1. `(principal_id + vessel_type + rank_id)`
     2. `(null principal + vessel_type + rank_id)`
     3. `(null principal + null vessel_type + rank_id)`
2. **Evaluasi Setiap Dokumen Wajib:**
   Untuk setiap item pada matrix, cek dokumen aktif (`is_current = true`) milik crew:
   - **`MISSING`:** Crew belum memiliki dokumen jenis ini.
   - **`UNVERIFIED_REJECTED`:** Dokumen ada tapi `authenticity_status` ditolak/tidak cocok.
   - **`EXPIRED`:** `expiry_date <= planned_sign_on_date`.
   - **`INSUFFICIENT_VALIDITY`:** Dokumen masih hidup saat sign-on, namun `days_remaining_on_sign_on < min_validity_days` (misal Passport hanya sisa 2 bulan padahal syarat minimal 6 bulan).
   - **`VALID`:** Dokumen ada, keaslian tidak bermasalah, dan masa berlaku mencukupi.
3. **Kalkulasi Skor & Status:**
   - `readiness_score_pct = (jumlah_mandatory_valid / total_mandatory) * 100`.
   - Jika seluruh dokumen mandatory `VALID` -> `readiness_status = READY`.
   - Jika ada yang `MISSING` / `EXPIRED` / `INSUFFICIENT_VALIDITY` -> `readiness_status = INCOMPLETE`.
4. **Aturan Gate (`strict_signon_gate`):**
   - Jika `tenant_settings.strict_signon_gate === true`, status assignment **tidak bisa** diubah ke `READY_TO_SIGN_ON` atau `ONBOARD` selama `readiness_status !== 'READY'` (kecuali user dengan izin `assignment:override_gate` melakukan *Override* dengan alasan wajib yang tercatat di Audit Log).

---

## 5. Spesifikasi API

- `GET /api/assignments` -> Daftar seluruh rencana sign-on & crew onboard, lengkap dengan filter `status`, `readiness_status`, `vessel_id`, dan rentang tanggal sign-on.
- `POST /api/assignments` -> Buat rencana sign-on baru + langsung jalankan `ReadinessService.evaluate(assignmentId)`.
- `GET /api/assignments/[id]` -> Detail penempatan + rincian checklist matrix dokumen (`readiness_snapshot_json`).
- `POST /api/assignments/[id]/recheck` -> Hitung ulang kelengkapan dokumen (terutama setelah crew upload dokumen kekurangan).
- `POST /api/assignments/[id]/request-missing-docs` -> Otomatis mengambil semua item berstatus `MISSING` / `EXPIRED` / `INSUFFICIENT_VALIDITY` pada assignment ini, membuat permintaan upload ulang di Step 3/5 dengan `matched_crew_id = crew_id`, dan mengembalikan **Link Upload Khusus + Template Chat WA Manual** untuk dikirim ke crew.
- `PATCH /api/assignments/[id]/status` -> Ubah status (`READY_TO_SIGN_ON` -> `ONBOARD` -> `SIGNED_OFF`), sekaligus meng-update `crew_profiles.operational_status` dan menambah record ke `crew_sea_services` saat `SIGNED_OFF`.

---

## 6. Spesifikasi UI & Halaman

### A. Halaman Perencanaan & Readiness Sign-On (`/assignments`)
- Ringkasan atas: *Sign-On 7 Hari Ke Depan*, *Siap Berangkat (100%)*, *Belum Lengkap (Butuh Tindak Lanjut)*.
- Tabel jadwal sign-on dengan progress bar skor kesiapan (misal `9/11` Hijau vs `7/11` Merah).
- Tombol **"+ Jadwalkan Sign-On"**.

### B. Halaman Detail Assignment & Gate Verifikasi (`/assignments/[id]`)
- **Kartu Ringkasan:** Nama Crew, Kapal, Principal, Rank, Tanggal Sign-On, Pelabuhan, dan Badge Status Gate.
- **Tabel Checklist Otomatis Dokumen Wajib:**
  - Kolom: Nama Dokumen Wajib | Syarat Min. Berlaku | Dokumen Crew Saat Ini (No & Expired) | Status (`VALID`, `KURANG`, `EXPIRED`, `MASA BERLAKU KURANG`).
  - Di atas tabel terdapat tombol **"Minta Crew Upload Kekurangan (WA Manual + Link)"** apabila masih ada baris merah.
- **Panel Aksi:**
  - Tombol **"Tandai Siap Sign-On"** (aktif otomatis jika 100% hijau, atau tampilkan peringatan jika terkunci oleh Strict Gate).
  - Tombol **"Lanjut Buat Kontrak (Step 8)"**.

---

## 7. Kriteria Selesai (Definition of Done)
- [ ] Saat membuat rencana sign-on, sistem langsung menghitung skor kelengkapan dan menampilkan daftar dokumen yang kurang atau tidak cukup masa berlakunya.
- [ ] Strict Gate memblokir transisi status ke `READY_TO_SIGN_ON` jika ada dokumen wajib yang masih merah.
- [ ] Staff bisa langsung klik 1 tombol untuk meminta dokumen yang kurang ke crew via link upload ulang + WA manual, dan setelah Verifikator meng-assign dokumen baru tersebut, skor assignment otomatis berubah menjadi 100% `READY`.

