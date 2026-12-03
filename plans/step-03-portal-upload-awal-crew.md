# Step 3: Portal Upload Dokumen Awal oleh Crew & Link Upload Ulang

## 1. Tujuan & Ruang Lingkup
Menyediakan **pintu masuk awal bagi Crew/Pelaut** untuk meng-upload dokumen-dokumen mereka secara mandiri (lewat browser HP tanpa harus membuat akun CMS) serta mendukung **Link Upload Ulang khusus** apabila Staff/Verifikator meminta kelengkapan atau perbaikan dokumen.

**Yang diselesaikan di Step 3:**
- Halaman publik upload awal untuk Crew per tenant (`/apply/[tenantCode]/upload` atau custom domain `/upload`).
- Halaman khusus upload ulang berbasis token unik (`/reupload/[token]`).
- Penyimpanan file dokumen ke Object Storage (lokal disk/MinIO saat dev, S3/R2 saat production) dan pencatatan antrean `DocumentSubmission`.

---

## 2. Prasyarat
- **Step 1** (Multi-tenant) & **Step 2** (Master `document_types` & `ranks`) selesai.

---

## 3. Desain Database (Step 3)

### Tabel `document_submissions`
Mewakili satu paket kiriman berkas dari seorang pelaut yang menunggu dicek Verifikator.
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `UUID (PK)` | ID submission |
| `tenant_id` | `UUID (FK -> tenants.id)` | Klien tujuan |
| `submission_code` | `VARCHAR (Unique)` | Kode referensi (misal `SUB-202611-0042`) |
| `applicant_name` | `VARCHAR` | Nama pelaut pengirim |
| `phone` | `VARCHAR` | Nomor HP / WhatsApp (dinormalisasi ke `628...`) |
| `email` | `VARCHAR (Nullable)` | Email pelaut |
| `rank_id` | `UUID (Nullable, FK -> ranks.id)` | Posisi/rank yang dilamar atau dijabat |
| `passport_no_hint` | `VARCHAR (Nullable)` | Opsional, diisi pelaut untuk bantu pencocokan |
| `seaman_book_no_hint` | `VARCHAR (Nullable)` | Opsional, diisi pelaut untuk bantu pencocokan |
| `status` | `ENUM` | `PENDING_OCR`, `PENDING_REVIEW`, `NEED_REUPLOAD`, `CONVERTED_TO_NEW_CREW`, `ASSIGNED_TO_EXISTING_CREW`, `REJECTED` |
| `matched_crew_id` | `UUID (Nullable)` | Diisi otomatis di Step 4 jika terdeteksi sudah ada di Master Crew |
| `resolved_crew_id` | `UUID (Nullable)` | ID Crew final setelah Verifikator memproses di Step 5 |
| `reupload_token` | `VARCHAR (Unique, Nullable)` | Token acak aman (min 32 char) untuk link upload ulang |
| `reupload_token_expires_at` | `TIMESTAMP (Nullable)` | Masa berlaku token upload ulang |
| `staff_request_note` | `TEXT (Nullable)` | Catatan staff tentang dokumen apa yang kurang |
| `created_at`, `updated_at` | `TIMESTAMP` | Audit waktu |

### Tabel `submission_items`
Setiap baris file dokumen yang di-upload dalam sebuah `document_submissions`.
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `UUID (PK)` | ID item dokumen |
| `submission_id` | `UUID (FK -> document_submissions.id)` | Induk submission |
| `document_type_id` | `UUID (FK -> document_types.id)` | Jenis dokumen yang dipilih crew |
| `file_url` / `storage_key` | `TEXT` | Lokasi file tersimpan |
| `original_filename` | `VARCHAR` | Nama file asli |
| `mime_type` | `VARCHAR` | `image/jpeg`, `image/png`, `application/pdf` |
| `file_size_bytes` | `INT` | Ukuran file |
| `revision_round` | `INT` | Putaran ke berapa (`1` = awal, `2+` = upload ulang) |
| `item_status` | `ENUM` | `UPLOADED`, `OCR_DONE`, `APPROVED`, `NEEDS_REUPLOAD`, `REPLACED` |
| `verifier_note` | `TEXT (Nullable)` | Alasan jika item ditandai butuh upload ulang |
| `ocr_result_json` | `JSONB (Nullable)` | Diisi oleh Step 4 |
| `authenticity_status` | `ENUM (Nullable)` | Diisi oleh Step 4 |
| `expiry_status` | `ENUM (Nullable)` | Diisi oleh Step 4 |
| `detected_doc_number` | `VARCHAR (Nullable)` | Hasil OCR/koreksi |
| `detected_issue_date` | `DATE (Nullable)` | Hasil OCR/koreksi |
| `detected_expiry_date` | `DATE (Nullable)` | Hasil OCR/koreksi |
| `detected_holder_name` | `VARCHAR (Nullable)` | Hasil OCR/koreksi |

