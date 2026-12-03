# Analisa Software & Business Analyst: Alur Multi-Partner Agensi & Kemudahan User Flow

Dokumen ini menganalisis alur kerja aplikasi saat ini (Step 1–8) dari sudut pandang **Business Analyst (BA)** dan **Software Architect** khusus untuk kebutuhan nyata **Manning Agency** di mana:
1. Satu agensi menangani banyak **Business Partner / Principal** (*Shipowner*).
2. Setiap user/staff di dalam agensi dapat ditugaskan untuk menangani **1 atau lebih Business Partner** (atau seluruh partner untuk level Admin/Direksi).
3. **Setelah login, user langsung melihat daftar Business Partner yang di-handle terlebih dahulu**, memilih partner (atau mode lintas partner), barulah masuk untuk mengelola crew, dokumen, sign-on, kontrak, dan laporan partner tersebut.

---

## 1. Analisa Kritis Kondisi Saat Ini vs Kebutuhan Bisnis

| Aspek | Kondisi Sekarang (Step 1–8) | Masalah di Lapangan (Manning Agency) | Solusi Arsitektur & UX Baru |
| :--- | :--- | :--- | :--- |
| **Halaman Pertama Setelah Login** | Langsung masuk ke Dashboard umum (`/`) berisi statistik user/RBAC & audit log. | Staff operasional tidak langsung melihat klien/partner yang mereka pegang. Data semua partner tercampur dalam satu daftar. | **Login -> Partner Hub (`/partners`)** menampilkan **seluruh Business Partner milik agensi**, namun **hanya Partner yang menjadi akses user yang bertanda aktif & bisa diklik**; partner lain tampil bertanda terkunci (`🔒`). |
| **Hak Akses Multi-Partner per User** | User hanya terikat ke `tenant_id` (perusahaan agensi), belum ada batasan per Principal/Partner. | PIC Partner A bisa melihat atau salah memproses kapal/kontrak milik Partner B; padahal 1 staff bisa saja hanya pegang 2 dari 5 partner agensi. | Tambah tabel **`user_partner_access`** (Many-to-Many User <-> Principal) + mode `ALL_PARTNERS` vs `SELECTED_PARTNERS` di menu `/settings/users`. |
| **Kepemilikan Data Crew** | `crew_profiles` bersifat flat per agensi tanpa relasi partner. | Jika 1 partner minta data crew miliknya saja, staff harus filter manual. Sebaliknya jika di-lock keras 1 partner, crew yang sudah *Sign-Off* sulit dipindah ke partner lain. | **Model Hybrid (`primaryPrincipalId` + `crew_partner_links` + `poolVisibility`):** Crew terkait ke partner aktif/riwayat penempatannya, dengan opsi *Shared Standby Pool* agensi. |
| **Konteks Kerja Lintas Modul** | Di Master Matrix, Kapal, Sign-On, dan Kontrak, user harus memilih ulang Principal di banyak layar. | Memperlambat kerja harian dan berisiko salah pilih principal saat membuat jadwal sign-on atau kontrak. | **Active Partner Context (`cms_active_partner_id`):** Setelah klik Partner di awal, seluruh modul otomatis terfilter ke Partner itu + ada **Partner Switcher 1-klik** di Topbar. |
| **Navigasi & Dashboard Operasional** | Menu disusun mengikuti urutan step teknis; kartu dashboard hanya tautan menu. | Staff harian butuh tahu *"Apa yang harus dikerjakan hari ini?"* (berkas masuk, dokumen expired, crew mau berangkat). | **Daily Action Board** di dashboard partner & pengelompokan sidebar berdasarkan alur kerja nyata (Operasional, Setup, Admin). |

---

## 2. Alur User Baru (Post-Login Partner-First Flow)

```mermaid
flowchart TD
    Login["1. User Login (/login)"] --> Hub["2. Layar Partner Hub (/partners): Tampil SEMUA Business Partner Agensi"]

    Hub --> CardAllowed["Kartu Partner dengan Akses (Badge: Akses Anda) -> Bisa Diklik"]
    Hub --> CardLocked["Kartu Partner Tanpa Akses (Badge: Terkunci / Gembok) -> Tidak Bisa Diklik"]

    CardAllowed -->|"Klik Partner A"| SetCtx["Set Active Partner = Partner A (Validasi DB + Cookie)"]
    Hub -->|"Klik Mode Lintas Partner (Khusus User Multi-Partner / Admin)"| SetAll["Set Active Partner = ALL_MY_PARTNERS"]

    SetCtx --> Workspace["3. Masuk Workspace Partner A -> Handle Crew, Dokumen, Sign-On, Kontrak, Report"]
    SetAll --> Workspace

    Workspace -->|"Klik Partner Switcher di Topbar"| Switch["Pindah Cepat ke Partner B Lainnya yang Punya Akses"]
```

