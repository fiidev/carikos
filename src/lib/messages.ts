export const ERROR_MESSAGES: Record<string, string> = {
  VALIDATION_ERROR: "Ada data yang belum lengkap atau formatnya belum sesuai. Periksa kembali kolom formulir.",
  NOT_FOUND: "Data yang kamu cari tidak ditemukan atau sudah tidak tersedia.",
  FORBIDDEN: "Akun aktif saat ini tidak memiliki akses untuk melakukan tindakan ini. Ganti persona jika diperlukan.",
  INVALID_TRANSITION: "Tindakan ini belum bisa dilakukan pada status booking saat ini. Muat ulang halaman untuk melihat status terbaru.",
  ROOM_UNAVAILABLE: "Kamar tidak tersedia pada tanggal yang dipilih. Pilih tanggal lain atau kamar berbeda.",
  DEADLINE_PASSED: "Batas waktu tindakan ini sudah berakhir. Muat ulang halaman untuk melihat status terkini.",
  TOO_EARLY: "Tindakan ini belum dibuka. Kamu bisa melakukannya mulai tanggal yang tertera di jadwal.",
  PAYMENT_NOT_READY: "Booking ini belum memasuki tahap pembayaran.",
  INSUFFICIENT_HELD_BALANCE: "Saldo dana ditahan tidak mencukupi untuk memproses tindakan ini.",
  DISPUTE_ACTIVE: "Ada sengketa yang sedang ditinjau admin, sehingga proses ini ditahan sementara.",
  IDEMPOTENCY_CONFLICT: "Permintaan ini sudah diproses sebelumnya dengan data berbeda. Muat ulang halaman sebelum mencoba lagi.",
  INVALID_OPERATION: "Tindakan ini tidak berlaku untuk data atau status saat ini.",
  UNEXPECTED: "Permintaan gagal diproses di server. Tunggu sebentar lalu coba lagi.",
};

export const NOTICE_MESSAGES: Record<string, string> = {
  BOOKING_CREATED: "Pengajuan sewa terkirim. Pantau status persetujuan pemilik di halaman ini.",
  BOOKING_ACCEPTED: "Pengajuan diterima. Kamar dikunci sementara hingga penyewa menyelesaikan pembayaran simulasi.",
  BOOKING_REJECTED: "Pengajuan ditolak. Penyewa telah diberi tahu melalui notifikasi.",
  BOOKING_CANCELLED: "Pengajuan sewa dibatalkan. Tidak ada dana yang ditahan.",
  PAYMENT_SUCCESS: "Pembayaran simulasi berhasil dicatat. Dana ditahan di ledger demo — pilih survei atau langsung masuk.",
  PAYMENT_FAILED: "Pembayaran simulasi tercatat gagal. Kamu masih bisa mencoba lagi sebelum batas waktu berakhir.",
  PATH_SELECTED: "Jalur masuk tersimpan. Kamu bisa check-in mulai tanggal masuk yang dipilih.",
  SURVEY_REQUESTED: "Usulan jadwal survei terkirim ke pemilik. Tunggu konfirmasi jadwal maksimal 24 jam.",
  SURVEY_RESPONDED: "Jawaban jadwal survei tersimpan dan dikirim ke penyewa.",
  SURVEY_VERIFIED: "Kehadiran survei terverifikasi. Menunggu penyewa menyatakan kecocokan kamar.",
  SURVEY_DECIDED: "Keputusan setelah survei tersimpan.",
  NO_SHOW_REPORTED: "Laporan ketidakhadiran tercatat di riwayat booking.",
  CHECKED_IN: "Check-in berhasil dicatat. Dana simulasi akan dilepas otomatis sesuai jendela perlindungan jika tidak ada sengketa.",
  DISPUTE_OPENED: "Sengketa dibuka. Dana tetap ditahan hingga admin mengambil keputusan.",
  DISPUTE_RESOLVED: "Keputusan sengketa tersimpan dan ledger simulasi telah diperbarui.",
  GUARDIAN_DECIDED: "Keputusan wali berhasil disimpan.",
  CLOCK_ADVANCED: "Jam demo dimajukan dan semua jadwal jatuh tempo telah diperiksa.",
  CLOCK_REPLAYED: "Permintaan perubahan jam ini sudah pernah diproses sebelumnya.",
  JOBS_RUN: "Pemeriksaan jadwal jatuh tempo selesai dengan pembaruan status.",
  JOBS_NONE: "Pemeriksaan jadwal jatuh tempo selesai. Belum ada transaksi yang jatuh tempo.",
  LISTING_CREATED: "Properti baru tersimpan. Kamu bisa mulai mengatur kamar dan ketersediaan.",
  LISTING_UPDATED: "Perubahan properti tersimpan dan langsung aktif di pencarian.",
  ROOM_ADDED: "Kamar baru berhasil ditambahkan ke properti ini.",
  ROOM_UPDATED: "Data kamar berhasil diperbarui.",
  LISTING_MODERATED: "Status moderasi properti berhasil diperbarui.",
  NOTIFICATIONS_READ: "Semua notifikasi ditandai sudah dibaca.",
  PERSONA_SELECTED: "Persona aktif berhasil diganti.",
};

export function errorMessage(code: string | undefined): string | undefined {
  if (!code) return undefined;
  return ERROR_MESSAGES[code] ?? `Tindakan belum berhasil diproses (${code}). Coba muat ulang halaman.`;
}

export function noticeMessage(code: string | undefined): string | undefined {
  if (!code) return undefined;
  return NOTICE_MESSAGES[code] ?? code;
}
