# 01. PRD: Platform Kos Pelajar (Demo)

## Ringkasan
Marketplace kos bulanan untuk pelajar SMA/SMK dan mahasiswa. Pembeda utama: **pencarian dengan bahasa sendiri** (AI, berbasis makna) dan **UI sederhana**. Transaksi aman lewat **escrow**: dana ditahan platform dan baru cair ke pemilik setelah penyewa check-in.

Dokumen ini untuk **demo investor**. Yang dinilai adalah alur yang bisa dibayangkan dan dirasakan, bukan kelengkapan produksi.

## Masalah
1. Filter platform yang ada tidak menangkap hal yang paling menentukan bagi pelajar: jam malam, gabung pemilik atau tidak, boleh bawa tamu. Pencari harus membaca deskripsi satu per satu.
2. Pencari takut tertipu atau kos tidak sesuai iklan. Pemilik takut kamar dikunci lalu pencari batal.
3. Yang memutuskan sering orang tua, sedangkan banyak pencari belum 18 tahun.

## Solusi
- Cari dengan kalimat bebas. Hasil disertai alasan "Cocok" dan "Belum jelas", dan pencari bisa bertanya ke pemilik untuk info yang kosong.
- Bayar dulu, dana ditahan. Pencari boleh survei atau langsung, dan punya pengaman refund di kedua jalur.
- Alur khusus pelajar di bawah 18 tahun: persetujuan wali.

## Persona
| Persona | Kebutuhan |
|---|---|
| Pencari (pelajar atau mahasiswa) | Menemukan kos sesuai gaya hidup, cepat, tanpa ribet |
| Wali / orang tua | Yakin aman, menyetujui, dan membayar |
| Pemilik kos | Kamar terisi, uang pasti masuk, minim negosiasi bolak-balik |
| Admin (demo) | Memutuskan komplain |

## Tujuan demo (5 menit)
Investor dapat melihat berurutan: (1) cari dengan bahasa natural dan hasil yang menjelaskan alasannya, (2) bayar dengan dana ditahan, (3) pemilik menerima di dashboard, (4) survei dengan kode verifikasi, (5) check-in lalu dana cair dengan ledger yang jelas, (6) kondisi non-ideal: pemilik tidak merespons lalu refund otomatis.

## Scope
| Prioritas | Fitur |
|---|---|
| P0 | Pencarian AI + alasan kecocokan, detail kos, booking, pembayaran simulasi, escrow ledger, terima/tolak pemilik, jalur survei dan jalur langsung, kode survei, check-in, pencairan, refund otomatis, panel kontrol demo (jam virtual), notifikasi in-app |
| P1 | Alur wali untuk di bawah 18 tahun, komplain dan keputusan admin, tombol "Tanya pemilik", dashboard pemilik untuk edit atribut kos, akhir sewa dan deposit |
| P2 | Tagihan bulanan, review, filter pembatas nomor HP di chat, survei video call |

## Non-goals
Pembayaran dan payout sungguhan, KYC sungguhan, auth sungguhan, aplikasi mobile native, verifikasi lapangan, notifikasi WhatsApp, multi-kota, moderasi konten, kepatuhan regulasi pembayaran.

## Kriteria sukses demo
- Tiga skrip di `09-seed-and-demo-script.md` berjalan dari awal sampai akhir tanpa error.
- Benchmark pencarian di `06-search-spec.md` lolos.
- Setiap perpindahan uang terlihat di ledger dan timeline booking.

## Hipotesis model bisnis (belum diuji, hanya ledger yang dicatat di demo)
Komisi dari pemilik saat pencairan, promosi listing berbayar, layanan manajemen tagihan.

## Risiko yang perlu diceritakan ke investor
Pemilik dan penyewa memindahkan transaksi ke luar platform (leakage), cold start jumlah listing, kelengkapan data atribut kos, dan regulasi penahanan dana di Indonesia (perlu mitra berlisensi dan dicek ahli hukum).

## Glosarium
Escrow: dana ditahan platform. Hold: kamar dikunci sementara. Check-in: penyewa mengonfirmasi sudah masuk. Release: dana diteruskan ke pemilik.
