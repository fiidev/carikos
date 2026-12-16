# 04. ERD & Data Dictionary

Skema ini adalah model demo yang cukup untuk mendukung alur P0 dan fondasi P1. Jangan menambah tabel/kolom hanya untuk mengantisipasi fitur yang belum masuk scope.

## 1. ERD

```mermaid
erDiagram
    USERS ||--o| OWNER_PROFILES : has
    USERS ||--o| TENANT_PROFILES : has
    USERS ||--o{ LISTINGS : owns
    LISTINGS ||--o{ ROOMS : contains
    USERS ||--o{ BOOKINGS : tenant
    ROOMS ||--o{ BOOKINGS : booked_for
    BOOKINGS ||--o| PAYMENT_INTENTS : has
    BOOKINGS ||--o{ BOOKING_EVENTS : records
    BOOKINGS ||--o{ ESCROW_ENTRIES : records
    BOOKINGS ||--o{ SURVEYS : may_have
    BOOKINGS ||--o| DISPUTES : may_open
    USERS ||--o{ NOTIFICATIONS : receives
    BOOKINGS ||--o| GUARDIAN_CONSENTS : requires
    USERS ||--o{ GUARDIAN_CONSENTS : guardian
    USERS ||--o{ REVIEWS : writes
    LISTINGS ||--o{ REVIEWS : receives
    LISTINGS ||--o{ LISTING_AMENITIES : has
    AMENITIES ||--o{ LISTING_AMENITIES : assigned
```

## 2. Tabel inti

### `demo_clock`

Tabel singleton untuk jam virtual demo (keputusan teknis D-01 di `11-assumptions.md`).

| Kolom | Tipe | Aturan |
|---|---|---|
| `id` | smallint | PK, default 1, check `id = 1`. |
| `demo_now` | timestamptz | Wajib. Satu-satunya sumber waktu untuk `clock.now()`. |

### `users`

| Kolom | Tipe | Aturan |
|---|---|---|
| `id` | uuid | PK. |
| `display_name` | varchar(100) | Wajib. |
| `email` | varchar(255) | Nullable untuk demo; unik jika diisi. |
| `phone` | varchar(30) | Nullable; data demo/fiktif. |
| `role` | enum | `TENANT`, `OWNER`, `ADMIN`, `GUARDIAN`. Persona demo dapat berpindah melalui pemilih `/demo`, bukan auth. |
| `created_at` | timestamptz | Waktu server dari clock abstraction. |

### `owner_profiles`

| Kolom | Tipe | Aturan |
|---|---|---|
| `user_id` | uuid | PK/FK users. |
| `verification_status` | enum | `UNVERIFIED`, `PENDING`, `VERIFIED`, `REJECTED`; demo default `VERIFIED` hanya untuk seed. |
| `bank_account_name` | varchar(120) | Data dummy; jangan gunakan rekening nyata. |
| `bank_name` | varchar(80) | Nullable. |

### `tenant_profiles`

| Kolom | Tipe | Aturan |
|---|---|---|
| `user_id` | uuid | PK/FK users. |
| `date_of_birth` | date | Data seed fiktif; dipakai menghitung usia pada tanggal booking. |
| `school_name` | varchar(160) | Nullable. |
| `guardian_user_id` | uuid | Nullable FK users; untuk persona wali demo. |

### `listings`

| Kolom | Tipe | Aturan |
|---|---|---|
| `id` | uuid | PK. |
| `owner_id` | uuid | FK users. |
| `title` | varchar(160) | Wajib. |
| `description` | text | Deskripsi tambahan, bukan sumber tunggal fakta penting. |
| `address_label` | varchar(255) | Alamat tampilan dari data seed/manual. |
| `area_name` | varchar(120) | Area yang bisa dicari, mis. nama kawasan. |
| `place_id` | varchar(80) | Nullable FK logis ke seed places; bukan koordinat tebakan. |
| `gender_policy` | enum | `MALE_ONLY`, `FEMALE_ONLY`, `MIXED`, `UNKNOWN`. |
| `owner_lives_on_site` | boolean nullable | `NULL` berarti belum diketahui. |
| `curfew_policy` | enum | `NO_CURFEW`, `CURFEW`, `CASE_BY_CASE`, `UNKNOWN`. |
| `curfew_time` | time nullable | Wajib hanya jika kebijakan `CURFEW` dan jam diketahui. |
| `guest_policy` | enum | `ALLOWED`, `RESTRICTED`, `NOT_ALLOWED`, `UNKNOWN`. |
| `bathroom_type` | enum | `PRIVATE`, `SHARED`, `UNKNOWN`. |
| `is_active` | boolean | Listing dapat ditampilkan atau disembunyikan. |
| `verification_status` | enum | `UNVERIFIED`, `PENDING`, `VERIFIED`, `REJECTED`. |
| `created_at`, `updated_at` | timestamptz | Audit. |

### `rooms`

| Kolom | Tipe | Aturan |
|---|---|---|
| `id` | uuid | PK. |
| `listing_id` | uuid | FK listings. |
| `room_name` | varchar(80) | Mis. A-01. |
| `monthly_price` | bigint | Integer rupiah, lebih dari 0. |
| `deposit_amount` | bigint | Integer rupiah, default 0 untuk demo. |
| `room_size_m2` | numeric(6,2) nullable | Nullable jika belum diukur. |
| `capacity` | smallint | Kapasitas penghuni. |
| `availability_status` | enum | `AVAILABLE`, `UNAVAILABLE`, `MAINTENANCE`. Status tanggal booking dihitung dari booking aktif, bukan hanya kolom ini. |
| `is_active` | boolean | Soft-disable kamar. |