### Aturan Tampilan & Keamanan di Partner Hub (`/partners`):
1. **Semua Business Partner Agensi Tampil Penuh (`Full Roster`):** Setelah login, user langsung melihat daftar lengkap seluruh Business Partner milik agensi.
2. **Penandaan & Hak Klik Jelas (`Unlocked` vs `Locked`):**
   - **Partner yang Di-handle User (`hasAccess = true`):** Kartu tampil terang dengan badge **`✓ Akses Anda`**, menampilkan KPI operasional real-time (*Kapal Aktif, Crew Onboard/Standby, Antrean Verifikasi, Alert Expired*), dan **bisa diklik** untuk masuk ke Workspace Partner tersebut.
   - **Partner yang Bukan Akses User (`hasAccess = false`):** Kartu tetap tampil dengan gaya redup (*muted*) dan badge **`🔒 Terkunci (Bukan Akses Anda)`**, **tidak bisa diklik** (*disabled*), serta hanya menampilkan identitas umum (Nama Partner & Negara — **data sensitif crew, kontrak, dan alert partner lain tidak dikirim dari API**).
   - **Proteksi Backend:** Jika ada percobaan memanggil `POST /api/partners/select` ke partner tanpa akses, backend menolak dengan `403 Forbidden`.
3. **Bebas Salah Input Principal & Switcher 1-Klik:** Saat sudah masuk ke workspace *PT Nusantara Shipping*, halaman Kapal, Document Matrix, Rencana Sign-On, dan Generator Kontrak otomatis fokus ke partner tersebut. Di Topbar tersedia dropdown **"Partner Aktif"** (hanya berisi partner yang bisa diakses user) untuk pindah cepat tanpa logout.

---

## 3. Aturan Bisnis Penting: Relasi Crew <-> Business Partner

Sebagai Business Analyst maritim, ada satu titik krusial yang harus dirancang tepat agar tidak menjadi hambatan operasional di kemudian hari: **Bagaimana status Crew yang di-handle beberapa partner atau saat baru daftar?**

Rekomendasi model **Hybrid Partner Allocation**:
1. **Penandaan Partner pada Crew (`crew_partner_links` & `poolVisibility`):**
   - Setiap Crew tetap berada di database agensi (`tenant_id`), dan memiliki relasi ke satu atau lebih Business Partner (`crew_partner_links`: tipe `PRIMARY` / `ASSIGNED` / `EX_CREW`).
   - Kolom `poolVisibility` pada `crew_profiles`:
     - `PARTNER_DEDICATED`: Crew hanya terlihat oleh user yang memegang Partner terkait.
     - `AGENCY_SHARED_POOL`: Crew berstatus `STANDBY` dan boleh dilihat/direkrut oleh PIC Partner lain di agensi yang sama.
2. **Alur Masuk Crew dari Portal Upload Awal (Step 3 & 5):**
   - **Portal Umum Agensi (`/apply/kuantum/upload`):** Submission masuk sebagai *Unassigned Partner* (`targetPrincipalId = null`). Verifikator dengan izin `verification:view_unassigned` bisa memprosesnya, lalu saat klik **Buat Crew Baru** / **Assign**, Verifikator memilih **Alokasikan ke Partner** (otomatis terisi `activePartnerId` jika Verifikator sedang di dalam workspace sebuah Partner!).
   - **Portal Khusus Partner (`/apply/kuantum/upload?partner=nusantara`):** Submission otomatis ter-tag `targetPrincipalId` sehingga langsung muncul di antrean PIC Partner tersebut!
3. **Riwayat Lintas Partner Aman:**
   - Jika suatu saat Crew A pindah dari *Partner A* ke *Partner B*, data kontrak dan riwayat layar lama di Partner A tetap tersimpan rapi untuk audit Partner A, sementara penempatan baru dikelola oleh Partner B.

---

## 4. Rekomendasi Perbaikan Kemudahan Flow (UX Ergonomics)

Selain perubahan Multi-Partner, berikut 5 penyederhanaan flow agar software sangat nyaman dipakai staff non-teknis:

