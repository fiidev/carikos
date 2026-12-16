# 03. State Machine

Dokumen ini adalah sumber kebenaran status booking. Implementasi wajib memusatkan semua perubahan status melalui `transition()` di `src/domain/booking/machine.ts`.

## 1. Prinsip

- Status booking, status payment intent, dan status ledger adalah tiga hal berbeda. Jangan digabung menjadi satu kolom.
- Setiap transisi booking harus menghasilkan `booking_events`.
- Transisi yang mengubah posisi dana harus menghasilkan `escrow_entries` dalam transaksi database yang sama.
- Semua transisi harus memeriksa status asal, aktor, syarat, dan idempotency key.
- `DISPUTED` menghentikan release otomatis sampai dispute selesai.
- Survei bukan status booking tersendiri; survei memiliki lifecycle sendiri agar booking tidak kehilangan status pembayaran atau jadwal sewanya.

## 2. Status booking

| Status | Makna |
|---|---|
| `PENDING_GUARDIAN` | Persetujuan wali dibutuhkan sebelum permintaan dikirim ke pemilik. |
| `PENDING_OWNER` | Menunggu pemilik menerima atau menolak permintaan. |
| `PENDING_PAYMENT` | Pemilik menerima; pencari perlu menyelesaikan pembayaran simulasi. |
| `CONFIRMED` | Pembayaran berhasil dan dana tercatat HELD; booking aktif. |
| `WAITING_MOVE_IN` | Pencari memilih survei dan menyatakan cocok, atau memilih jalur langsung; menunggu tanggal masuk. |
| `CHECKED_IN` | Pencari mengonfirmasi sudah masuk. |
| `DISPUTED` | Ada komplain yang menghentikan proses release/refund otomatis. |
| `COMPLETED` | Dana sudah release dan proses booking demo selesai. |
| `CANCELLED` | Booking berakhir tanpa transaksi dana tertahan yang perlu diselesaikan. |
| `REFUNDED` | Dana booking telah direfund seluruhnya. |
| `REJECTED` | Pemilik menolak permintaan. |
| `EXPIRED` | Batas waktu permintaan/pembayaran terlewati. |

`CANCELLED`, `REFUNDED`, `REJECTED`, `EXPIRED`, dan `COMPLETED` adalah status terminal untuk lifecycle booking demo. Jika ada refund parsial, booking berakhir dengan `REFUNDED` dan nilai refund tercatat di ledger.

## 3. Diagram transisi

```mermaid
stateDiagram-v2
    [*] --> PENDING_GUARDIAN: jika usia < 18
    [*] --> PENDING_OWNER: jika tidak perlu wali
    PENDING_GUARDIAN --> PENDING_OWNER: wali menyetujui
    PENDING_GUARDIAN --> CANCELLED: wali menolak / expiry
    PENDING_OWNER --> PENDING_PAYMENT: pemilik menerima
    PENDING_OWNER --> REJECTED: pemilik menolak
    PENDING_OWNER --> EXPIRED: SLA pemilik habis
    PENDING_PAYMENT --> CONFIRMED: pembayaran berhasil
    PENDING_PAYMENT --> EXPIRED: payment expiry
    PENDING_PAYMENT --> CANCELLED: dibatalkan sebelum pembayaran
    CONFIRMED --> WAITING_MOVE_IN: jalur langsung dipilih / survei dinyatakan cocok
    CONFIRMED --> REFUNDED: refund penuh yang disetujui
    CONFIRMED --> DISPUTED: komplain valid dibuka
    WAITING_MOVE_IN --> CHECKED_IN: pencari check-in
    WAITING_MOVE_IN --> COMPLETED: fallback H+7 dari tanggal masuk, tanpa dispute
    WAITING_MOVE_IN --> REFUNDED: refund disetujui sebelum check-in
    WAITING_MOVE_IN --> DISPUTED: komplain valid dibuka
    CHECKED_IN --> COMPLETED: release dana
    CHECKED_IN --> DISPUTED: komplain dalam jendela perlindungan
    DISPUTED --> REFUNDED: admin memutuskan refund
    DISPUTED --> COMPLETED: admin mengizinkan release
```

## 4. Tabel transisi yang diizinkan

