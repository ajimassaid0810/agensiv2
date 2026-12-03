# Step 5: Workspace Verifikator (Review, Buat Crew Baru, Assign ke Crew, Minta Upload Ulang)

## 1. Tujuan & Ruang Lingkup
Membangun **meja kerja utama Verifikator dan Staff** di CMS 1 Pintu untuk meninjau dokumen kiriman awal Crew dan mengeksekusi salah satu dari **3 keputusan bisnis inti**:
1. **Buat Jadi Crew Baru** (jika belum ada di database Master Crew).
2. **Assign Dokumen ke Crew yang Sudah Ada** (jika crew sudah terdaftar sebelumnya).
3. **Minta Kekurangan / Upload Ulang** (staff menandai dokumen kurang/salah dan mengirim permintaan manual ke crew untuk upload ulang).

---

## 2. Prasyarat
- **Step 1–4** selesai (`document_submissions`, `submission_items`, OCR, Authenticity Check, dan Auto-Matcher sudah berfungsi).
- Tabel `crew_profiles` dan `crew_documents` (yang detail lengkapnya dilanjutkan di Step 6) sudah dibuat relasi intinya pada step ini agar aksi Verifikator langsung menyimpan data resmi.

---

## 3. Desain Database Tambahan (Inti Crew & Dokumen Resmi)

### Tabel `crew_profiles` (Inti)
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `UUID (PK)` | ID crew resmi |
| `tenant_id` | `UUID (FK -> tenants.id)` | Milik klien |
| `crew_code` | `VARCHAR (Unique per tenant)` | Misal `CRW-0001` |
| `full_name` | `VARCHAR` | Nama lengkap resmi |
| `phone` | `VARCHAR` | Nomor WA |
| `email` | `VARCHAR (Nullable)` | Email |
| `current_rank_id` | `UUID (Nullable, FK -> ranks.id)` | Jabatan utama |
| `passport_no` | `VARCHAR (Nullable)` | Nomor passport |
| `seaman_book_no` | `VARCHAR (Nullable)` | Nomor buku pelaut |
| `operational_status` | `ENUM` | `STANDBY`, `ASSIGNED`, `ONBOARD`, `INACTIVE` |
| `custom_data` | `JSONB` | Field tambahan per klien |
| `created_from_submission_id` | `UUID (Nullable)` | Jejak asal submission |

### Tabel `crew_documents`
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `UUID (PK)` | ID dokumen resmi crew |
| `tenant_id` | `UUID (FK)` | Konteks tenant |
| `crew_id` | `UUID (FK -> crew_profiles.id)` | Pemilik dokumen |
| `document_type_id` | `UUID (FK -> document_types.id)` | Jenis dokumen |
| `source_submission_item_id` | `UUID (Nullable)` | Asal kiriman dari antrean |
| `doc_number` | `VARCHAR (Nullable)` | Nomor final setelah dikonfirmasi Verifikator |
| `issue_date` | `DATE (Nullable)` | Tanggal terbit final |
| `expiry_date` | `DATE (Nullable)` | Tanggal expired final |
| `expiry_status` | `ENUM` | `NO_EXPIRY`, `SAFE`, `WARNING`, `CRITICAL`, `EXPIRED` |
| `authenticity_status` | `ENUM` | Status keaslian terverifikasi |
| `file_url` / `storage_key` | `TEXT` | Lokasi file dokumen |
| `is_current` | `BOOLEAN` | `true` untuk versi aktif terbaru; `false` untuk arsip sertifikat lama yang diperpanjang |
| `verified_by_user_id` | `UUID (FK -> users.id)` | Verifikator yang menyetujui |
| `verified_at` | `TIMESTAMP` | Waktu disetujui |

---

## 4. Spesifikasi API & Transaksi Logika Bisnis

Semua aksi keputusan Verifikator wajib menggunakan **Database Transaction** agar tidak ada data setengah jadi:

