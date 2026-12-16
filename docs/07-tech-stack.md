# 07. Tech Stack & Architecture

Stack dipilih untuk mempercepat demo tanpa membuat fondasi domain sulit dirawat. Detail versi package harus diverifikasi saat inisialisasi proyek; jangan menebak versi terbaru dari ingatan.

## 1. Stack yang disarankan

| Area | Pilihan | Alasan |
|---|---|---|
| Framework | Next.js 16 App Router | Satu aplikasi untuk halaman, server logic, dan demo dashboard. |
| Language | TypeScript strict | Mengurangi kesalahan kontrak status dan nominal. |
| UI | React + Tailwind CSS + shadcn/ui | Komponen dasar cepat; keputusan visual tetap milik product/design. |
| Database | PostgreSQL | Constraint transaksi, indeks, dan dukungan relational yang matang. |
| ORM/query | Drizzle ORM | SQL relatif transparan dan cocok untuk constraint PostgreSQL; evaluasi dukungan migrasi constraint khusus. |
| Validation | Zod | Validasi di batas sistem dan kontrak input/output. |
| Testing | Vitest | Unit test domain dan table-driven tests. |
| Package manager | pnpm | Konsisten dengan perintah di `AGENTS.md`. |
| AI | Provider adapter + structured JSON output | Parser dapat diganti; mock deterministik tersedia untuk demo. |
| Vector search | Belum wajib; PostgreSQL `pgvector` fase lanjutan | Jangan menambah kompleksitas sebelum benchmark membuktikan manfaat. |

Jika implementasi memilih ORM lain, keputusan harus dicatat di `docs/OPEN-QUESTIONS.md` dan semua dokumen terkait diperbarui secara konsisten sebelum coding dimulai. Jangan memasang Prisma dan Drizzle bersamaan.

## 2. Arsitektur tingkat tinggi

```mermaid
flowchart TB
    UI[Next.js UI / Server Components] --> ACTION[Server Actions / Route Handlers]
    ACTION --> VALID[Zod validation]
    VALID --> APP[Application services]
    APP --> DOMAIN[Domain: booking, search, money, time]
    APP --> REPO[Repositories]
    REPO --> DB[(PostgreSQL)]
    APP --> ADAPTERS[Integration adapters]
    ADAPTERS --> AI[AI provider / mock]
    ADAPTERS --> PAY[Demo payment]
    ADAPTERS --> NOTICE[In-app notification]
    CLOCK[Virtual clock] --> APP
```

- UI hanya menampilkan data dan mengirim command.
- Server action/route memvalidasi input lalu memanggil service.
- Service mengorkestrasi repository dan domain dalam transaksi.
- Domain berisi fungsi murni untuk transisi, refund, waktu, dan pencarian.
- Adapter mengisolasi provider eksternal dan implementasi mock.

## 3. Struktur folder

```text
src/
  app/
    (public)/
    demo/
    search/
    listing/[id]/
    booking/[id]/
    owner/
    admin/
    actions/
  components/
  domain/
    booking/
      machine.ts
      machine.test.ts
    money/
    search/
    guardian/
    config.ts
  server/
    services/
    repositories/
    db/
    clock.ts
  integrations/
    ai/
    payment/
    notification/
  lib/
    validation/
    errors/
  types/
seed/
  places.json
  listings.ts
  scenarios.ts
docs/
```

Penamaan dapat disesuaikan saat repo dibuat, tetapi batas domain/service/integration harus tetap jelas.

## 4. Prinsip implementasi

- Server Components untuk membaca data awal; Client Components hanya saat interaksi memang diperlukan.
- Server Actions untuk mutasi internal UI; Route Handlers untuk endpoint yang perlu dipanggil dari luar atau kontrak HTTP eksplisit.
- Semua input divalidasi Zod di server. Validasi client hanya untuk UX, bukan keamanan.
- Semua query dibatasi dengan pagination dan filter; jangan mengambil seluruh listing ke client.
- Database transaction untuk transisi booking + event + ledger yang saling bergantung.
- Gunakan unique idempotency key dan constraint database, bukan hanya pemeriksaan di UI.
- Gunakan `clock.now()` untuk semua keputusan waktu. Jangan memakai `new Date()`/`Date.now()` di domain/service.
- Uang integer rupiah; jangan memakai floating point.
- Jangan percaya `role`, `tenantId`, `ownerId`, `amount`, atau status yang dikirim client. Ambil dari server context/database.

## 5. Jam virtual dan due jobs

`src/server/clock.ts` menyediakan interface clock. Implementasi demo membaca `demo_now` dari tabel singleton `demo_clock` (`id` selalu 1, lihat `04-erd.md`) sehingga semua sesi melihat waktu yang sama. Panel admin menggeser jam melalui action tervalidasi.

`runDueJobs()` memproses:
- owner response expiry;
- payment expiry;
- guardian consent expiry;
- survey code expiry;
- release due yang memenuhi syarat.

Job harus idempoten, aman dipanggil berkali-kali, dan berjalan melalui service yang sama dengan transisi manual. Untuk demo, pemanggilan dapat dilakukan setelah admin menggeser jam dan saat membuka dashboard. Tidak perlu cron sungguhan.

## 6. Database dan migrasi

- PostgreSQL sebagai sumber kebenaran.
- Migrasi disimpan dan direview; jangan mengandalkan perubahan schema manual di production-like environment.
- Seed dapat dijalankan berulang tanpa menggandakan data (upsert berdasarkan slug/seed key).
- Gunakan foreign key, unique constraint, check constraint, dan transaksi.
- Simpan waktu sebagai `timestamptz`; tanggal sewa sebagai `date`.
- Tetapkan timezone tampilan `Asia/Jakarta`; simpan timestamp dalam UTC.
- `pgvector` tidak diaktifkan sampai kebutuhan embedding diputuskan.

## 7. Real vs mock

| Bagian | Demo | Produksi nanti |
|---|---|---|
| Auth | Pemilih persona `/demo` | Auth, session, role/permission nyata |
| KYC | Status verifikasi dummy | Vendor dan prosedur KYC yang sesuai hukum |
| Payment | Tombol simulasi sukses/gagal | Payment gateway berizin |
| Escrow | Ledger database simulasi | Struktur penahanan dana melalui mitra berizin dan legal review |
| Payout | Perubahan ledger | Payout melalui provider |
| AI | Adapter provider atau mock deterministik | Monitoring, evaluasi, rate limit, privasi, fallback |
| Notification | In-app database | Push/email/WhatsApp setelah consent dan compliance |
| Location | Data seed manual | Geocoding/provider dengan sumber yang sah |

**Penting:** ledger demo bukan escrow sungguhan. Jangan mengiklankan dana sebagai benar-benar ditahan oleh platform atau mengaktifkan pembayaran riil tanpa mitra berizin dan tinjauan hukum Indonesia.

## 8. Environment variables

Contoh nama, bukan nilai:

```env
DATABASE_URL=
AI_PROVIDER=
AI_API_KEY=
AI_MODEL=
APP_BASE_URL=http://localhost:3000
```

Jangan commit `.env`. Sediakan `.env.example` tanpa secret. Provider AI harus dapat dinonaktifkan sehingga aplikasi tetap berjalan dengan parser mock.

## 9. Perintah proyek

Perintah berikut harus tersedia dan didokumentasikan di `package.json`:

```bash
pnpm dev
pnpm typecheck
pnpm lint
pnpm test
pnpm db:migrate
pnpm db:seed
```

Jangan mengklaim perintah sudah tersedia sebelum `package.json` dibuat dan diuji.
