# 10. Build Plan

Bangun secara vertical slice. Setiap slice harus menghasilkan bagian produk yang bisa dijalankan, bukan hanya kumpulan komponen. Jangan mengerjakan semua UI sebelum alur domain dan data jelas.

## 1. Urutan slice

| Slice | Hasil | Dependensi | Definition of done |
|---|---|---|---|
| 0. Foundation | Next.js app, lint/typecheck/test, DB connection, migrations, clock, `/demo` persona | Tidak ada | App jalan; env example ada; perintah proyek tersedia. |
| 1. Listing & seed | Model listing/kamar/amenity, seed fiktif, detail listing | Slice 0 | Seed idempoten; listing dapat dicari/dibaca; atribut unknown terjaga. |
| 2. Search manual | Filter hard terstruktur, hasil, alasan match/unknown | Slice 1 | Tidak ada mismatch hard requirement yang lolos; test filter tersedia. |
| 3. AI query parser | Natural language parser, schema validation, edit interpretation, fallback | Slice 2 | Query benchmark lolos; parser gagal tidak membuat hasil palsu. |
| 4. Booking lifecycle | Create booking, owner accept/reject, hold kamar, expiry | Slice 1 | Semua status melalui `transition()`; test concurrency dan timer. |
| 5. Payment & ledger | Simulasi payment, hold, refund/release primitives, timeline | Slice 4 | Uang integer; ledger atomik; idempotency diuji. |
| 6. Survey & direct path | Request/confirm survey, code attendance, suitability, direct path | Slice 5 | Survey hadir tidak otomatis berarti cocok; refund path teruji. |
| 7. Check-in & disputes | Check-in, refund window, dispute, admin resolution, due jobs | Slice 6 | Dispute memblokir release; fallback teruji. |
| 8. Guardian (P1) | Persetujuan wali demo untuk minor | Slice 4 | Booking minor tidak dikirim ke owner sebelum consent. |
| 9. Polish & demo | Dashboard owner/admin, in-app notifications, demo clock, script | Slice 1–8 | Skrip A–D berjalan dari reset DB. |

Catatan urutan: Slice 8 (Guardian) adalah scope P1 pada `01-prd.md`. Walaupun dependensi teknisnya Slice 4, pengerjaannya dilakukan setelah Slice 0–7 (P0) stabil sesuai aturan prioritas di bagian 2.

## 2. Urutan prioritas

- P0 harus selesai sebelum menambah fitur P1.
- P1 hanya dikerjakan jika core search, booking, ledger, dan dispute stabil.
- P2 tidak masuk target demo kecuali ada waktu dan tidak mengganggu P0.
- Jangan membuat auth/KYC/payment sungguhan.

## 3. Test minimum per slice

- Domain: unit tests table-driven berdasarkan state machine dan business rules.
- Service: integration tests untuk transaksi database, idempotency, ownership, dan timer.
- Search: fixture query → parsed JSON → expected hard filters → expected match reasons.
- UI: manual checklist untuk alur investor; tambahkan component tests hanya bila memberi nilai nyata.

## 4. Quality gate

Sebelum slice dinyatakan selesai:

```bash
pnpm typecheck
pnpm lint
pnpm test
```

Selain itu:
- jalankan migrasi dan seed dari database kosong;
- uji ulang skenario terkait di `09-seed-and-demo-script.md`;
- periksa tidak ada nominal uang float;
- periksa tidak ada perubahan status di luar `transition()`;
- periksa tidak ada jam sistem langsung di domain/service;
- periksa tidak ada fakta listing yang dibuat oleh LLM.

## 5. Aturan perubahan scope

Jika agent menemukan fitur yang terasa menarik tetapi tidak ada di P0/P1, jangan langsung implementasi. Catat sebagai usulan dengan alasan, dampak, dan estimasi di `docs/OPEN-QUESTIONS.md` atau issue terpisah. Satu slice aktif pada satu waktu.
