# AGENTS.md

Proyek: **demo platform pencari kos untuk pelajar (SMA/SMK) dan mahasiswa**, fokus awal Malang. Pencarian memakai bahasa natural (AI), pembayaran memakai **ledger escrow simulasi**. Ini demo investor, bukan produk produksi.

## Urutan baca
1. `docs/01-prd.md` (apa dan kenapa)
2. `docs/03-state-machine.md` dan `docs/05-business-rules.md` (**sumber kebenaran lifecycle dan aturan**)
3. Dokumen lain sesuai slice aktif (lihat `docs/10-build-plan.md`)
4. `docs/OPEN-QUESTIONS.md` jika menemukan hal yang belum diputuskan

Jika ada konflik status, `03` menang untuk transisi. Jika konflik kebijakan bisnis/uang, hentikan asumsi dan catat pertanyaan. Jangan menggunakan prioritas dokumen untuk diam-diam mengubah keputusan produk.

## Aturan yang tidak boleh dilanggar
1. Status booking **hanya** berubah lewat `transition()` di `src/domain/booking/machine.ts`. Dilarang mengubah status booking langsung dari UI, route, atau repository.
2. Semua logika waktu lewat `clock.now()` (`src/server/clock.ts`). Dilarang `new Date()` dan `Date.now()` di domain dan service.
3. Uang = **integer rupiah**. Dilarang float untuk uang.
4. Logika bisnis (refund, timer, biaya, usia, ketersediaan) hidup di `src/domain/` sebagai fungsi murni. UI dan route handler tidak boleh berisi aturan bisnis.
5. Angka konfigurasi (timer, fee, bobot) hanya ada di `src/domain/config.ts`. Jangan hardcode di komponen atau service.
6. **LLM tidak pernah memutuskan cocok atau tidak cocok.** LLM hanya mem-parse query. MATCH/MISMATCH/UNKNOWN dihitung kode dari field terstruktur. Dilarang menampilkan fakta listing yang tidak ada di database.
7. Tidak ada pembayaran, payout, KYC, WhatsApp, atau email sungguhan. Semua lewat adapter di `src/integrations/*` dengan implementasi demo/fake.
8. Validasi semua input di batas sistem (Server Action dan Route Handler) dengan Zod.
9. Tanpa dependency baru di luar `docs/07-tech-stack.md`. Jangan memasang dua ORM atau library state management tanpa persetujuan.
10. **Next.js 16**: verifikasi API ke dokumentasi resmi sebelum memakai. Jangan mengandalkan ingatan versi lama (API async, caching, middleware/proxy, dan lainnya).
11. Dilarang mengarang koordinat, alamat, sekolah, atau listing nyata. Gunakan data fiktif dan `seed/places.json` yang diisi manual setelah verifikasi.
12. Jangan mengubah dokumen di `docs/` kecuali diminta. Usulan masuk `docs/OPEN-QUESTIONS.md`.
13. Semua transisi menulis `booking_events`; transisi uang menulis `escrow_entries` dalam transaksi database yang sama.
14. `DISPUTED` memblokir release otomatis. Due jobs wajib idempoten.
15. Jangan mengumpulkan atau menyimpan KTP, NIK, rekening, atau kontak pribadi sungguhan di demo.

## Cara kerja
- Kerjakan **satu slice** dari `docs/10-build-plan.md` per sesi.
- Baca dokumen yang diperlukan slice itu, bukan seluruh repo tanpa tujuan.
- Tulis test dulu untuk kode domain (Vitest, table-driven dari dokumen 03 dan 05).
- Jika aturan belum jelas, jangan mengarang; catat pertanyaan dan tandai asumsi lokal dengan `// ASSUMPTION:`.
- Jangan membuat fitur di luar P0/P1 PRD.

## Definisi selesai

```bash
pnpm typecheck
pnpm lint
pnpm test
```

Semua harus hijau, migrasi dan seed berjalan dari database kosong, serta skenario demo relevan berjalan manual. Jangan mengklaim command tersedia sebelum benar-benar dibuat dan dijalankan.

## Konvensi
- TypeScript strict, tanpa `any`.
- Nama file kebab-case; identifier kode dalam bahasa Inggris; teks UI dalam Bahasa Indonesia.
- Server Components untuk baca data; Server Actions untuk mutasi UI; Route Handlers hanya bila dibutuhkan kontrak HTTP.
- Client tidak menentukan actor, status, nominal, atau role yang dipercaya server.
- Setiap mutasi sensitif memakai idempotency key.
- Gunakan transaksi database untuk booking event dan ledger yang terkait.
- Perintah proyek minimal: `pnpm dev`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm db:migrate`, `pnpm db:seed`.

## Hal yang sering salah (hindari)
- Membuat status baru di luar `docs/03-state-machine.md`.
- Menulis status booking langsung lewat ORM.
- Menganggap `UNKNOWN` sama dengan `false` atau `MATCH`.
- Menaruh timer dengan `setTimeout` atau cron sungguhan. Timer demo diproses `runDueJobs()`.
- Membuat auth/KYC/payment sungguhan. Demo memakai pemilih persona `/demo`.
- Menghasilkan hasil pencarian dengan “tanya LLM saja”. Ikuti `docs/06-search-spec.md`.
- Menganggap attendance survei berarti pencari menyetujui kos.
- Melakukan release saat dispute aktif.
- Menyebut ledger demo sebagai escrow sungguhan.
