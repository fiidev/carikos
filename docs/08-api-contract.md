# 08. API & Server Action Contracts

Dokumen ini mendefinisikan batas mutasi. Implementasi dapat memakai Server Actions untuk UI dan Route Handlers untuk kebutuhan HTTP, tetapi keduanya harus memanggil service domain yang sama.

## 1. Aturan umum

- Semua input divalidasi dengan Zod di server.
- Client tidak boleh menentukan aktor, status akhir, harga final, saldo, atau hasil verifikasi.
- Actor berasal dari session/pemilih persona demo di server. Pemilih persona bukan mekanisme keamanan produksi.
- Semua mutasi sensitif memakai idempotency key.
- Format nominal selalu integer rupiah.
- Error memakai kode stabil; pesan UI boleh berbahasa Indonesia.

## 2. Format hasil standar

```ts
type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string; fieldErrors?: Record<string, string[]> } };
```

Jangan mengirim stack trace atau detail database ke client.

## 3. Kontrak pencarian

### `parseSearchQuery`

Input:

```ts
const ParseSearchInput = z.object({
  query: z.string().trim().min(3).max(500),
});
```

Output: `ParsedSearchSchema` dari `06-search-spec.md`. Tidak mengubah database.

### `searchListings`

Input:

```ts
const SearchListingsInput = z.object({
  parsedQuery: ParsedSearchSchema,
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(24).default(12),
});
```

Server harus memvalidasi ulang schema, menerapkan hard filters, menghitung alasan dari data database, lalu mengembalikan hasil terpaginasikan.

## 4. Kontrak booking

### `createBooking`

Input:

```ts
const CreateBookingInput = z.object({
  roomId: z.string().uuid(),
  startDate: z.string().date(),
  durationMonths: z.number().int().min(1).max(24),
  idempotencyKey: z.string().min(12).max(120),
});
```

Server mengambil tenant dari actor aktif, harga dari database, menghitung usia, memeriksa ketersediaan, menghitung snapshot nominal, dan menentukan status awal. Jangan menerima `tenantId`, `price`, `totalAmount`, atau `status` dari client.

### `respondToBooking`

Input:

```ts
const RespondToBookingInput = z.object({
  bookingId: z.string().uuid(),
  decision: z.enum(["ACCEPT", "REJECT"]),
  reason: z.string().max(500).optional(),
  idempotencyKey: z.string().min(12).max(120),
});
```

Hanya pemilik listing terkait yang dapat merespons. SLA dan status diperiksa server.

### `simulatePayment`

Input:

```ts
const SimulatePaymentInput = z.object({
  bookingId: z.string().uuid(),
  method: z.enum(["VA", "EWALLET", "MINIMARKET", "DEMO_BALANCE"]),
  outcome: z.enum(["SUCCESS", "FAIL"]),
  idempotencyKey: z.string().min(12).max(120),
});
```

`outcome` hanya boleh tersedia di mode demo dan tidak boleh diterima pada konfigurasi produksi. Nominal selalu diambil dari booking di server. Sukses membuat payment intent `SUCCEEDED`, transisi booking, booking event, dan ledger `HOLD` dalam satu transaksi.

### `selectBookingPath`

Input: `bookingId`, `path: SURVEY | DIRECT`, `idempotencyKey`. Hanya tenant booking terkait; booking harus sudah `CONFIRMED`. Untuk survei, buat/aktifkan survey; untuk direct, pindahkan booking ke `WAITING_MOVE_IN`.

### `requestSurvey` / `respondToSurvey`

`requestSurvey`: `bookingId`, `proposedAt` ISO datetime, `idempotencyKey`.

`respondToSurvey`: `surveyId`, `decision: ACCEPT | REJECT`, optional `alternativeAt`, `idempotencyKey`. Hanya pemilik terkait.

### `verifySurveyAttendance`

Input: `surveyId`, `code`, `idempotencyKey`. Hanya pemilik terkait; kode dibandingkan dengan hash, memiliki expiry, dan sekali pakai. Jangan mengembalikan hash atau kode dalam response.

### `decideSurveySuitability`

Input: `bookingId`, `decision: SUITABLE | NOT_SUITABLE`, `note` optional, `idempotencyKey`. Hanya tenant booking terkait. `NOT_SUITABLE` memulai permintaan refund sesuai aturan; bukan membuat ledger refund secara langsung.

### `checkIn`

Input: `bookingId`, `idempotencyKey`. Hanya tenant booking terkait. Server memeriksa tanggal dan status; mengubah status menjadi `CHECKED_IN` dan menyimpan waktu dari `clock.now()`.

## 5. Kontrak wali

### `submitGuardianConsent`

Input: `bookingId`, `guardianName`, `guardianContact`, `idempotencyKey`. Hanya data sintetis pada demo.

### `decideGuardianConsent`

Input: `consentId`, `decision: APPROVE | REJECT`, `idempotencyKey`. Actor harus wali yang terhubung ke consent. Pada demo actor ditentukan pemilih persona, tetapi relasinya tetap dicek server.

## 6. Kontrak dispute dan admin

### `openDispute`

Input: `bookingId`, `category` enum (`LISTING_MISMATCH`, `ACCESS_DENIED`, `OWNER_NO_SHOW`, `TENANT_NO_SHOW`, `OTHER`), `description` 10–2000 karakter, `idempotencyKey`.

### `resolveDispute`

Input: `disputeId`, `decision: REFUND | RELEASE`, `resolutionNote` 10–1000 karakter, `idempotencyKey`. Hanya admin. Keputusan menghasilkan transisi dan ledger yang sesuai dalam satu transaksi.

## 7. Kontrak panel demo

### `advanceDemoClock`

Input: `minutes` integer dengan batas maksimum per pemanggilan dan `idempotencyKey`. Hanya admin demo. Setelah clock berubah, jalankan `runDueJobs()`.

### `runDueJobs`

Tidak menerima status atau nominal dari client. Memproses pekerjaan jatuh tempo secara idempoten dan menghasilkan ringkasan jumlah job yang diproses.

## 8. Error code minimum

| Code | Kondisi |
|---|---|
| `VALIDATION_ERROR` | Input tidak valid. |
| `NOT_FOUND` | Resource tidak ditemukan. |
| `FORBIDDEN` | Actor tidak berhak. |
| `INVALID_TRANSITION` | Perubahan status tidak diizinkan. |
| `ROOM_UNAVAILABLE` | Kamar sudah tidak tersedia. |
| `DEADLINE_PASSED` | SLA/expiry sudah lewat. |
| `PAYMENT_NOT_READY` | Booking belum memenuhi syarat pembayaran. |
| `INSUFFICIENT_HELD_BALANCE` | Saldo held tidak cukup. |
| `DISPUTE_ACTIVE` | Proses release diblokir dispute. |
| `IDEMPOTENCY_CONFLICT` | Key sama digunakan untuk command berbeda. |
| `AI_UNAVAILABLE` | Parser AI gagal dan fallback tidak dapat dipakai. |

## 9. Transaksi database wajib atomik

Untuk pembayaran sukses, satu transaksi database harus:
1. mengunci booking dan memeriksa status/expiry;
2. memvalidasi payment intent;
3. menandai intent sukses;
4. memanggil aturan transisi;
5. menulis `booking_events`;
6. menulis ledger `HOLD`;
7. commit.

Jika satu langkah gagal, seluruh transaksi rollback. Terapkan pola serupa untuk refund, release, dan keputusan dispute.
