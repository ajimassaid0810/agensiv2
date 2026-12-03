# Step 4: Engine OCR Optimal (JS Stack), Auto-Check Keaslian, Monitor Expired & Auto-Match Crew

## 1. Tujuan & Ruang Lingkup
Memproses setiap file dokumen yang masuk dari Step 3 secara otomatis menggunakan **pipeline OCR JavaScript yang dioptimalkan khusus untuk dokumen pelaut Indonesia & internasional** (Passport MRZ, Buku Pelaut, BST, COC/COP, MCU, Visa) agar hasil bacaan cepat, hemat biaya API, dan akurasi tinggi saat tampil di meja Verifikator (Step 5).

**Yang diselesaikan di Step 4:**
- **Optimal Multi-Stage OCR Pipeline (`JS`):** Digital PDF text bypass -> Image Pre-processing (`sharp`) -> QR & Passport MRZ parser -> Hybrid OCR (`Vision LLM / Cloud OCR` + fallback `tesseract.js`) -> Maritime Field Parser -> SHA-256 Deduplication Cache.
- **Authenticity Auto-Check Engine:** Validasi pola/aturan, pembaca QR code, dan log verifikasi portal resmi.
- **Expiry Status Calculator:** Perhitungan otomatis status masa berlaku.
- **Auto-Matcher Engine:** Mencari kandidat kecocokan terhadap database Master Crew yang sudah ada.

---

## 2. Prasyarat
- **Step 3** selesai (`document_submissions` & `submission_items` sudah menerima file).
- Package JS inti untuk OCR & gambar: `sharp`, `pdf-parse` / `pdfjs-dist`, `tesseract.js`, `jsqr`, `mrz`.
- Queue worker (`BullMQ` di produksi, atau async in-process queue dengan concurrency limit di dev lokal).

---

## 3. Arsitektur Pipeline OCR Optimal (Multi-Stage)

```mermaid
flowchart TD
    In["File Masuk (PDF / JPG / PNG)"] --> Hash["1. Hitung SHA-256 Hash (Cache Check)"]
    Hash -->|"Pernah Diproses"| Reuse["Pakai Hasil OCR Cache (0ms & Biaya 0)"]
    Hash -->|"File Baru"| Kind{"2. Cek Tipe File"}

    Kind -->|"PDF Digital (Text-Selectable)"| PdfText["Ekstrak Teks Langsung (pdf-parse) -> Akurasi 100%"]
    Kind -->|"Foto / Scan PDF"| Prep["3. Pre-Processing Gambar (sharp): Auto-Rotate EXIF, Resize >= 1600px, Grayscale, Sharpen, Normalize"]

    Prep --> QR["4a. Scan QR Code (jsqr) -> Ambil URL Verifikasi"]
    Prep --> MRZ["4b. Cek Zona MRZ Passport/Seaman Book (mrz) -> Nama, No Doc, Expiry"]
    Prep --> Engine{"5. Pilih Engine OCR"}

    Engine -->|"Mode Akurasi Tinggi (API Key Ada)"| Vision["Vision AI / Cloud Vision Adapter -> JSON Terstruktur"]
    Engine -->|"Mode Lokal / Hemat Biaya"| Tess["Tesseract.js (eng + ind) + Maritime Regex Parser"]

    PdfText --> Merge["6. Gabung & Normalisasi Field + Hitung Confidence Score"]
    MRZ --> Merge
    Vision --> Merge
    Tess --> Merge

    Merge --> Exp["7. Hitung Expiry Status"]
    Merge --> Match["8. Auto-Match Master Crew"]
    QR --> Auth["9. Authenticity Check & Audit Log"]
```

---

## 4. Strategi Optimasi OCR Khusus Dokumen Maritim (Pure JS)

### 4.1. Tahap Hemat Biaya & Kecepatan Maksimal
1. **SHA-256 Content Deduplication:** Sebelum menjalankan OCR, hitung hash file. Jika file identik sudah pernah di-OCR, langsung salin hasil JSON dari `ocr_cache` (hemat waktu & kuota API).
2. **Digital PDF Fast-Path (`pdf-parse` / `pdfjs-dist`):** Banyak e-certificate pelaut masa kini berbentuk PDF digital asli (bukan scan). Sistem cek apakah PDF mengandung teks > 80 karakter yang terbaca. Jika ya, langsung parse teksnya tanpa render gambar & tanpa panggil OCR berbayar (akurasi 100%, waktu < 50ms).
3. **Image Pre-Processing dengan `sharp`:** Foto sertifikat dari HP pelaut sering miring, gelap, atau terlalu besar/kecil. `sharp` otomatis melakukan:
   - `.rotate()` (auto-orientasi EXIF).
   - Resize proporsional ke lebar optimal `1600px–2200px` (cukup tajam untuk OCR tanpa membebani payload).
   - `.grayscale().normalize().sharpen()` khusus untuk salinan yang dikirim ke `tesseract.js` agar kontras teks meningkat drastis.
4. **MRZ (Machine Readable Zone) Parser (`mrz`):** Khusus dokumen `PASSPORT` atau `SEAMAN_BOOK`, jika teks OCR/bawah halaman mengandung 2 baris kode MRZ (`P<IDN...`), parser MRZ langsung mengekstrak `Nomor Passport`, `Nama`, `Tanggal Lahir`, `Kebangsaan`, dan `Tanggal Expired` beserta **validasi check-digit matematis** (mendekati 100% akurat).

