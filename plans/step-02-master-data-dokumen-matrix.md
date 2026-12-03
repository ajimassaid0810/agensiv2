# Step 2: Master Data Dasar (Jenis Dokumen, Rank, Principal, Kapal & Matrix)

## 1. Tujuan & Ruang Lingkup
Menyediakan seluruh data referensi (*master data*) yang dibutuhkan sebelum Crew meng-upload dokumen dan sebelum Verifikator mengecek kelengkapan berkas.

**Yang diselesaikan di Step 2:**
- Master **Jenis Dokumen Pelaut** (*Document Types*) yang dapat di-custom per klien.
- Master **Rank / Jabatan Pelaut** (*Ranks*).
- Master **Principal (Pemilik Kapal)** & **Kapal (*Vessels*)**.
- **Document Matrix Builder**: Aturan dokumen wajib berdasarkan kombinasi `Principal` (opsional/global) + `Vessel Type` + `Rank`.

---

## 2. Prasyarat
- **Step 1** selesai (Multi-tenant DB, Auth, dan RBAC sudah aktif).

---

## 3. Desain Database (Step 2)

### Tabel `document_types`
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `UUID (PK)` | ID jenis dokumen |
| `tenant_id` | `UUID (FK -> tenants.id)` | Milik klien tertentu |
| `code` | `VARCHAR` | Kode unik per tenant (misal `PASSPORT`, `SEAMAN_BOOK`, `BST`, `COC`, `MCU`, `VISA`) |
| `name` | `VARCHAR` | Nama tampilan (misal `Basic Safety Training (BST)`) |
| `category` | `ENUM` | `IDENTITY`, `CERTIFICATE_COC`, `CERTIFICATE_COP`, `MEDICAL`, `VISA_TRAVEL`, `OTHER` |
| `has_expiry` | `BOOLEAN` | Apakah dokumen memiliki tanggal expired (`true`/`false`) |
| `supports_authenticity_check` | `BOOLEAN` | Apakah perlu dicek keasliannya |
| `verification_portal_url` | `TEXT (Nullable)` | Link rujukan verifikasi resmi (misal portal sertifikat pelaut) |
| `is_active` | `BOOLEAN` | Aktif/nonaktif |

### Tabel `ranks`
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `UUID (PK)` | ID rank |
| `tenant_id` | `UUID (FK -> tenants.id)` | Milik klien |
| `code` | `VARCHAR` | `MASTER`, `CO`, `2O`, `3O`, `CE`, `2E`, `AB`, `OILER`, `COOK`, dll. |
| `name` | `VARCHAR` | Nama lengkap jabatan (`Chief Officer`, `Able Seaman`) |
| `department` | `ENUM` | `DECK`, `ENGINE`, `CATERING`, `OTHER` |
| `sort_order` | `INT` | Urutan hierarki jabatan |

### Tabel `principals`
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `UUID (PK)` | ID principal |
| `tenant_id` | `UUID (FK -> tenants.id)` | Milik klien |
| `name` | `VARCHAR` | Nama perusahaan principal / shipowner |
| `country` | `VARCHAR` | Negara asal principal |
| `pic_name`, `pic_email`, `pic_phone` | `VARCHAR` | Kontak PIC principal |

### Tabel `vessels`
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `UUID (PK)` | ID kapal |
| `tenant_id` | `UUID (FK -> tenants.id)` | Milik klien |
| `principal_id` | `UUID (FK -> principals.id)` | Pemilik kapal |
| `name` | `VARCHAR` | Nama kapal (misal `MV. Nusantara Jaya`) |
| `imo_number` | `VARCHAR (Nullable)` | Nomor IMO |
| `vessel_type` | `ENUM` | `BULK_CARRIER`, `OIL_TANKER`, `CHEMICAL_TANKER`, `CONTAINER`, `TUG_BARGE`, `OFFSHORE`, `GENERAL_CARGO`, `PASSENGER`, `OTHER` |
| `flag` | `VARCHAR` | Bendera kapal (`Indonesia`, `Panama`, `Singapore`, dll.) |