1. **Dashboard Berbasis "Action Queue" (Di Dalam Workspace Partner):**
   - Tampilkan 3 kotak prioritas di paling atas:
     - **Perlu Verifikasi:** `N berkas baru masuk` -> klik langsung ke `/verifications`.
     - **Siap Berangkat Terganjal Dokumen:** `N jadwal sign-on <100%` -> klik langsung ke `/assignments?readiness=INCOMPLETE`.
     - **Sertifikat Onboard Kritis:** `N dokumen <= 30 hari` -> klik langsung ke `/monitoring/expiry?filter=CRITICAL_30`.
2. **Jalur Cepat Antar Step (1-Click Handoff):**
   - Dari modal sukses **"Buat Crew Baru"** di Step 5 -> beri 2 tombol langsung: *"Buka Profil Crew 360°"* dan *"Langsung Jadwalkan Sign-On"*.
   - Dari **Profil Crew 360°** -> tambahkan tombol **"Jadwalkan Sign-On"** yang langsung membuka form Sign-On dengan Crew & Rank sudah terisi otomatis.
   - Dari **Detail Assignment (Step 7)** -> saat semua checklist hijau, banner langsung mengarahkan ke form **Generate Kontrak PKL/SEA (Step 8)** di halaman yang sama.
3. **Sidebar Dikelompokkan Berdasarkan Alur Kerja Harian:**
   - *Utama:* **Partner Hub** (`/partners`), **Dashboard Aksi** (`/`)
   - *Operasional Crew:* **Antrean Verifikasi**, **Master Crew**, **Monitor Expired**, **Sign-On & Kontrak**
   - *Laporan:* **One-Export Report** (Step 9)
   - *Setup Partner & Master:* **Kapal & Principal**, **Jenis Dokumen & Rank**, **Document Matrix**, **Template Kontrak**
   - *Administrasi Agensi:* **Role & RBAC**, **User & Akses Partner**, **Branding & Kustomisasi**
4. **Pengaturan Akses Partner di Admin (`/settings/users`):**
   - Saat Admin menambah atau mengedit User:
     - Pilih **Role RBAC** (Verifikator, Staff Crewing, Manager, atau Role Custom).
     - Pilih **Cakupan Business Partner**:
       - `(•) Semua Business Partner (Akses Penuh Agensi)`
       - `( ) Partner Tertentu` -> centang 1 atau lebih Principal (misal: `[x] PT Nusantara Shipping`, `[x] Pacific Tanker`, `[ ] Ocean Bulk`).
5. **Pengaturan Kebijakan Agensi (`/settings/branding` / Step 9):**
   - Toggle **"Izinkan Staff Lihat Crew Standby Lintas Partner (Shared Pool)"** (`true`/`false`), sehingga agensi bisa memilih isolasi ketat antar partner atau berbagi kandidat standby.

---

## 5. Rencana Implementasi Teknis (Upgrade Multi-Partner & UX Flow)

Agar rapi dan aman tanpa merusak fitur Step 1–8 yang sudah ada, implementasi dipecah menjadi **4 Fase Terurut**:

### Fase A: Skema Database & Permission Baru
1. Update `prisma/schema.prisma`:
   - Tambah `partnerAccessMode` (`ALL_PARTNERS` | `SELECTED_PARTNERS`) pada `User`.
   - Tambah model `UserPartnerAccess` (`userId`, `principalId`, unique pair).
   - Tambah `poolVisibility` (`PARTNER_DEDICATED` | `AGENCY_POOL`) pada `CrewProfile` + model `CrewPartnerLink` (`crewId`, `principalId`, `relationshipType`: `PRIMARY` | `ASSIGNED` | `HISTORY`).
   - Tambah `targetPrincipalId` (nullable FK -> `Principal`) pada `DocumentSubmission`.
   - Tambah `sharedCrewPoolEnabled` (`Boolean @default(true)`) pada `TenantSetting`.
2. Update `prisma/permissions-catalog.json`:
   - Tambah izin: `partner:view_all`, `partner:manage`, `crew:view_shared_pool`, `verification:view_unassigned`.
3. Update `prisma/seed.js`:
   - Seed 2–3 contoh Business Partner pada tenant `kuantum` (misal *PT Nusantara Shipping Lines* & *Pacific Maritime Ltd*) dengan masing-masing kapal, crew, dan contoh user yang hanya memegang 1–2 partner agar bisa langsung diuji!

### Fase B: Session, Partner Scope Guard & API Scoping
1. Update `src/lib/auth.js`:
   - `getSession()` memuat `allowedPrincipalIds` (`"ALL"` atau array `principalId`), `activePartnerId` (dari cookie `cms_active_partner_id` yang divalidasi ketat terhadap `allowedPrincipalIds` — anti-spoofing!), dan `activePartner` object.
