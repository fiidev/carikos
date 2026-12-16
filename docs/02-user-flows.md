# 02. User Flows

Dokumen ini menjelaskan alur yang perlu terlihat dan bisa diuji di demo. Detail status tetap mengikuti `03-state-machine.md`; aturan angka dan kebijakan mengikuti `05-business-rules.md`.

## 1. Pencari kos

```mermaid
flowchart TD
    A[Beranda: kolom pencarian] --> B[Masukkan kebutuhan dengan bahasa sendiri]
    B --> C[AI parse kebutuhan]
    C --> D[Tampilkan interpretasi: wajib dan preferensi]
    D --> E{Pencari setuju?}
    E -- Edit --> C
    E -- Lanjut --> F[Filter terstruktur dan ranking]
    F --> G[Hasil + alasan Cocok / Belum jelas]
    G --> H[Pilih detail kos]
    H --> I[Ajukan sewa: tanggal mulai dan durasi]
    I --> J{Usia di bawah 18?}
    J -- Ya --> K[Minta persetujuan wali]
    K --> L{Disetujui?}
    L -- Tidak --> X[Booking dibatalkan]
    L -- Ya --> M[Permintaan dikirim ke pemilik]
    J -- Tidak --> M
    M --> N{Pemilik merespons sebelum batas waktu?}
    N -- Tidak --> X
    N -- Menolak --> X
    N -- Menerima --> O[Bayar simulasi]
    O --> P{Pembayaran berhasil?}
    P -- Tidak / kedaluwarsa --> X
    P -- Ya --> Q[Dana berstatus HELD di ledger demo]
    Q --> R{Pilih cara lanjut}
    R -- Survei --> S[Ajukan jadwal survei]
    S --> T[Pemilik konfirmasi jadwal]
    T --> U[Survei dan verifikasi kode]
    U --> V{Pencari menyatakan cocok?}
    V -- Tidak --> W[Ajukan refund / review admin bila disengketakan]
    V -- Ya --> Y[Menunggu tanggal masuk]
    R -- Langsung --> Y
    Y --> Z[Check-in oleh pencari]
    Z --> AA{Komplain dalam jendela perlindungan?}
    AA -- Ya --> AB[Dispute: dana dibekukan]
    AB --> AC[Admin putuskan refund / release]
    AA -- Tidak --> AD[Release dana sesuai jadwal]
    AC --> AE[Selesai]
    AD --> AE
```

## 2. Pemilik kos

```mermaid
flowchart TD
    A[Masuk sebagai pemilik melalui /demo] --> B[Lengkapi profil pemilik]
    B --> C[Isi data kos dan kamar]
    C --> D[Isi atribut terstruktur, harga, foto, aturan]
    D --> E[Simpan listing]
    E --> F[Terima permintaan sewa]
    F --> G{Terima sebelum SLA?}
    G -- Tidak ada respons --> H[Booking kedaluwarsa]
    G -- Tolak --> I[Booking ditolak]
    G -- Terima --> J[Menunggu pembayaran pencari]
    J --> K{Pembayaran masuk sebelum expiry?}
    K -- Tidak --> L[Hold kamar dilepas]
    K -- Ya --> M[Booking aktif dan dana HELD]
    M --> N{Pencari memilih survei?}
    N -- Ya --> O[Konfirmasi jadwal survei]
    O --> P[Verifikasi kode kehadiran]
    P --> Q[Tunggu keputusan pencari]
    N -- Tidak --> R[Tunggu check-in]
    Q --> R
    R --> S[Terima notifikasi check-in / dispute]
    S --> T{Ada dispute aktif?}
    T -- Ya --> U[Menunggu keputusan admin]
    T -- Tidak --> V[Release otomatis / manual sesuai aturan]
    U --> W[Hasil keputusan admin]
    V --> X[Ledger menunjukkan pencairan]
    W --> X
```

## 3. Aliran uang demo