### Tabel `document_matrices`
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `UUID (PK)` | ID aturan matrix |
| `tenant_id` | `UUID (FK -> tenants.id)` | Milik klien |
| `principal_id` | `UUID (Nullable, FK)` | Null jika berlaku standar umum untuk semua principal |
| `vessel_type` | `ENUM (Nullable)` | Null jika berlaku untuk semua tipe kapal |
| `rank_id` | `UUID (FK -> ranks.id)` | Jabatan target |
| `document_type_id` | `UUID (FK -> document_types.id)` | Dokumen yang diwajibkan |
| `is_mandatory` | `BOOLEAN` | `true` = wajib, `false` = opsional/nilai tambah |
| `min_validity_days` | `INT` | Minimal sisa masa berlaku saat Sign-On (misal `180` hari) |

---

## 4. Spesifikasi API & Seed Bawaan

1. **CRUD APIs (Memerlukan izin `master:manage` / `matrix:manage`):**
   - `GET/POST/PATCH/DELETE /api/master/document-types`
   - `GET/POST/PATCH/DELETE /api/master/ranks`
   - `GET/POST/PATCH/DELETE /api/master/principals`
   - `GET/POST/PATCH/DELETE /api/master/vessels`
   - `GET/PUT /api/master/document-matrices` -> Simpan aturan matrix secara batch per `(principal_id, vessel_type, rank_id)`.
2. **Default Maritime Seed Template:**
   - Saat tenant baru dibuat, sistem menyediakan tombol/seed otomatis **Standar Dokumen STCW & Maritim Indonesia**:
     - *Identity:* Passport, Seaman Book (Buku Pelaut), KTP, NPWP.
     - *Basic & Safety:* BST, AFF, SCRB, MFA, MC, SAT, SDSD.
     - *Proficiency/Tanker:* BOCT, AOT, BGT, Ratings Forming Navigational/Engine Watch.
     - *Competency:* COC (ANT I–V / ATT I–V), Endorsement / COR.
     - *Health & Travel:* Medical Check-Up (MCU), Yellow Fever / Vaksin, Visa.

---

## 5. Spesifikasi UI & Halaman

1. **Halaman Master Jenis Dokumen (`/master/document-types`)**
   - Tabel daftar dokumen + filter kategori + toggle `Wajib Expired` dan `Cek Keaslian`.
   - Tombol *"Muat Standar Dokumen STCW"* untuk tenant baru agar tidak input manual satu per satu.
2. **Halaman Master Rank, Principal & Kapal (`/master/ranks`, `/master/principals`)**
   - Tab atau halaman terpisah dengan form modal cepat tambah Principal dan daftar Kapal miliknya.
3. **Halaman Document Matrix Builder (`/master/document-matrix`)**
   - Dropdown filter di atas: Pilih `Principal (Semua / Spesifik)`, `Tipe Kapal`, `Rank`.
   - Grid checklist di bawah: daftar semua jenis dokumen dengan toggle `Wajib/Opsional` dan input `Minimal Sisa Berlaku (hari)` saat sign-on.
   - Fitur **Copy Matrix dari Rank Lain** untuk mempercepat setup admin.

---

## 6. Keamanan & Edge Cases
- Dokumen yang sudah terpakai pada berkas crew tidak boleh di-hard-delete; gunakan soft disable (`is_active = false`).
- Kombinasi `(tenant_id, principal_id, vessel_type, rank_id, document_type_id)` harus unik agar tidak ada aturan ganda.

---

## 7. Kriteria Selesai (Definition of Done)
- [ ] Tenant baru langsung memiliki daftar Rank standar & Jenis Dokumen STCW bawaan.
- [ ] Admin dapat menambah jenis dokumen custom sesuai permintaan klien.
- [ ] Admin dapat menyusun Document Matrix per Rank + Tipe Kapal + Principal dan menyimpannya dengan valid.