| Dari | Ke | Pemicu | Syarat utama |
|---|---|---|---|
| `PENDING_GUARDIAN` | `PENDING_OWNER` | Wali menyetujui | Persetujuan valid dan belum kedaluwarsa. |
| `PENDING_GUARDIAN` | `CANCELLED` | Wali menolak / expiry | Tidak ada pembayaran. |
| `PENDING_OWNER` | `PENDING_PAYMENT` | Pemilik menerima | Listing masih tersedia; kamar berhasil di-hold. |
| `PENDING_OWNER` | `REJECTED` | Pemilik menolak | Aktor adalah pemilik listing. |
| `PENDING_OWNER` | `EXPIRED` | Job expiry | SLA pemilik lewat. |
| `PENDING_PAYMENT` | `CONFIRMED` | Payment sukses | Payment intent valid; kamar masih ter-hold. Buat ledger `HOLD`. |
| `PENDING_PAYMENT` | `EXPIRED` | Job expiry | Belum ada payment sukses. Lepas hold kamar. |
| `PENDING_PAYMENT` | `CANCELLED` | Pencari membatalkan | Belum ada payment sukses. |
| `CONFIRMED` | `WAITING_MOVE_IN` | Pencari memilih jalur langsung atau menyatakan cocok setelah survei | Untuk jalur survei, booking tetap `CONFIRMED` selama jadwal/keputusan survei belum selesai. Payment masih HELD. |
| `CONFIRMED` | `REFUNDED` | Refund disetujui | Buat ledger `REFUND`; jumlah tidak boleh melebihi saldo held. |
| `CONFIRMED` | `DISPUTED` | Komplain | Alasan dan bukti/penjelasan tercatat. |
| `WAITING_MOVE_IN` | `CHECKED_IN` | Pencari check-in | Tanggal masuk dan booking sesuai. |
| `WAITING_MOVE_IN` | `COMPLETED` | Job fallback H+7 | Hanya setelah `start_date + AUTO_RELEASE_FALLBACK_DAYS`, tidak ada dispute aktif, dan peringatan telah ditampilkan/dikirim di in-app. Buat ledger `RELEASE`; ini fallback demo jika pencari tidak melakukan check-in. |
| `WAITING_MOVE_IN` | `REFUNDED` | Refund disetujui | Mengikuti kebijakan dan keputusan yang berlaku. |
| `WAITING_MOVE_IN` | `DISPUTED` | Komplain | Dana tetap held. |
| `CHECKED_IN` | `COMPLETED` | Release | Tidak ada dispute; syarat release terpenuhi. Buat ledger `RELEASE`. |
| `CHECKED_IN` | `DISPUTED` | Komplain | Masih dalam jendela perlindungan atau ada indikasi pelanggaran material. |
| `DISPUTED` | `REFUNDED` | Admin memutuskan refund | Keputusan admin dan alasan wajib tercatat. |
| `DISPUTED` | `COMPLETED` | Admin memutuskan release | Keputusan admin dan alasan wajib tercatat. |

Transisi lain harus ditolak dengan error `INVALID_TRANSITION`. Tidak ada transisi langsung dari status terminal.

Catatan Q-07: syarat “kamar berhasil di-hold” pada transisi `PENDING_OWNER -> PENDING_PAYMENT` menggambarkan draft perilaku saat ini. Waktu penguncian kamar (saat pemilik menerima atau setelah payment intent dibuat) masih pertanyaan terbuka Q-07 di `OPEN-QUESTIONS.md` dan belum menjadi keputusan final.

## 5. Status survei

| Status | Makna |
|---|---|
| `REQUESTED` | Pencari mengusulkan slot. |
| `SCHEDULED` | Pemilik menyetujui slot. |
| `ATTENDED` | Kode kehadiran valid diverifikasi. |
| `TENANT_NO_SHOW` | Pencari tidak hadir. |
| `OWNER_NO_SHOW` | Pemilik tidak hadir. |
| `CANCELLED` | Jadwal dibatalkan. |
| `RESCHEDULE_REQUIRED` | Jadwal perlu diulang. |

Keputusan pencari setelah survei disimpan terpisah: `PENDING`, `SUITABLE`, atau `NOT_SUITABLE`. `SUITABLE` mengarahkan booking ke `WAITING_MOVE_IN`; `NOT_SUITABLE` membuka proses refund, bukan otomatis memindahkan dana tanpa validasi aturan.

## 6. Status payment intent dan ledger

**Payment intent**: `PENDING`, `SUCCEEDED`, `FAILED`, `EXPIRED`.

**Escrow entry type**: `HOLD`, `RELEASE`, `REFUND`, `ADJUSTMENT`.

- `HOLD`: dana masuk ke saldo held booking setelah simulasi pembayaran sukses.
- `RELEASE`: dana keluar dari saldo held menuju saldo payable pemilik (simulasi).
- `REFUND`: dana keluar dari saldo held kembali ke pencari (simulasi).
- `ADJUSTMENT`: hanya admin/system dalam skenario koreksi demo, wajib memiliki alasan dan tidak boleh membuat saldo negatif.

Saldo held = total `HOLD` + `ADJUSTMENT` masuk - total `RELEASE` - total `REFUND` - `ADJUSTMENT` keluar. Semua nominal integer rupiah.

## 7. Kontrak fungsi domain

```ts
 type TransitionCommand = {
   bookingId: string;
   to: BookingStatus;
   actor: { type: "TENANT" | "OWNER" | "GUARDIAN" | "ADMIN" | "SYSTEM"; id: string };
   reason?: string;
   idempotencyKey: string;
   now: Date;
 };

 transition(command): TransitionResult
```

Fungsi domain harus murni: menerima status saat ini dan command, mengembalikan status baru + event/side-effect intent. Penulisan database dilakukan service dalam satu transaksi. Jangan melakukan query atau membaca jam sistem dari fungsi domain.

## 8. Invariants yang wajib dites

1. Booking tidak dapat memiliki dua transisi sukses dari status asal yang sama akibat request paralel.
2. Booking terminal tidak dapat berpindah status lagi.
3. `CONFIRMED` mensyaratkan payment intent `SUCCEEDED` dan ledger `HOLD`. Memilih jalur survei tidak mengubah status booking sampai pencari menyatakan cocok/tidak cocok.
4. `COMPLETED` mensyaratkan ledger release sesuai jumlah yang dilepas dan tidak ada dispute aktif. Jalur normal melalui `CHECKED_IN`; fallback H+7 dari tanggal masuk boleh langsung menyelesaikan booking sesuai aturan demo.
5. `REFUNDED` mensyaratkan saldo held cukup dan total refund sesuai keputusan.
6. Dispute aktif memblokir `runDueJobs()` dari melakukan release.
7. Retry command dengan idempotency key sama tidak menggandakan event atau ledger.
8. Satu kamar tidak boleh memiliki dua booking aktif dengan rentang tanggal yang overlap.
