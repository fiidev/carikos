# 11. Assumptions & Decisions

Dokumen ini memisahkan keputusan yang sudah ada dari asumsi teknis dan hal yang masih harus diputuskan. Agent tidak boleh mengubah status keputusan secara diam-diam.

## 1. Keputusan produk yang sudah menjadi dasar

| Topik | Keputusan |
|---|---|
| Model produk | Marketplace kos bulanan/tahunan untuk pelajar SMA/SMK dan mahasiswa. Bukan penginapan harian. |
| Fokus awal | Satu area terlebih dahulu; Malang menjadi kandidat/fokus awal. |
| Entry point | Search-first, tanpa landing page marketing terpisah untuk pencari. |
| Pembeda | Pencarian bahasa natural dengan pemisahan hard requirements dan soft preferences. |
| Metode pencarian | Hybrid: filter database + ranking preferensi; LLM mem-parse query, bukan menentukan fakta/cocok. |
| Jalur booking | Setelah pembayaran simulasi, pencari memilih survei atau langsung. |
| Survei | Kode membuktikan kehadiran; keputusan cocok/tidak cocok tetap milik pencari. |
| Dana | Demo memakai ledger escrow simulasi; tidak ada uang sungguhan. |
| Minor | Persetujuan/keterlibatan wali menjadi bagian alur. |
| Dokumentasi | Markdown berada di `docs/`; agent harus membaca dokumen sesuai slice. |

## 2. Asumsi teknis untuk memulai

| ID | Asumsi | Alasan | Konsekuensi jika berubah |
|---|---|---|---|
| A-01 | Next.js 16 App Router + TypeScript strict | Konsisten dengan arahan awal dan kebutuhan fullstack demo. | Periksa ulang API framework dan struktur. |
| A-02 | PostgreSQL | Mendukung transaksi, constraint, dan opsi vector extension. | ERD/migrasi perlu disesuaikan. |
| A-03 | Drizzle ORM | SQL lebih eksplisit untuk constraint dan ledger. | Pilih satu ORM sebelum Slice 0; jangan campur ORM. |
| A-04 | Zod untuk boundary validation | Kontrak input/output eksplisit. | Ganti seluruh schema secara konsisten jika berubah. |
| A-05 | Vitest untuk domain tests | Cepat untuk pure functions dan table-driven tests. | Sesuaikan scripts dan test conventions. |
| A-06 | AI parser dapat memakai provider nyata dengan mock fallback | Demo tetap dapat berjalan saat provider unavailable. | Tentukan provider/model dan kebijakan data sebelum integrasi. |
| A-07 | Embedding/vector search bukan kebutuhan awal | Atribut kos terstruktur lebih penting untuk akurasi. | Tambah pgvector setelah benchmark mendukung. |

Asumsi ini boleh dipakai untuk Slice 0, tetapi harus dikonfirmasi pemilik produk sebelum investasi waktu besar atau integrasi berbayar.

### Keputusan teknis yang sudah diselesaikan

| ID | Keputusan | Tanggal | Catatan |
|---|---|---|---|
| D-01 | Jam demo disimpan pada tabel singleton `demo_clock` (`id` selalu 1, kolom `demo_now` bertipe `timestamptz`) dan dibaca runtime lewat `clock.now()`. | 2026-12-16 | Disetujui pemilik proyek untuk Slice 0; lihat `04-erd.md` dan `07-tech-stack.md`. |

## 3. Keputusan bisnis yang belum final

ID di tabel ini mengikuti `OPEN-QUESTIONS.md` agar tidak ada nomor ganda.

| ID | Pertanyaan | Dampak |
|---|---|---|
| Q-01 | Apakah pembayaran harus selalu dilakukan sebelum survei, atau perlu opsi survei sebelum bayar? | Konversi, risiko no-show, dan kepercayaan pengguna. |
| Q-02 | Bagaimana kebijakan pembatalan setelah pencari menyatakan kos cocok tetapi belum check-in? | Refund, perlindungan pemilik, dan dispute. |
| Q-03 | Apakah deposit masuk ke total hold yang sama dan kapan dikembalikan? | Ledger dan lifecycle setelah masa sewa. |
| Q-04 | Berapa service fee dan komisi pemilik? Siapa yang membayar? | Harga transparan dan unit economics. |
| Q-05 | Apa definisi “tidak sesuai secara material” untuk refund jalur langsung? | Konsistensi keputusan admin. |
| Q-06 | Apa bentuk persetujuan wali untuk minor, dan apakah wali wajib hadir saat survei? | UX, legal, dan operasional survei. |
| Q-07 | Kapan kamar dikunci: saat pemilik menerima permintaan atau setelah payment intent dibuat? | Keadilan hold, ketersediaan kamar, dan risiko double-booking. |
| Q-08 | Apakah pencari dapat membayar untuk beberapa bulan sekaligus pada MVP? | Perhitungan harga, refund, dan risiko. |
| Q-10 | Apa standar verifikasi listing dan kapan badge “Terverifikasi” boleh ditampilkan? | Kepercayaan dan biaya operasional. |
| Q-14 | Apakah pemilik boleh menerima beberapa permintaan untuk kamar dan tanggal yang sama sebelum pembayaran? | Keadilan hold dan ketersediaan. |

## 4. Legal dan operasional sebelum produksi

- Model penahanan dana, escrow, payment flow, dan payout harus ditinjau ahli hukum dan dijalankan melalui mitra berizin yang sesuai di Indonesia.
- Pengumpulan data anak/minor, persetujuan wali, data identitas, retensi, dan akses data perlu tinjauan privasi serta hukum.
- Verifikasi pemilik dan properti membutuhkan SOP, bukti, proses banding, dan penanganan listing palsu.
- Ketentuan sewa, deposit, pembatalan, dan sengketa harus diselaraskan dengan kontrak pemilik-penyewa.
- Tidak satu pun hal di atas dianggap selesai hanya karena simulasi demo berjalan.

## 5. Cara mengubah keputusan

Setiap perubahan harus mencatat:
1. ID keputusan/pertanyaan;
2. keputusan baru dan tanggal;
3. alasan;
4. dokumen yang terdampak;
5. migration/test yang perlu diperbarui.

Jangan menyunting aturan inti hanya untuk membuat satu skenario demo lolos. Perbarui state machine, business rules, ERD, API, dan tests secara konsisten.
