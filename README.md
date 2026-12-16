# Platform Kos Pelajar — Demo

Dokumentasi produk dan implementasi untuk demo investor. Ini bukan spesifikasi produksi untuk layanan pembayaran, KYC, atau escrow sungguhan.

## Mulai dari sini

1. Baca [`docs/01-prd.md`](docs/01-prd.md) untuk memahami masalah, target, dan scope.
2. Baca [`docs/03-state-machine.md`](docs/03-state-machine.md) dan [`docs/05-business-rules.md`](docs/05-business-rules.md) sebelum menyentuh booking atau uang.
3. Baca [`docs/10-build-plan.md`](docs/10-build-plan.md), lalu kerjakan satu slice saja.
4. Jika ada keputusan yang belum jelas, cek [`docs/OPEN-QUESTIONS.md`](docs/OPEN-QUESTIONS.md).
5. Gunakan [`AGENT-PROMPTS.md`](AGENT-PROMPTS.md) untuk memulai sesi Antigravity atau OpenCode.

## Isi dokumentasi

| File | Isi |
|---|---|
| `docs/01-prd.md` | Tujuan, persona, scope, non-goals |
| `docs/02-user-flows.md` | Flow pencari, pemilik, wali, survei, dan aliran uang |
| `docs/03-state-machine.md` | Status booking, transisi, ledger |
| `docs/04-erd.md` | ERD, tabel, relasi, constraint |
| `docs/05-business-rules.md` | Aturan bisnis dan timer default demo |
| `docs/06-search-spec.md` | AI parsing, hard/soft requirements, ranking, benchmark |
| `docs/07-tech-stack.md` | Stack, arsitektur, struktur folder, real vs mock |
| `docs/08-api-contract.md` | Kontrak mutasi, validasi, error |
| `docs/09-seed-and-demo-script.md` | Seed fiktif dan skenario demo |
| `docs/10-build-plan.md` | Vertical slices dan quality gate |
| `docs/11-assumptions.md` | Keputusan, asumsi, hal yang belum final |
| `docs/OPEN-QUESTIONS.md` | Daftar keputusan yang perlu konfirmasi |

## Struktur repo yang diharapkan

```text
project-root/
├── AGENTS.md
├── GEMINI.md
├── README.md
├── AGENT-PROMPTS.md
└── docs/
    ├── 01-prd.md
    ├── 02-user-flows.md
    ├── 03-state-machine.md
    ├── 04-erd.md
    ├── 05-business-rules.md
    ├── 06-search-spec.md
    ├── 07-tech-stack.md
    ├── 08-api-contract.md
    ├── 09-seed-and-demo-script.md
    ├── 10-build-plan.md
    ├── 11-assumptions.md
    └── OPEN-QUESTIONS.md
```

## Catatan penting

- Semua data seed adalah fiktif.
- Angka timer adalah default demo, bukan kebijakan bisnis final.
- Ledger escrow adalah simulasi database, bukan penahanan dana sungguhan.
- Pembayaran/payout nyata memerlukan mitra berizin dan tinjauan hukum Indonesia.
- Jangan mengubah keputusan produk tanpa memperbarui dokumen yang terdampak.

## Menjalankan proyek lokal (Slice 0)

Prasyarat: Node.js >= 22, pnpm, Podman, dan `podman-compose`.

```bash
cp .env.example .env
pnpm install
pnpm db:up        # PostgreSQL 17 di 127.0.0.1:5433 (container kos-platform-db)
pnpm db:migrate
pnpm db:seed      # 5 persona demo fiktif + baris singleton demo_clock
pnpm dev          # buka http://localhost:3000/demo
```

Menghentikan database tanpa menghapus data:

```bash
pnpm db:down
```

Mereset database ke kondisi kosong (menghapus volume container):

```bash
podman-compose -f compose.yaml down -v
pnpm db:up
pnpm db:migrate
pnpm db:seed
```

Quality gate:

```bash
pnpm typecheck
pnpm lint
pnpm test
```

Dataset scraping contoh (`data/kos.json`, `tools/scrape_kos.py`) berada di luar repo ini dan belum diimpor pada Slice 0. Import listing adalah scope Slice 1.
