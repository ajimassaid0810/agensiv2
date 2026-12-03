# Step 1: Pondasi Project, Multi-Tenant, Autentikasi & Dynamic RBAC

## 1. Tujuan & Ruang Lingkup
Membangun fondasi aplikasi **CMS 1 Pintu** yang siap dipakai oleh banyak perusahaan (*multi-tenant*) dengan dukungan *white-label* (logo, warna, nama agensi, domain/slug masing-masing klien) serta **Dynamic RBAC yang bisa diatur langsung oleh Admin dari UI** (membuat role custom, mengatur centang izin per modul/aksi, dan meng-assign role ke user).

**Yang diselesaikan di Step 1:**
- Inisialisasi struktur project web fullstack **100% JavaScript** (`Next.js App Router` + `JavaScript (.js/.jsx)` + `Tailwind CSS` + `Prisma ORM`).
- Skema database inti untuk `Tenant`, `TenantSetting`, `Role`, `Permission`, `RolePermission`, `User`, dan `AuditLog`.
- Sistem autentikasi (Login, Logout, Session/JWT dengan `jose` + `bcryptjs`) dan **Dynamic Permission-Based RBAC**.
- Halaman Admin **Pengaturan Role & Hak Akses (`/settings/roles`)** + **Manajemen User (`/settings/users`)**.
- Kerangka layout utama CMS (Sidebar dinamis mengikuti permission user, Header dengan branding tenant).

---

## 2. Prasyarat
- Node.js LTS (>= 20), package manager (`pnpm` atau `npm`), dan database (`SQLite` untuk dev lokal cepat atau `PostgreSQL` untuk staging/produksi).
- Variabel environment dasar (`.env`): `DATABASE_URL`, `AUTH_SECRET`, `APP_BASE_URL`.

---

## 3. Desain Database (Step 1)

### Tabel `tenants`
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `UUID / CUID (PK)` | ID unik klien/agensi |
| `code` | `VARCHAR (Unique)` | Kode singkat klien (misal `kuantum`, `ocean-crew`) |
| `name` | `VARCHAR` | Nama perusahaan/agensi |
| `custom_domain` | `VARCHAR (Nullable, Unique)` | Domain white-label klien (misal `cms.klien.com`) |
| `is_active` | `BOOLEAN` | Status aktif/nonaktif langganan klien |
| `created_at`, `updated_at` | `TIMESTAMP` | Audit waktu |

### Tabel `tenant_settings`
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `UUID (PK)` | ID setting |
| `tenant_id` | `UUID (FK -> tenants.id, Unique)` | Relasi 1-to-1 ke tenant |
| `logo_url` | `TEXT (Nullable)` | URL logo di header & kop PDF |
| `primary_color` | `VARCHAR` | Hex color utama tema UI (default `#0F4C81`) |
| `secondary_color` | `VARCHAR` | Hex color aksen tema UI |
| `expiry_warning_days` | `INT` | Default `90` (batas status warning) |
| `expiry_critical_days` | `INT` | Default `30` (batas status critical) |
| `strict_signon_gate` | `BOOLEAN` | Default `true` (blokir sign-on jika doc kurang) |
| `custom_fields_schema` | `JSONB` | Definisi field tambahan (dipakai lebih lanjut di Step 9) |

### Tabel `roles` (Dinamis per Tenant)
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `UUID (PK)` | ID role |
| `tenant_id` | `UUID (FK -> tenants.id)` | Milik tenant tertentu (isolasi per klien) |
| `code` | `VARCHAR` | Kode unik per tenant (misal `CLIENT_ADMIN`, `VERIFICATOR`, `DOC_OFFICER`) |
| `name` | `VARCHAR` | Nama tampilan (misal `Verifikator Dokumen`, `Staff Rekrutmen`) |
| `description` | `TEXT (Nullable)` | Penjelasan tugas role |
| `is_system` | `BOOLEAN` | `true` untuk role bawaan inti (`CLIENT_ADMIN`) agar tidak terhapus |
| `is_active` | `BOOLEAN` | Status aktif role |
| `created_at`, `updated_at` | `TIMESTAMP` | Audit waktu |

