# Step 9: One-Export Report Center & Customisasi Klien (White-Label Penuh)

## 1. Tujuan & Ruang Lingkup
Menyelesaikan dua fitur kunci agar platform bernilai tinggi dan benar-benar siap dijual kembali (*resellable*) sesuai permintaan masing-masing klien:
1. **Report-Report in One Export:** Satu pusat laporan di mana admin/manager dapat menyaring dan mengunduh seluruh jenis laporan operasional & regulasi ke Excel atau PDF dalam satu tempat.
2. **Customise Sesuai Permintaan Client:** Panel pengaturan fleksibel (White-Label Branding, Dynamic Custom Fields Builder, Konfigurasi Aturan Bisnis, dan Export Preset).

**Yang diselesaikan di Step 9:**
- Unified **One-Export Report Center** (5 laporan standar + Custom Column Report Builder).
- **Client Customization Panel** (Branding, Custom Fields pada Crew & Dokumen, Aturan Expiry & Sign-On Gate).
- **Demo Sandbox Seeder & Onboarding Wizard** untuk klien/reseller baru.

---

## 2. Prasyarat
- **Step 1–8** selesai (seluruh data Crew, Dokumen, Verifikasi, Expired, Assignment, dan Kontrak sudah tersedia).

---

## 3. Desain Database (Step 9)

### Tabel `report_presets`
Menyimpan konfigurasi laporan custom agar klien tidak perlu memilih ulang kolom tiap bulan.
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `UUID (PK)` | ID preset |
| `tenant_id` | `UUID (FK)` | Milik klien |
| `name` | `VARCHAR` | Misal `Laporan Bulanan Principal A` |
| `report_type` | `ENUM` | `CREW_LIST`, `EXPIRING_DOCS`, `SIGNON_READINESS`, `CONTRACTS_HISTORY`, `REGULATORY_PM59` |
| `selected_columns_json` | `JSONB` | Array kolom standar & `custom_data` yang dipilih klien |
| `default_filters_json` | `JSONB` | Filter default (misal principal tertentu, range hari) |
| `created_by_user_id` | `UUID` | Pembuat preset |

### Tabel `export_jobs`
Mencatat riwayat generate laporan (terutama untuk dataset besar) dan link download.
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `UUID (PK)` | ID job |
| `tenant_id` | `UUID (FK)` | Milik klien |
| `requested_by_user_id` | `UUID (FK)` | Pengunduh laporan |
| `report_type` | `ENUM` | Jenis laporan |
| `format` | `ENUM` | `XLSX`, `CSV`, `PDF` |
| `filters_json` | `JSONB` | Parameter filter saat export |
| `file_storage_key` | `TEXT (Nullable)` | Lokasi file hasil export |
| `status` | `ENUM` | `PROCESSING`, `READY`, `FAILED` |
| `created_at` | `TIMESTAMP` | Waktu request |

---

## 4. Rincian Modul 1: One-Export Report Center (`/reports`)

Satu halaman terpadu untuk mengunduh seluruh kebutuhan pelaporan manning agency:

1. **5 Jenis Laporan Bawaan:**
   - **Laporan Status & Daftar Crew:** Lengkap dengan Rank, Status (`Onboard`, `Standby`, `Assigned`), Kapal saat ini, Tanggal Sign-On/Off, dan No. HP.
   - **Laporan Monitoring Dokumen Expired:** Daftar dokumen yang sudah expired / akan expired dalam 30/60/90 hari beserta nomor sertifikat dan tanggal kedaluwarsa.
   - **Laporan Kesiapan Sign-On & Kekurangan Berkas:** Daftar crew yang akan berangkat beserta skor kelengkapan dan daftar dokumen kurang.
   - **Laporan Riwayat Kontrak & Penempatan:** Daftar nomor kontrak PKL/SEA terbit, gaji, durasi, kapal, dan status tanda tangan.
   - **Laporan Penempatan Bulanan / Format Regulasi (Contoh: PM 59 Ditjen Hubla):** Rekap penempatan pelaut dalam negeri/luar negeri dalam periode bulan berjalan dengan format tabel terstruktur yang bisa disesuaikan kolomnya.
