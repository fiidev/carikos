# 05. Business Rules

Semua angka di dokumen ini adalah **default demo** agar alur dapat diuji. Angka bukan keputusan bisnis final dan harus dipusatkan di `src/domain/config.ts`.

## 1. Prinsip aturan

1. Keamanan pencari dan kejelasan pemilik harus sama-sama dijaga.
2. Uang tidak boleh berpindah hanya karena UI menampilkan tombol berhasil.
3. Informasi yang belum diverifikasi ditampilkan sebagai belum diketahui, bukan diasumsikan aman atau tersedia.
4. Untuk pencari di bawah 18 tahun, persetujuan wali merupakan prasyarat demo sebelum booking diteruskan.
5. Dispute yang aktif selalu menghentikan release otomatis.

## 2. Timer default demo

| Konfigurasi | Default | Catatan |
|---|---:|---|
| `OWNER_RESPONSE_HOURS` | 24 jam | Pemilik menerima/menolak permintaan. |
| `PAYMENT_EXPIRY_MINUTES` | 30 menit | Dimulai setelah pemilik menerima. |
| `GUARDIAN_CONSENT_HOURS` | 24 jam | Persetujuan wali sebelum expiry. |
| `SURVEY_CONFIRMATION_HOURS` | 24 jam | Pemilik merespons usulan jadwal. |
| `SURVEY_CODE_VALID_MINUTES` | 30 menit | Jendela verifikasi kehadiran. |
| `DIRECT_POST_CHECKIN_REFUND_HOURS` | 24 jam | Perlindungan jalur langsung; tunduk bukti dan keputusan bila disengketakan. |
| `RELEASE_AFTER_CHECKIN_HOURS` | 24 jam | Release otomatis jika tidak ada dispute. |
| `AUTO_RELEASE_FALLBACK_DAYS` | 7 hari | Jika pencari tidak check-in, fallback dihitung dari tanggal mulai sewa; hanya tanpa dispute aktif dan setelah peringatan in-app. |

Jam demo dapat dimajukan melalui panel admin. Semua job harus idempoten dan memanggil `clock.now()`.

## 3. Harga dan pembayaran

- Semua nominal disimpan sebagai integer rupiah (`bigint` di database; tipe aplikasi harus aman dari overflow).
- Total booking adalah snapshot: `rent_amount + deposit_amount + service_fee` sesuai kebijakan durasi yang ditampilkan sebelum konfirmasi.
- Demo P0 dapat menggunakan satu bulan sewa sebagai nominal awal; durasi yang lebih panjang tetap harus menghitung total secara eksplisit.
- Pembayaran sukses hanya terjadi melalui adapter `DEMO` dan aksi server tervalidasi.
- Payment intent `FAILED` atau `EXPIRED` tidak boleh membuat ledger `HOLD`.
- Satu payment intent sukses hanya boleh membuat satu `HOLD`.
- Release dan refund tidak boleh melebihi saldo held.
- Komisi platform belum diputuskan. Pada demo, catat `platform_fee` sebagai 0 atau konfigurasi eksplisit; jangan menyembunyikan potongan dari pemilik.

## 4. Hold kamar dan konfirmasi

- Permintaan booking tidak langsung berarti kamar sudah dipesan.
- Setelah pemilik menerima, kamar di-hold sementara sampai pembayaran expiry.
- Jika pemilik tidak merespons dalam SLA, status menjadi `EXPIRED` dan kamar tidak lagi di-hold.
- Jika pembayaran gagal/kedaluwarsa, kamar dilepas.
- Jika dua booking bersaing untuk kamar dan tanggal yang overlap, hanya transaksi pertama yang berhasil mengunci slot. Permintaan lain mendapat error `ROOM_UNAVAILABLE`.
- Harga dan deposit di-snapshot ketika booking dibuat agar perubahan listing tidak mengubah tagihan lama.

Catatan Q-07: aturan hold kamar saat pemilik menerima permintaan di atas adalah draft perilaku saat ini. Waktu penguncian kamar masih pertanyaan terbuka Q-07 di `OPEN-QUESTIONS.md` dan harus dikonfirmasi sebelum implementasi Slice 4.

## 5. Jalur survei

- Survei dipilih setelah pembayaran sukses dan dana tercatat held.
- Pemilik mengonfirmasi jadwal; kehadiran diverifikasi dengan kode sekali pakai.
- Kode tidak boleh dapat digunakan ulang dan tidak boleh ditampilkan di log.
- Kode valid membuktikan kehadiran, bukan persetujuan bahwa kos cocok.
- Pencari yang menyatakan `NOT_SUITABLE` dapat meminta refund penuh sebelum menyatakan cocok. Jika pemilik menyanggah atau ada dugaan penyalahgunaan, booking masuk dispute dan admin memutuskan.
- Pencari yang menyatakan `SUITABLE` masuk status menunggu tanggal masuk. Setelah itu, pembatalan karena berubah pikiran tidak otomatis mendapat refund penuh; perlakuan pembatalan setelah persetujuan cocok masih menjadi keputusan produk terbuka.
- Jika pemilik no-show, pencari dapat menjadwalkan ulang atau membuka permintaan refund. Jika pencari no-show, pemilik dapat mengusulkan jadwal ulang; tidak otomatis menganggap kos telah disetujui.