### Tabel `permissions` (Katalog Hak Akses Granular)
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `UUID (PK)` | ID permission |
| `key` | `VARCHAR (Unique)` | Format `modul:aksi` (misal `verification:create_crew`) |
| `module` | `VARCHAR` | Pengelompokan di UI Admin (misal `Verifikasi`, `Crew`, `Sign-On`, `Kontrak`) |
| `label` | `VARCHAR` | Nama izin di UI (misal `Buat Crew Baru dari Antrean`) |
| `description` | `TEXT (Nullable)` | Penjelasan dampak izin |
| `sort_order` | `INT` | Urutan tampilan di matrix checkbox |

### Tabel `role_permissions` (Relasi Role <-> Permission)
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `role_id` | `UUID (FK -> roles.id)` | Composite PK |
| `permission_id` | `UUID (FK -> permissions.id)` | Composite PK |

### Tabel `users`
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `UUID (PK)` | ID user |
| `tenant_id` | `UUID (FK -> tenants.id, Nullable)` | Null hanya untuk `is_platform_superadmin = true` |
| `role_id` | `UUID (FK -> roles.id, Nullable)` | Role aktif user di tenant (mengacu ke tabel `roles`) |
| `is_platform_superadmin` | `BOOLEAN` | `true` hanya untuk pengelola utama seluruh platform |
| `full_name` | `VARCHAR` | Nama lengkap user |
| `email` | `VARCHAR (Unique)` | Email login |
| `password_hash` | `TEXT` | Hash bcrypt/argon2 |
| `is_active` | `BOOLEAN` | Aktif/suspended |
| `last_login_at` | `TIMESTAMP` | Waktu login terakhir |

### Tabel `audit_logs`
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `UUID (PK)` | ID log |
| `tenant_id` | `UUID (Nullable)` | Konteks tenant |
| `actor_user_id` | `UUID (Nullable)` | User pelaku aksi |
| `action` | `VARCHAR` | Contoh: `LOGIN`, `ROLE_CREATED`, `ROLE_PERMISSIONS_UPDATED`, `USER_ROLE_CHANGED` |
| `entity_type` | `VARCHAR` | Nama entitas terdampak |
| `entity_id` | `UUID` | ID entitas terdampak |
| `metadata_json` | `JSONB` | Detail perubahan before/after (termasuk diff permission) |
| `created_at` | `TIMESTAMP` | Waktu kejadian |

---

## 4. Katalog Permission Bawaan (Siap Diatur Admin untuk Step 1–9)

Seed awal langsung mengisi katalog `permissions` berikut agar Admin tinggal centang di UI:

| Modul | Permission Keys |
| :--- | :--- |
| **Dashboard & Monitoring** | `dashboard:view`, `expiry:view`, `expiry:acknowledge` |
| **Antrean Verifikasi (Step 5)** | `verification:view`, `verification:edit_ocr`, `verification:create_crew`, `verification:assign_crew`, `verification:request_reupload` |
| **Master Crew (Step 6)** | `crew:view`, `crew:create`, `crew:edit`, `crew:import`, `crew:request_update` |
| **Dokumen & Keaslian (Step 4–6)** | `document:view`, `document:verify_authenticity`, `document:view_history` |
| **Sign-On & Gate (Step 7)** | `assignment:view`, `assignment:manage`, `assignment:override_gate`, `assignment:request_missing` |
| **Kontrak Otomatis (Step 8)** | `contract_template:manage`, `contract:generate`, `contract:upload_signed` |
| **One-Export Report (Step 9)** | `report:view`, `report:export`, `report:manage_presets` |
| **Master Data (Step 2)** | `master:view`, `master:manage`, `matrix:manage` |
| **Pengaturan & RBAC (Step 1 & 9)** | `settings:branding`, `settings:custom_fields`, `settings:users_manage`, `settings:roles_manage`, `audit_log:view` |