```mermaid
flowchart LR
    A[Pencari menekan Bayar] --> B[Payment intent: PENDING]
    B --> C{Simulasi berhasil?}
    C -- Tidak --> D[FAILED / EXPIRED]
    C -- Ya --> E[Escrow entry: HOLD]
    E --> F{Hasil booking}
    F -- Refund --> G[Escrow entry: REFUND]
    F -- Layak dicairkan --> H[Escrow entry: RELEASE]
    F -- Sengketa --> I[Saldo tetap HELD]
    I --> J[Keputusan admin]
    J --> G
    J --> H
```

Catatan: ledger adalah catatan simulasi internal, bukan rekening penampungan dan bukan bukti bahwa produk sudah memiliki layanan escrow berizin.

## 4. Alur survei

1. Pencari memilih opsi survei setelah pembayaran simulasi berhasil.
2. Pencari mengusulkan slot waktu yang tersedia.
3. Pemilik menerima atau menolak slot. Jika ditolak, pencari dapat mengusulkan slot lain selama booking belum kedaluwarsa.
4. Saat bertemu, pemilik memasukkan kode yang ditampilkan pencari (atau pencari memindai QR pada implementasi lanjutan).
5. Sistem mencatat kehadiran kedua pihak dan waktu verifikasi.
6. Kehadiran tidak berarti pencari menyatakan kos cocok. Keputusan cocok/tidak cocok tetap dilakukan pencari.
7. Jika cocok, booking menunggu check-in. Jika tidak cocok, pencari dapat meminta refund sesuai aturan.

## 5. Alur wali untuk pencari di bawah 18 tahun

```mermaid
flowchart TD
    A[Pencari mengisi tanggal lahir] --> B{Usia < 18?}
    B -- Tidak --> C[Lanjut sesuai alur biasa]
    B -- Ya --> D[Isi nama dan kontak wali]
    D --> E[Kirim tautan persetujuan demo]
    E --> F{Wali menyetujui?}
    F -- Tidak / kedaluwarsa --> G[Booking tidak dilanjutkan]
    F -- Ya --> H[Catat persetujuan dan waktu]
    H --> I[Lanjut ke permintaan pemilik]
```

Demo hanya mensimulasikan persetujuan. Jangan mengumpulkan atau menampilkan data KTP, foto identitas, atau nomor sensitif sungguhan.

## 6. Kondisi non-ideal yang wajib punya jalur

| Kondisi | Perilaku yang diharapkan |
|---|---|
| Pemilik tidak merespons | Booking kedaluwarsa; hold kamar dilepas; jika belum dibayar tidak ada ledger uang. |
| Pemilik menolak | Booking ditolak; pencari diberi alasan singkat bila tersedia. |
| Pencari tidak membayar | Payment intent kedaluwarsa; kamar kembali tersedia. |
| Pembayaran simulasi gagal | Tidak membuat entry `HOLD`. |
| Slot survei ditolak | Pencari dapat mengusulkan slot lain. |
| Pemilik / pencari tidak hadir | Catat no-show; jangan otomatis menganggap survei berhasil. Jalur refund atau penjadwalan ulang mengikuti aturan. |
| Kode survei salah/kedaluwarsa | Kehadiran tidak terverifikasi; percobaan dicatat. |
| Pencari menyatakan tidak cocok | Ajukan refund; bila pemilik menyanggah, masuk review admin. |
| Pencari tidak check-in | Jalankan fallback hanya sesuai status dan aturan; jangan release jika dispute aktif. |
| Listing berbeda secara material | Pencari dapat membuka dispute dan mengirim bukti. |
| Wali tidak menyetujui | Booking tidak diteruskan. |
| Dua pencari memilih kamar sama | Hanya satu hold aktif yang dapat mengunci kamar pada rentang tanggal yang bertabrakan. |

## 7. Batas demo

- `/demo` menyediakan pemilih persona pencari, pemilik, wali, dan admin. Ini bukan autentikasi.
- Jam virtual menggerakkan SLA, expiry, refund window, dan release. Tidak memakai timer browser sebagai sumber kebenaran.
- Pembayaran, notifikasi, dan persetujuan wali adalah simulasi.
- Perubahan status dan pergerakan uang harus terlihat di timeline dan ledger.