2. **Custom Column Picker & Export Engine:**
   - Admin mencentang kolom apa saja yang ingin diekspor (termasuk **Custom Fields** milik klien dari Step 9 bagian B).
   - **Excel Builder (`ExcelJS`):** Menghasilkan `.xlsx` rapi dengan baris judul kop perusahaan, tanggal export, auto-width kolom, styling header warna brand klien, dan highlight warna merah/kuning untuk dokumen expired.
   - **PDF Builder:** Menghasilkan laporan PDF landscape/portrait lengkap dengan logo klien dan nomor halaman.
   - Bisa disimpan sebagai **Report Preset** untuk dipakai berulang dengan 1 klik.

---

## 5. Rincian Modul 2: Customise Sesuai Permintaan Client (`/settings/customization`)

Agar tim Anda bisa memenuhi permintaan unik tiap klien secara cepat (konfigurasi tanpa ubah kode inti):

1. **White-Label Branding & Domain:**
   - Upload Logo Utama & Logo Kop Surat PDF.
   - Pilih Warna Primer & Sekunder (langsung terapkan ke tombol, sidebar, dan header export).
   - Input Nama Aplikasi Klien & Pengaturan Custom Domain (`cms.namaklien.com`) beserta panduan CNAME.
2. **Dynamic Custom Fields Builder:**
   - Klien dapat menambah field tambahan pada 2 entitas:
     - **Profil Crew** (contoh: *Ukuran Wearpack/Sepatu*, *Agama*, *Golongan Darah*, *Nama Bank Rekening Gaji*).
     - **Dokumen Crew** (contoh: *Tempat Terbit Sertifikat*, *Catatan Penerbit*).
   - Tipe input yang didukung: `Text`, `Number`, `Date`, `Dropdown Options`, `Yes/No`.
   - Field baru otomatis muncul di Form Edit Crew (Step 6), Placeholder Kontrak (Step 8), dan Pilihan Kolom Export (Step 9)!
3. **Rule & Policy Tuning:**
   - Ubah batas hari `Warning` (misal 90 -> 120 hari) & `Critical` (misal 30 -> 45 hari).
   - Toggle `Strict Sign-On Gate` (`Aktif` vs `Peringatan Saja`).
   - Pengaturan format penomoran otomatis (`Crew Code` & `Contract Number`).
4. **Tenant Onboarding & Demo Sandbox Wizard (Untuk Tim Anda / Reseller):**
   - Halaman khusus `SUPERADMIN` untuk membuat akun klien baru dalam 1 menit: isi nama klien, pilih warna/logo, centang apakah ingin memuat data master STCW standar & data contoh (*dummy crew*), lalu sistem otomatis menghasilkan kredensial login admin klien dan link portal upload awal crew.

---

## 6. Kriteria Selesai (Definition of Done)
- [ ] Dari halaman `/reports`, user dapat memfilter periode/principal/rank dan mengunduh 5 jenis laporan dalam format `.xlsx` maupun `.pdf` dengan kop logo klien.
- [ ] Custom fields yang ditambahkan di `/settings/customization` langsung muncul di form profil crew, tersedia sebagai variabel template kontrak, dan bisa dipilih saat export Excel.
- [ ] Superadmin dapat membuat tenant klien baru dengan tema white-label berbeda dalam hitungan menit dan langsung memiliki master data siap pakai.
- [ ] Seluruh Step 1 sampai Step 9 terhubung mulus dari **Upload Awal Crew -> Verifikator -> Master Crew -> Monitoring Expired -> Sign-On Gate -> Kontrak Otomatis -> One-Export & Customisasi**.