**Role Bawaan Saat Tenant Dibuat (Tetap Bisa Diedit/Diduplikat Admin):**
1. **Client Admin** (`is_system: true`): Memegang seluruh permission tenant (termasuk `settings:roles_manage` dan `settings:users_manage`).
2. **Verifikator**: Fokus pada `verification:*`, `document:*`, `crew:view`, `expiry:view`.
3. **Staff Crewing**: Fokus pada `crew:*`, `assignment:view`, `assignment:manage`, `contract:generate`, `report:export`.
4. **Manager**: Fokus pada `dashboard:view`, `crew:view`, `assignment:view`, `assignment:override_gate`, `report:*`, `audit_log:view`.

---

## 5. Spesifikasi API & Logika Bisnis

1. **Tenant Resolution Middleware:**
   - Setiap request memeriksa header `Host` (custom domain) atau subdomain/cookie/session `tenant_id`.
   - Menginjeksi `tenantContext` ke halaman sehingga logo dan CSS variable (`--brand-primary`, `--brand-secondary`) otomatis mengikuti klien yang sedang aktif.
2. **Auth Endpoints:**
   - `POST /api/auth/login` -> Validasi email + password -> Set HttpOnly session cookie berisi `userId`, `roleId`, `tenantId`, dan `isPlatformSuperadmin`.
   - `POST /api/auth/logout` -> Hapus session cookie & catat audit log.
   - `GET /api/auth/me` -> Kembalikan profil user aktif, nama role, **daftar `permissions[]` efektif saat ini**, serta ringkasan `tenant_settings`.
3. **Dynamic RBAC Guard (`requirePermission`):**
   - Helper `requirePermission('verification:create_crew')` (atau `requireAnyPermission([...])`) dipasang di setiap API route & Server Action.
   - Saat runtime, helper mengambil daftar permission milik `user.role_id` dari DB (dengan cache singkat yang langsung di-invalidate jika Admin mengubah role/permission).
   - Setiap query ke tabel bisnis wajib menyertakan filter `where: { tenantId: session.tenantId }`.
4. **API Pengaturan Role & Permission (Khusus user berizin `settings:roles_manage`):**
   - `GET /api/settings/permissions` -> Mengembalikan katalog `permissions` dikelompokkan per `module`.
   - `GET /api/settings/roles` -> Daftar seluruh `roles` di tenant aktif beserta jumlah user dan array `permission_keys`.
   - `POST /api/settings/roles` -> Buat role custom baru dengan `name`, `code`, `description`, dan `permission_keys[]`.
   - `PATCH /api/settings/roles/[id]` -> Ubah nama/deskripsi/status aktif dan update matrix `role_permissions` (catat diff before/after ke `audit_logs`).
   - `POST /api/settings/roles/[id]/clone` -> Duplikat role yang sudah ada menjadi role baru agar Admin cepat membuat variasi role.
   - `DELETE /api/settings/roles/[id]` -> Hapus role custom (ditolak jika `is_system === true` atau masih digunakan oleh user aktif).
5. **API Manajemen User (`/api/settings/users`, izin `settings:users_manage`):**
   - `GET/POST/PATCH /api/settings/users` -> Tambah user baru, pilih `role_id` dari daftar role tenant, reset password, atau aktifkan/nonaktifkan akun.
6. **Superadmin Tenant Provisioning (`POST /api/admin/tenants`):**
   - Membuat tenant baru, `tenant_settings` default, menyalin 4 role bawaan (`Client Admin`, `Verifikator`, `Staff Crewing`, `Manager`) beserta permission default-nya, dan membuat akun admin pertama.

---

## 6. Spesifikasi UI & Halaman

1. **Halaman Login (`/login`)**
   - Tampilan bersih profesional maritim (mengikuti branding tenant jika diakses lewat domain klien).
   - Input Email, Password, tombol Show/Hide Password, pesan error jelas jika akun nonaktif/salah.
2. **App Shell / Layout Dashboard (`/dashboard/...`)**
   - **Sidebar Kiri (Permission-Aware):** Menu hanya tampil jika user memiliki izin view modul terkait (misal menu *Pengaturan Role* hanya muncul jika punya `settings:roles_manage`).
   - **Topbar:** Nama tenant aktif, badge nama Role user (misal `Verifikator Dokumen`), dan menu profil/logout.