### 4.1. Daftar & Detail Antrean
- `GET /api/verifications/submissions?status=PENDING_REVIEW` -> List antrean kiriman crew dengan badge jumlah dokumen, status OCR, dan indikator `matched_crew_id`.
- `GET /api/verifications/submissions/[id]` -> Detail submission, seluruh `submission_items`, signed URL preview gambar/PDF, hasil OCR, QR/authenticity log, dan daftar kandidat Crew yang mirip (untuk opsi Assign).
- `PATCH /api/verifications/items/[itemId]` -> Verifikator mengoreksi/mengonfirmasi hasil bacaan OCR (`doc_number`, `issue_date`, `expiry_date`, `holder_name`, `authenticity_status`) sebelum eksekusi final.

### 4.2. Aksi 1 — Buat Jadi Crew Baru
- `POST /api/verifications/submissions/[id]/create-crew`
- **Payload:** Data final profil crew (`full_name`, `phone`, `email`, `current_rank_id`, `passport_no`, `seaman_book_no`) + array `approved_item_ids` (dokumen yang ikut disimpan).
- **Proses Transaksi:**
  1. Generate `crew_code` baru -> insert ke `crew_profiles`.
  2. Pindahkan/buat record di `crew_documents` untuk setiap `approved_item_ids` dengan `is_current = true`.
  3. Update `document_verifications.crew_document_id` agar riwayat keaslian ikut menempel ke dokumen resmi.
  4. Update `document_submissions.status = 'CONVERTED_TO_NEW_CREW'` dan `resolved_crew_id = newCrew.id`.
  5. Catat di `audit_logs`.

### 4.3. Aksi 2 — Assign Dokumen ke Crew yang Sudah Ada
- `POST /api/verifications/submissions/[id]/assign-to-crew`
- **Payload:** `target_crew_id`, `approved_item_ids`, `replace_existing_same_type` (default `true`).
- **Proses Transaksi:**
  1. Validasi `target_crew_id` berada dalam `tenant_id` yang sama.
  2. Untuk setiap dokumen yang di-assign:
     - Jika crew tersebut sudah memiliki dokumen dengan `document_type_id` yang sama dan `is_current = true`, ubah dokumen lama menjadi `is_current = false` (tersimpan sebagai histori) lalu buat dokumen baru dengan `is_current = true`.
  3. Jika `passport_no` / `seaman_book_no` di `crew_profiles` kosong atau diperbarui, update otomatis dari dokumen baru.
  4. Update `document_submissions.status = 'ASSIGNED_TO_EXISTING_CREW'` dan `resolved_crew_id = target_crew_id`.
  5. Catat di `audit_logs`.

### 4.4. Aksi 3 — Minta Kekurangan / Upload Ulang (Manual oleh Staff)
- `POST /api/verifications/submissions/[id]/request-reupload`
- **Payload:**
  - `rejected_items`: `[{ item_id, verifier_note }]` (dokumen yang sudah diupload tapi buram/salah/expired).
  - `missing_document_type_ids`: daftar jenis dokumen yang belum diupload sama sekali oleh crew.
  - `staff_request_note`: pesan ringkasan untuk crew.
- **Proses Transaksi:**
  1. Tandai setiap `rejected_items` dengan `item_status = 'NEEDS_REUPLOAD'` dan simpan `verifier_note`.
  2. Untuk `missing_document_type_ids`, buat placeholder `submission_items` baru berstatus `NEEDS_REUPLOAD` agar muncul otomatis di layar upload ulang crew.
  3. Generate `reupload_token` baru (berlaku 7 hari) dan simpan `staff_request_note`.
  4. Ubah `document_submissions.status = 'NEED_REUPLOAD'`.
  5. Kembalikan `reupload_url` lengkap + **Template Teks WhatsApp Manual** (`https://wa.me/628xxx?text=...`) berisi daftar dokumen kurang dan link `/reupload/[token]` agar Staff bisa langsung klik dan chat manual ke Crew.