2. Buat `src/lib/partner-scope.js`:
   - Helper terpusat untuk memfilter query Prisma berdasarkan `activePartnerId` & `allowedPrincipalIds` pada:
     - `Principals & Vessels` (`/api/master/principals`, `/api/master/vessels`)
     - `Document Matrix` & `Contract Templates`
     - `Document Submissions` (`/api/verifications/...`)
     - `Crew Profiles` & `Expiry Monitor` (`/api/crews/...`, `/api/monitoring/...`)
     - `Assignments & Contracts` (`/api/assignments/...`)
3. Buat API `POST /api/partners/select` (menolak dengan `403` jika user tidak punya akses ke partner target) & `GET /api/partners/summary` (mengembalikan **semua partner aktif agensi**, menandai `hasAccess: true/false`, dan hanya menyertakan detail KPI operasional untuk partner dengan `hasAccess: true`).
4. Update `/api/settings/users` & `/api/settings/users/[id]` agar Admin bisa menyimpan `partnerAccessMode` dan `partnerIds[]`.

### Fase C: Partner Hub UI, Switcher & Daily Action Board
1. Buat halaman **`/partners` (Business Partner Hub)**:
   - Menampilkan grid **seluruh Business Partner milik agensi**, dengan filter cepat tab `Semua Partner Agensi` vs `Akses Saya`.
   - Kartu **`✓ Akses Anda`**: interaktif (hover/klik) menampilkan KPI operasional (Kapal, Crew Onboard/Standby, Alert Expired, Pending Review, Sign-On Minggu Ini) -> klik untuk masuk ke Workspace Partner.
   - Kartu **`🔒 Terkunci`**: tampil redup/disabled dengan ikon gembok & keterangan *"Bukan akses Anda"* sehingga tidak dapat diklik, dan tidak membocorkan metrik crew sensitif.
   - Tombol **"Mode Semua Partner Saya"** (jika user punya akses >1 partner atau `ALL_PARTNERS`).
2. Update alur post-login (`/login` -> `/partners`, sehingga semua user selalu disambut halaman Business Partner agensi terlebih dahulu sebelum masuk mengelola crew).
3. Update **`DashboardShell.jsx`**:
   - Tambah **Partner Switcher Dropdown** di Topbar + link cepat **"Partner Hub"** di paling atas Sidebar.
   - Rapikan kelompok menu Sidebar sesuai alur kerja operasional harian.
4. Upgrade **`/` (Dashboard Workspace Partner)** menjadi **Daily Action Board** yang menampilkan angka actionable (terfilter ke Partner aktif!) beserta tautan cepat antar proses.

### Fase D: Penyesuaian Form Admin, Portal Upload & Step 9 Integration
1. Update **`/settings/users` (`UsersManagerClient.jsx`)**:
   - Tambah pilihan `Akses Semua Partner` vs checklist multi-select `Pilih Business Partner` saat membuat/mengedit user.
2. Update **Portal Upload (`/apply/[tenantCode]/upload`) & Verifikator (`/verifications/[id]`)**:
   - Dukung parameter `?partner=id_atau_nama` dan dropdown pemilihan alokasi Partner saat Verifikator klik **Buat Crew Baru** / **Assign**.
3. Pastikan **Step 9 (One-Export Report Center & Customisasi)** langsung mendukung filter/export **per Business Partner aktif** maupun **Rekap Lintas Partner**.

---

## 6. Keputusan Bisnis yang Perlu Dikonfirmasi Sebelum Eksekusi

Mohon konfirmasi 2 preferensi alur berikut agar implementasinya 100% sesuai cara kerja agensi Anda:
1. **Visibilitas Crew Standby Antar Partner:** Jika Crew berstatus `STANDBY` di agensi (belum terikat kapal aktif), apakah staff Partner A **boleh melihat** crew standby milik Partner B / Pool Agensi untuk direkrut (*Shared Pool*, bisa di-toggle Admin), atau **harus terisolasi ketat** per Partner?
2. **Urutan Eksekusi:** Apakah kita **langsung mengerjakan Upgrade Multi-Partner & UX Flow (Fase A–D)** ini sekarang terlebih dahulu sebelum masuk ke **Step 9 (One-Export & Customisasi)** agar laporan & customisasi di Step 9 langsung terintegrasi dengan fitur Multi-Partner?