3. **Halaman Manajemen Role & Hak Akses (`/settings/roles`)**
   - **Panel Kiri:** Daftar Role di tenant (`Client Admin`, `Verifikator`, `Staff Crewing`, `Manager`, serta role custom buatan admin) + tombol **"+ Buat Role Baru"** dan **"Duplikat"**.
   - **Panel Kanan (Permission Matrix):**
     - Nama & deskripsi role yang sedang dipilih.
     - Daftar modul dalam bentuk kartu/accordion dengan checkbox **"Pilih Semua di Modul Ini"** dan checklist izin per aksi (misal *Lihat Antrean*, *Edit OCR*, *Buat Crew Baru*, *Assign ke Crew*, *Minta Upload Ulang*).
     - Tombol **"Simpan Hak Akses"** dengan feedback toast dan validasi anti-lockout.
4. **Halaman Manajemen User (`/settings/users`)**
   - Tabel daftar user + filter role & status aktif.
   - Modal Tambah/Edit User dengan dropdown **Role dinamis** (mengambil seluruh role aktif dari `/settings/roles`).

---

## 7. Keamanan & Edge Cases (Anti-Lockout & Isolasi)
- **Anti-Admin-Lockout:** Sistem memblokir aksi jika Admin mencoba mencabut permission `settings:roles_manage` dari role-nya sendiri atau menonaktifkan user terakhir yang memiliki izin `settings:roles_manage` di tenant tersebut.
- **Anti-Privilege Escalation:** Admin tenant hanya bisa mengatur permission dalam lingkup tenant-nya sendiri dan tidak bisa membuat user `is_platform_superadmin`.
- **Real-time Effect:** Karena pengecekan permission dilakukan dari database/cache yang di-invalidate saat Admin klik Simpan, perubahan hak akses langsung berlaku tanpa perlu tunggu user login ulang lama-lama (UI juga me-refresh `/api/auth/me`).
- Password wajib di-hash dengan `argon2` atau `bcryptjs` (salt rounds >= 10), dan jika `tenant.is_active === false`, semua user tenant ditolak masuk.

---

## 8. Struktur Folder Target Implementasi (JavaScript Stack)
```text
src/
├── app/
│   ├── (auth)/login/page.jsx
│   ├── (dashboard)/layout.jsx
│   ├── (dashboard)/page.jsx
│   ├── (dashboard)/settings/roles/page.jsx
│   ├── (dashboard)/settings/users/page.jsx
│   └── api/
│       ├── auth/[...]/route.js
│       └── settings/
│           ├── permissions/route.js
│           ├── roles/route.js
│           ├── roles/[id]/route.js
│           └── users/route.js
├── lib/
│   ├── db.js
│   ├── auth.js
│   ├── rbac.js          # requirePermission() + permission cache invalidation
│   ├── permissions.js   # Master catalog permission keys
│   └── tenant.js
prisma/
├── schema.prisma
└── seed.js
```

---

## 9. Kriteria Selesai (Definition of Done)
- [ ] Database migrasi berjalan mulus dan seed mengisi katalog `permissions`, 1 `SUPERADMIN`, 1 demo `Tenant` dengan 4 role bawaan, 1 `Client Admin`, dan 1 `Verifikator`.
- [ ] Admin dapat membuka `/settings/roles`, membuat role custom baru (misal `Document Officer`), mencentang izin per modul, dan menyimpannya.
- [ ] Admin dapat meng-assign role custom tersebut ke user di `/settings/users`, dan saat user itu login, menu sidebar serta akses API otomatis mengikuti centang izin role tersebut.
- [ ] Sistem menolak penghapusan role sistem atau pencabutan izin `settings:roles_manage` terakhir agar admin tidak terkunci keluar.
- [ ] Perubahan `primary_color` atau `logo_url` pada `tenant_settings` langsung mengubah tampilan header/tema sidebar.