### `amenities` dan `listing_amenities`

`amenities`: `id`, `key` (unik, slug), `label`, `category`.

`listing_amenities`: `listing_id`, `amenity_id`, `availability_note` nullable. Primary key gabungan. Contoh amenity: `WIFI`, `AC`, `FURNISHED`, `PARKING`, `KITCHEN`, `LAUNDRY`. Jangan menyimpulkan amenity dari foto/deskripsi bebas.

### `bookings`

| Kolom | Tipe | Aturan |
|---|---|---|
| `id` | uuid | PK. |
| `tenant_id` | uuid | FK users. |
| `room_id` | uuid | FK rooms. |
| `status` | enum | Persis enum pada `03-state-machine.md`. |
| `start_date` | date | Tanggal mulai sewa. |
| `duration_months` | smallint | Bilangan positif. |
| `rent_amount` | bigint | Snapshot harga saat booking. |
| `deposit_amount` | bigint | Snapshot deposit saat booking. |
| `service_fee` | bigint | Integer rupiah; default demo dapat 0. |
| `total_amount` | bigint | Snapshot total yang dibayar. |
| `owner_response_due_at` | timestamptz nullable | Batas respons pemilik. |
| `payment_due_at` | timestamptz nullable | Batas pembayaran. |
| `check_in_at` | timestamptz nullable | Waktu check-in. |
| `created_at`, `updated_at` | timestamptz | Audit. |

### `payment_intents`

| Kolom | Tipe | Aturan |
|---|---|---|
| `id` | uuid | PK. |
| `booking_id` | uuid | FK bookings; satu intent aktif per booking untuk demo. |
| `provider` | enum | `DEMO`. |
| `method` | enum | `VA`, `EWALLET`, `MINIMARKET`, `DEMO_BALANCE`. Metode hanya tampilan simulasi. |
| `status` | enum | `PENDING`, `SUCCEEDED`, `FAILED`, `EXPIRED`. |
| `amount` | bigint | Integer rupiah; harus sama dengan total snapshot. |
| `idempotency_key` | varchar(120) | Unik. |
| `expires_at` | timestamptz | Dijalankan oleh `runDueJobs()`. |

### `booking_events`

`id`, `booking_id`, `from_status` nullable, `to_status`, `actor_type`, `actor_id` nullable, `reason` nullable, `idempotency_key` unik, `created_at`. Append-only; tidak diedit untuk mengubah sejarah.

### `escrow_entries`

`id`, `booking_id`, `type` (`HOLD`, `RELEASE`, `REFUND`, `ADJUSTMENT`), `amount` bigint positif, `direction` (`IN`, `OUT`), `reference` unik, `reason`, `created_at`. Append-only. `HOLD` masuk ke held balance; `RELEASE` dan `REFUND` keluar.

### `surveys`

`id`, `booking_id`, `status`, `proposed_at`, `confirmed_at` nullable, `attendance_code_hash`, `attendance_verified_at` nullable, `tenant_decision` (`PENDING`, `SUITABLE`, `NOT_SUITABLE`), `tenant_decided_at` nullable, `no_show_by` nullable, `created_at`, `updated_at`.

Kode asli hanya ditampilkan saat dibuat; simpan hash bila implementasi memungkinkan. Jangan log kode mentah.

### `guardian_consents`

`id`, `booking_id`, `guardian_user_id` nullable, `guardian_name`, `guardian_contact` dummy, `status` (`PENDING`, `APPROVED`, `REJECTED`, `EXPIRED`), `decided_at` nullable, `created_at`. Untuk demo, kontak harus berupa data sintetis.

### `disputes`

`id`, `booking_id` unik, `opened_by`, `category`, `description`, `status` (`OPEN`, `UNDER_REVIEW`, `RESOLVED_REFUND`, `RESOLVED_RELEASE`), `resolution_note` nullable, `resolved_by` nullable, `resolved_at` nullable, `created_at`.

### `notifications`

`id`, `user_id`, `type`, `title`, `body`, `read_at` nullable, `created_at`. In-app only.

### `reviews` (P1)

`id`, `booking_id` unik, `tenant_id`, `listing_id`, `rating` smallint 1–5, `comment` nullable, `created_at`. Hanya tenant dengan booking `COMPLETED`.

## 3. Indeks dan constraint penting

- Index `listings(is_active, area_name, gender_policy)`.
- Index `rooms(listing_id, is_active)`.
- Index `bookings(room_id, status, start_date)` dan `bookings(tenant_id, created_at)`.
- Unique `booking_events(idempotency_key)`, `payment_intents(idempotency_key)`, `escrow_entries(reference)`.
- Constraint semua nominal uang `>= 0`; `monthly_price > 0`; `duration_months > 0`.
- Cegah overlap booking aktif per kamar dan rentang tanggal. Gunakan exclusion constraint PostgreSQL bila ORM/migrasi mendukung; jika belum, lakukan pengecekan dalam transaksi dengan lock yang tepat dan tes konkurensi.
- Foreign key menggunakan `RESTRICT` untuk data transaksi agar sejarah tidak hilang karena penghapusan user/listing.

## 4. Data yang sengaja tidak dikumpulkan

Jangan menyimpan KTP, foto KTP, NIK, nomor rekening sungguhan, atau dokumen identitas asli di demo. Status verifikasi hanya dummy. Lokasi presisi dan koordinat hanya boleh berasal dari data yang sudah diverifikasi/manual, bukan hasil karangan agent.