## 6. Jalur langsung

- Pencari boleh melewati survei.
- Setelah check-in, tersedia jendela perlindungan default 24 jam untuk melaporkan kondisi yang tidak sesuai secara material.
- Komplain harus menyebut kategori dan deskripsi; bukti foto dapat dilampirkan pada pengembangan berikutnya. Demo dapat menerima catatan teks dan bukti dummy.
- Komplain dalam jendela perlindungan membuat status `DISPUTED` dan menahan release.
- Tanpa komplain, release dilakukan 24 jam setelah check-in. Jika pencari tidak pernah menekan check-in, fallback demo berjalan pada `start_date + 7 hari`: sistem menyelesaikan booking dan membuat ledger release hanya jika tidak ada dispute aktif serta peringatan in-app telah ditampilkan. Ini aturan simulasi yang perlu divalidasi sebelum produksi karena risikonya lebih tinggi bagi pencari.

## 7. Refund dan dispute

| Situasi | Default demo |
|---|---|
| Wali menolak / pemilik menolak / pemilik tidak merespons | Tidak ada pembayaran atau full refund jika pembayaran telah terjadi akibat race condition. |
| Pembayaran gagal/kedaluwarsa | Tidak ada `HOLD`; booking expiry. |
| Tidak cocok setelah survei, sebelum menyatakan cocok | Full refund setelah validasi; dispute jika disengketakan. |
| Jalur langsung: komplain material dalam 24 jam setelah check-in | Dana dibekukan; admin memilih refund atau release. |
| Komplain setelah jendela perlindungan | Tidak otomatis refund; dapat ditinjau admin jika ada indikasi pelanggaran. |
| Pembatalan setelah menyatakan cocok tetapi sebelum check-in | Belum ada kebijakan final; admin/demo menggunakan keputusan eksplisit, bukan aturan otomatis. |
| Listing tidak sesuai fakta material | Prioritaskan review dan bukti; admin dapat memutus refund penuh. |

Tidak ada tier refund persentase yang dikunci pada versi ini. Jangan mengarang skala 100/50/0. Tambahkan tier hanya setelah pemilik produk menyetujui contoh kasus, konsekuensi ke pemilik, dan mekanisme pembuktiannya.

## 8. Aturan wali dan usia

- Usia dihitung dari `date_of_birth` terhadap tanggal booking menggunakan zona waktu bisnis yang konsisten.
- Jika usia di bawah 18 tahun, guardian consent berstatus `APPROVED` diperlukan sebelum permintaan dikirim ke pemilik.
- Wali dapat menjadi persona demo tersendiri. Jangan mengirim SMS/WhatsApp/email sungguhan.
- Pada jalur survei, UI harus mengingatkan agar wali ikut atau mendampingi. Kewajiban kehadiran wali secara hukum belum ditetapkan dan harus ditinjau ahli sebelum produksi.
- Jangan menyimpan dokumen identitas asli pada demo.

## 9. Verifikasi dan kualitas listing

- Status `VERIFIED` pada seed hanya penanda demo, bukan hasil KYC.
- Pemilik wajib mengisi atribut terstruktur yang digunakan pencarian: gender policy, jam malam, pemilik tinggal di lokasi, aturan tamu, kamar mandi, fasilitas, harga, ukuran kamar jika diketahui.
- Nilai `UNKNOWN`/`NULL` berbeda dari `false`. Contoh: belum diketahui ada jam malam bukan berarti tidak ada jam malam.
- Hanya atribut yang tersimpan dan memiliki provenance yang layak dapat dipakai sebagai alasan kecocokan.
- Data alamat dan tempat harus berasal dari input manual terverifikasi atau `seed/places.json`.

## 10. Anti-leakage

- Demo menampilkan manfaat transaksi dalam platform: bukti pembayaran, perlindungan komplain, riwayat, dan status booking yang jelas.
- Jangan membuat klaim bahwa chat bisa sepenuhnya mencegah transaksi di luar platform.
- Pembatasan nomor HP di chat berada di P2; jangan mengorbankan komunikasi penting demi memaksa transaksi.
- Keberhasilan anti-leakage harus diukur melalui data produk pada tahap pilot, bukan diasumsikan.

## 11. Pusat konfigurasi

Semua timer, batas, dan bobot harus didefinisikan sekali di `src/domain/config.ts`, disertai nama yang sama dengan tabel di atas. Tes harus menggunakan konfigurasi yang dapat diinjeksi agar tidak menunggu waktu nyata.
