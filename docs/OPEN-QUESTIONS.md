# Open Questions

Daftar ini menampung keputusan yang belum final. Coding agent boleh mengusulkan jawaban, tetapi tidak boleh mengubahnya menjadi keputusan produk tanpa persetujuan pemilik proyek.

## Prioritas sebelum implementasi transaksi

- [ ] Q-01 — Apakah survei harus dilakukan setelah pembayaran, atau boleh dilakukan sebelum pembayaran?
- [ ] Q-02 — Bagaimana pembatalan setelah pencari menyatakan kos cocok tetapi sebelum check-in?
- [ ] Q-03 — Apakah deposit termasuk dana held, dan bagaimana proses pengembaliannya?
- [ ] Q-04 — Service fee/komisi: nominal, pihak pembayar, dan waktu pemotongan?
- [ ] Q-05 — Definisi kondisi “tidak sesuai secara material” pada jalur langsung?
- [ ] Q-06 — Apa bentuk persetujuan wali untuk minor, dan apakah wali harus hadir saat survei?
- [ ] Q-07 — Kapan kamar dikunci: saat pemilik menerima permintaan atau setelah payment intent dibuat?
  - Catatan: `03-state-machine.md` dan `05-business-rules.md` saat ini menggambarkan hold kamar saat pemilik menerima (`PENDING_OWNER -> PENDING_PAYMENT`). Itu perilaku draft yang belum menjadi keputusan final; implementasi Slice 4 tidak boleh menganggapnya final tanpa konfirmasi produk.
- [ ] Q-08 — Apakah harga sewa di muka untuk durasi lebih dari satu bulan masuk demo?
- [ ] Q-14 — Apakah pemilik boleh menerima beberapa permintaan untuk kamar dan tanggal yang sama sebelum pembayaran?

## Prioritas sebelum produksi

- [ ] Q-09 — Mitra payment berizin dan model penahanan dana yang sah.
- [ ] Q-10 — SOP verifikasi identitas pemilik dan keaslian listing.
- [ ] Q-11 — Kebijakan privasi, retensi data, dan perlindungan data anak.
- [ ] Q-12 — Kontrak sewa, deposit, pembatalan, dan mekanisme dispute.
- [ ] Q-13 — Kebijakan anti-leakage yang tidak menghambat komunikasi aman.

## Catatan agent

Jika sebuah pertanyaan memblokir slice aktif:
1. Jelaskan pilihan yang tersedia beserta dampaknya.
2. Pilih asumsi paling sederhana hanya untuk melanjutkan demo lokal.
3. Tandai asumsi di kode dengan `// ASSUMPTION:`.
4. Jangan mengubah pertanyaan menjadi keputusan permanen.