### 4.2. Hybrid OCR Adapter (`src/lib/ocr/`)
- **`VisionStructuredAdapter` (Prioritas 1 saat API Key tersedia):** Mengirim gambar yang sudah di-resize ke Vision model (Gemini Vision / OpenAI Vision / Google Cloud Vision) dengan prompt skema JSON ketat khusus sertifikat maritim Indonesia & STCW. Hasil langsung terstruktur rapi meski layout sertifikat berbeda-beda antar lembaga diklat/negara.
- **`TesseractMaritimeAdapter` (Prioritas 2 / Fallback Lokal Gratis):** Menggunakan `tesseract.js` worker pool (`eng+ind`) yang disimpan *warm* di memori agar tidak reload traineddata setiap upload, dipadukan dengan **Maritime Regex & Date Normalizer**.
- **Maritime Date & Field Normalizer (`src/lib/ocr/parser.js`):**
  - Mengenali format tanggal campur ID/EN: `14 AUG 2029`, `14 AGU 2029`, `14/08/2029`, `2029-08-14`, `14 Agustus 2029`.
  - Membedakan `Date of Issue` vs `Date of Expiry` vs `Date of Birth` berdasarkan kata kunci sekitar (`Valid until`, `Berlaku s/d`, `Expiry`, `Issued on`, `Dikeluarkan`).
  - Mengenali pola nomor sertifikat Kemenhub/STCW, nomor Buku Pelaut, dan nomor Passport RI.
- **Quality & Blur Warning:** Jika `confidence_score < 0.45` atau teks terlalu sedikit, item ditandai warning `"Gambar Kurang Jelas — Pertimbangkan Minta Upload Ulang"` di layar Verifikator.

### 4.3. Authenticity Auto-Check Engine (`src/lib/ocr/authenticity.js`)
Menjalankan pemeriksaan berlapis dan mencatat hasilnya ke `submission_items.authenticity_status` serta `document_verifications`:
1. **Format & Logic Check:**
   - Cek `issue_date <= today` dan `issue_date < expiry_date`.
   - Cek pola nomor dokumen sesuai jenisnya.
   - Cek kemiripan `detected_holder_name` terhadap `applicant_name` (fuzzy matching).
2. **QR Code Scanner (`jsqr`):**
   - Scan gambar/halaman pertama PDF yang sudah di-rasterize; jika terdapat QR verifikasi e-certificate, simpan URL/payload ke `qr_payload`.
3. **Authorized Portal Verification Adapter:**
   - Jika suatu jenis dokumen memiliki API verifikasi resmi yang diizinkan, sistem menembak endpoint tersebut dan menyimpan payload hasil + timestamp.
   - Jika portal eksternal tidak menyediakan API atau dilindungi CAPTCHA/anti-bot, sistem menandai `NEEDS_PORTAL_CHECK` dan menyediakan tautan `verification_portal_url` (dari Step 2) di layar Verifikator untuk pengecekan berbantu yang patuh aturan.

### 4.4. Expiry Monitor Calculator & Auto-Matcher Crew
- **Expiry Calculator (`src/lib/expiry.js`):** Menghitung `NO_EXPIRY`, `EXPIRED`, `CRITICAL`, `WARNING`, `SAFE` memakai `expiry_warning_days` & `expiry_critical_days` tenant.
- **Auto-Matcher Crew (`src/lib/crew-matcher.js`):** Mencocokkan pengirim ke `crew_profiles` berdasarkan `passport_no` / `seaman_book_no` (100%), `phone` / `email` (90%), dan fuzzy nama (60–80%) untuk memberi saran otomatis ke Verifikator.

---

## 5. Penambahan Desain Database (Step 4)

### Tabel `ocr_cache`
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `file_sha256` | `VARCHAR (PK)` | Hash unik konten file |
| `engine_used` | `VARCHAR` | `PDF_TEXT`, `VISION_AI`, `TESSERACT_MRZ` |
| `extracted_json` | `JSONB` | Hasil ekstraksi field terstruktur |
| `confidence_score` | `FLOAT` | Skor keyakinan `0.00 - 1.00` |
| `created_at` | `TIMESTAMP` | Waktu cache dibuat |

### Tabel `document_verifications`
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `UUID (PK)` | ID log verifikasi |
| `tenant_id` | `UUID (FK)` | Konteks tenant |
| `submission_item_id` | `UUID (Nullable, FK)` | Jika dicek saat masih di antrean submission |
| `crew_document_id` | `UUID (Nullable, FK)` | Setelah dokumen resmi masuk ke Crew (Step 5/6) |
| `method` | `ENUM` | `AUTO_FORMAT_QR`, `OFFICIAL_API`, `MANUAL_PORTAL_CHECK` |
| `status` | `ENUM` | `VALID`, `SUSPECT_MISMATCH`, `EXPIRED_DOC`, `NEEDS_MANUAL_CHECK`, `REJECTED` |
| `qr_payload` | `TEXT (Nullable)` | Isi QR code jika terbaca |
| `notes` | `TEXT (Nullable)` | Catatan hasil cek |
| `checked_by_user_id` | `UUID (Nullable)` | Null jika otomatis sistem; berisi ID user jika manual |
| `checked_at` | `TIMESTAMP` | Waktu pengecekan |

---

## 6. Kriteria Selesai (Definition of Done)
- [ ] PDF e-certificate digital langsung terekstrak via fast-path text tanpa biaya OCR.
- [ ] Foto/scan dokumen diproses oleh `sharp` + hybrid OCR (`Vision` / `Tesseract + MRZ`) dan mengisi `detected_doc_number`, `detected_issue_date`, `detected_expiry_date`, `detected_holder_name`.
- [ ] Upload file yang sama untuk kedua kalinya memakai cache SHA-256 secara instan.
- [ ] QR Code pada sertifikat otomatis terbaca payload-nya dan status expired terhitung otomatis.
- [ ] Auto-Matcher mengisi `matched_crew_id` bila pelaut sudah ada di Master Crew.