---

## 5. Spesifikasi UI Workspace Verifikator (`/verifications`)

### A. Halaman Antrean Inbox (`/verifications`)
- Tab Filter: `Menunggu Review`, `Menunggu Upload Ulang Crew`, `Selesai Diproses`, `Semua`.
- Kolom Tabel: Kode Submission, Nama Pengirim & No. HP, Rank, Jumlah Dokumen, Status Auto-Match (`Crew Baru` vs `Cocok: Nama Crew`), Status OCR/Expired, Tombol **"Periksa"**.

### B. Halaman Detail Verifikasi Split-Screen (`/verifications/[id]`)
- **Header:** Identitas pengirim, badge status, dan **Banner Auto-Match** (jika terdeteksi mirip dengan Crew di database, langsung muncul tombol pintas *"Lihat Profil Cocok"*).
- **Panel Kiri — Preview Dokumen:**
  - Daftar tab/kartu dokumen di sebelah kiri atas + viewer gambar/PDF interaktif (Zoom In/Out, Rotate, Download).
  - Jika dokumen punya `verification_portal_url` atau `qr_payload`, tampil tombol *"Buka Portal Verifikasi Resmi"* untuk cek manual dan dropdown hasil verifikasi (`Valid` / `Tidak Cocok`).
- **Panel Tengah/Kanan — Form Hasil OCR & Checklist:**
  - Form edit cepat: `Jenis Dokumen`, `Nomor Dokumen`, `Tanggal Terbit`, `Tanggal Expired`, `Status Keaslian`.
  - Perbandingan ringkas terhadap **Document Matrix** untuk Rank tersebut (langsung terlihat mana dokumen yang sudah ada dan mana yang **Kurang**!).
  - Checkbox per dokumen: `Setujui` atau `Minta Upload Ulang (+ Catatan)`.
- **Panel Bawah / Action Bar (3 Tombol Keputusan Utama):**
  1. `[Hijau]` **Buat Jadi Crew Baru** -> Buka modal konfirmasi biodata crew -> Simpan & masuk ke Master Crew.
  2. `[Biru]` **Assign ke Crew Sudah Ada** -> Buka modal pencarian/pilih Crew (otomatis terisi saran dari Auto-Matcher jika ada) -> Konfirmasi tempel dokumen.
  3. `[Oranye]` **Minta Upload Ulang / Kekurangan** -> Buka modal centang dokumen kurang/revisi + catatan staff -> Setelah submit, tampil modal berisi **Copy Link Upload Ulang** dan tombol **"Chat WhatsApp Manual ke Crew"**.

---

## 6. Keamanan & Edge Cases
- **Mencegah Double Processing:** Gunakan optimistic locking atau cek ulang `status === 'PENDING_REVIEW'` di dalam transaksi database agar dua verifikator tidak membuat 2 profil Crew kembar dari 1 submission yang sama.
- **Re-upload Loop:** Jika crew mengupload ulang lewat link Step 3, hanya item yang direvisi/ditambahkan yang perlu dicek ulang; item yang sebelumnya sudah `APPROVED` tetap aman dan tidak perlu di-upload ulang oleh crew.

---

## 7. Kriteria Selesai (Definition of Done)
- [ ] Verifikator dapat mengedit data hasil OCR sambil melihat gambar dokumen di sebelahnya.
- [ ] Tombol **Buat Jadi Crew Baru** berhasil memindahkan submission menjadi `CrewProfile` + `CrewDocument` resmi.
- [ ] Tombol **Assign ke Crew Sudah Ada** berhasil menempelkan dokumen ke crew terpilih dan mengarsipkan versi dokumen lama (`is_current = false`).
- [ ] Tombol **Minta Upload Ulang** menghasilkan link `/reupload/[token]` dan link `wa.me` siap kirim oleh staff, serta menerima kembali hasil upload ulang dari crew ke antrean Verifikator.

