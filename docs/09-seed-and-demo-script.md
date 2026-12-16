# 09. Seed Data & Demo Script

Seed harus membuat demo terasa hidup tanpa menyamar sebagai data listing nyata. Gunakan nama, alamat, pemilik, dan kontak fiktif. Lokasi sekolah/kampus hanya dimasukkan jika sudah diverifikasi secara manual.

## 1. Tujuan seed

- Memiliki cukup variasi listing untuk menunjukkan bahwa AI memahami preferensi, bukan sekadar mencocokkan kata.
- Memiliki data lengkap dan data yang sengaja belum diketahui untuk menunjukkan transparansi `Belum jelas`.
- Mendukung alur normal dan setidaknya dua kondisi non-ideal.
- Dapat dijalankan berulang tanpa duplikasi.

## 2. Data listing minimum

Buat minimal 8 listing fiktif dengan variasi berikut:

| Listing seed | Gender | Harga/bulan | Wi-Fi | AC | Jam malam | Pemilik tinggal di lokasi | Catatan |
|---|---|---:|---|---|---|---|---|
| `kos-01` | Putra | 1.150.000 | Ya | Ya | Tidak ada | Tidak | Match kuat query contoh. |
| `kos-02` | Putra | 950.000 | Ya | Tidak | 22.00 | Ya | Harga cocok, beberapa preferensi mismatch. |
| `kos-03` | Putra | 1.300.000 | Ya | Ya | Tidak diketahui | Tidak diketahui | Di atas budget, unknown. |
| `kos-04` | Putri | 1.100.000 | Ya | Ya | Tidak ada | Tidak | Gender mismatch untuk query putra. |
| `kos-05` | Campur | 1.200.000 | Ya | Ya | Tidak ada | Tidak | Aturan gender perlu dipahami secara eksplisit. |
| `kos-06` | Putra | 1.000.000 | Tidak diketahui | Ya | Tidak diketahui | Tidak | Menunjukkan data belum lengkap. |
| `kos-07` | Putra | 1.450.000 | Ya | Ya | Tidak ada | Tidak | Harga mismatch. |
| `kos-08` | Putra | 1.100.000 | Ya | Ya | Tidak ada | Tidak | Kamar sedang tidak tersedia pada tanggal demo. |

Data ini adalah fixture uji, bukan representasi harga pasar Malang.

## 3. Seed pendukung

- 4 pemilik fiktif.
- 3 pencari: satu dewasa, satu di bawah 18 tahun dengan wali demo, satu persona untuk skenario no-show.
- 1 wali fiktif.
- 1 admin demo.
- 8 listing dan minimal 10 kamar.
- Amenity dictionary dan listing amenities.
- 3 query benchmark awal dan 15 query benchmark final di `06-search-spec.md`.
- `seed/places.json` hanya berisi tempat yang diverifikasi manual; jangan mengisi koordinat perkiraan.

Gunakan seed key stabil agar `pnpm db:seed` idempoten. Jangan gunakan nomor telepon atau rekening sungguhan.

## 4. Skrip demo investor (5 menit)

### Skenario A — Nilai utama: search sampai booking

1. Masuk `/demo` sebagai pencari.
2. Masukkan: “Kos putra dekat SMK Telkom Malang, maksimal 1,2 juta, ada wifi dan AC, nggak ada jam malam, jangan gabung sama bapak/ibu kos.”
3. Tunjukkan interpretasi AI: budget, gender, Wi-Fi, AC sebagai hard; jam malam dan pemilik tinggal di lokasi sebagai preferensi.
4. Tunjukkan bahwa user dapat mengedit interpretasi.
5. Tampilkan listing yang lolos hard filters, alasan `Cocok`, serta `Belum jelas` jika data kosong.
6. Buka detail kos dan ajukan sewa.
7. Masuk sebagai pemilik; terima permintaan.
8. Kembali sebagai pencari; lakukan pembayaran simulasi.
9. Tunjukkan ledger `HOLD` dan timeline booking.

### Skenario B — Survei dan check-in

1. Pilih jalur survei.
2. Pemilik menyetujui jadwal.
3. Verifikasi kode survei.
4. Pencari menyatakan cocok.
5. Majukan jam demo sampai tanggal masuk.
6. Pencari check-in.
7. Tunjukkan countdown release dan ledger.
8. Majukan jam; `runDueJobs()` memproses release jika tidak ada dispute.
9. Tunjukkan ledger `RELEASE` dan status `COMPLETED`.

### Skenario C — Pemilik tidak merespons

1. Buat booking kedua pada listing lain.
2. Jangan merespons sebagai pemilik.
3. Majukan jam melewati `OWNER_RESPONSE_HOURS`.
4. Jalankan due jobs.
5. Tunjukkan status `EXPIRED`, hold kamar dilepas, dan tidak ada dana tertahan.

### Skenario D — Dispute menghentikan release (cadangan)

1. Gunakan booking yang sudah `CHECKED_IN`.
2. Buka dispute dalam jendela perlindungan.
3. Majukan jam melewati jadwal release.
4. Tunjukkan bahwa dana tetap held karena dispute aktif.
5. Login sebagai admin dan putuskan refund atau release.
6. Tunjukkan alasan keputusan dan ledger.

## 5. Checklist sebelum demo

- [ ] Reset database dan jalankan seed dari kondisi kosong.
- [ ] Jalankan `pnpm typecheck`, `pnpm lint`, `pnpm test`.
- [ ] Pastikan query contoh menghasilkan interpretasi yang benar.
- [ ] Pastikan listing unknown tidak diklaim cocok.
- [ ] Pastikan pembayaran gagal tidak membuat `HOLD`.
- [ ] Pastikan pembayaran sukses hanya membuat satu `HOLD`.
- [ ] Pastikan jam virtual dan due jobs berjalan.
- [ ] Pastikan dispute memblokir release.
- [ ] Pastikan data di layar seluruhnya fiktif.
- [ ] Siapkan reset demo satu perintah.