---

## 4. Spesifikasi API & Storage Upload

1. **Storage Adapter (`StorageService`):**
   - Abstraksi `uploadFile(buffer, key, mimeType)` dan `getSignedUrl(key)`.
   - Di environment lokal bisa menyimpan ke folder aman atau MinIO lokal; di produksi langsung ke S3 / Cloudflare R2.
   - Batasi ekstensi hanya `.jpg`, `.jpeg`, `.png`, `.pdf` dan ukuran maksimal per file (misal `10 MB`).
2. **Public Upload Endpoints:**
   - `GET /api/public/portal/[tenantCode]` -> Mengembalikan branding tenant, daftar `ranks`, dan daftar `document_types` aktif.
   - `POST /api/public/portal/[tenantCode]/submit` -> Menerima `multipart/form-data` (data diri + array dokumen dan `document_type_id`), menyimpan file, membuat `document_submissions` + `submission_items`, mengembalikan `submission_code`, dan memicu **OCR Job (Step 4)**.
3. **Re-Upload Endpoints (Token-Based):**
   - `GET /api/public/reupload/[token]` -> Validasi token aktif & belum expired. Mengembalikan nama crew, catatan staff (`staff_request_note`), daftar item yang berstatus `NEEDS_REUPLOAD` beserta alasan per dokumen, serta opsi menambah dokumen baru yang sebelumnya kurang/belum ada.
   - `POST /api/public/reupload/[token]/submit` -> Upload file perbaikan/kekurangan (`revision_round + 1`), menandai item lama `REPLACED`, mengubah status submission kembali ke `PENDING_OCR` / `PENDING_REVIEW`, dan memicu ulang OCR Job (Step 4).

---

## 5. Spesifikasi UI & Pengalaman Crew (Mobile-First)

### A. Halaman Upload Awal (`/apply/[tenantCode]/upload`)
- Header menampilkan Logo & Nama Agensi Klien (White-Label).
- **Bagian 1 — Identitas Crew:**
  - `Nama Lengkap*`, `Nomor WhatsApp Aktif*`, `Email`, `Posisi / Rank*`.
  - Input opsional: `No. Passport` / `No. Buku Pelaut` (membantu jika crew sudah terdaftar dan sekadar setor dokumen baru).
- **Bagian 2 — Upload Dokumen (Dinamis):**
  - Crew klik **"+ Tambah Dokumen"** -> Pilih `Jenis Dokumen` (misal BST, Passport, MCU) -> Pilih/Foto file dari kamera HP atau galeri -> Tampil preview thumbnail & ukuran file.
  - Bisa meng-upload beberapa jenis dokumen sekaligus dalam 1 kali submit.
- **Bagian 3 — Halaman Sukses:**
  - Menampilkan Nomor Referensi (`SUB-202611-0042`) dan pesan: *"Berkas Anda berhasil dikirim dan sedang dalam proses verifikasi oleh tim kami."*

### B. Halaman Upload Ulang (`/reupload/[token]`)
- Menampilkan box peringatan jelas berisi **Pesan dari Staff** (misal: *"Mohon upload ulang foto BST yang lebih jelas dan tambahkan dokumen MCU terbaru."*).
- Setiap dokumen yang kurang atau ditolak tampil sebagai kartu khusus dengan tombol **"Upload File Pengganti"**.
- Juga tersedia tombol **"+ Upload Dokumen Tambahan"** jika staff meminta dokumen baru yang belum pernah diunggah sebelumnya.
- Setelah submit, status langsung kembali masuk antrean Verifikator.

---

## 6. Keamanan & Edge Cases
- Validasi MIME type menggunakan magic bytes file (bukan hanya ekstensi nama file) agar aman dari upload file berbahaya.
- Token `/reupload/[token]` menggunakan `crypto.randomBytes(32).toString('hex')` dengan masa berlaku (misal 7 hari, bisa di-generate ulang oleh staff).
- Rate limiting di endpoint public upload untuk mencegah spam.
- Nama file disimpan dengan UUID acak di storage, tidak mengekspose path internal.

---

## 7. Kriteria Selesai (Definition of Done)
- [ ] Crew bisa membuka link upload lewat HP, mengisi biodata singkat, mengunggah 3+ dokumen sekaligus, dan mendapat kode submission.
- [ ] File tersimpan aman dan tidak bisa diakses publik tanpa signed URL / otorisasi staff.
- [ ] Halaman `/reupload/[token]` mampu menampilkan kekurangan dokumen dan menerima file revisi dengan `revision_round` bertambah.

