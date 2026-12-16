import type {
  AvailabilityStatus,
  BathroomType,
  BookingStatus,
  CurfewPolicy,
  DisputeCategory,
  DisputeStatus,
  EscrowType,
  GenderPolicy,
  GuestPolicy,
  ListingSource,
  PaymentMethod,
  PaymentIntentStatus,
  SurveyStatus,
  TenantDecision,
  UserRole,
  VerificationStatus,
} from "@/server/db/schema";

/** Cleans seed suffixes like "(Demo)" or "(fiktif)" for clean marketplace presentation. */
export function cleanDisplayText(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .replace(/\s*\((?:demo|fiktif)\)\s*/gi, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function formatRupiah(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return "Belum tersedia";
  }
  return `Rp${Math.round(value).toLocaleString("id-ID")}`;
}

export function formatDate(date: Date | string | null | undefined): string {
  if (!date) {
    return "—";
  }
  const value = typeof date === "string" ? new Date(date.length === 10 ? `${date}T00:00:00+07:00` : date) : date;
  if (Number.isNaN(value.getTime())) {
    return String(date);
  }
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" }).format(value);
}

export function formatDateTime(date: Date | string | null | undefined): string {
  if (!date) {
    return "—";
  }
  const value = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(value.getTime())) {
    return String(date);
  }
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(value);
}

export function formatDateOnlyJakarta(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" }).format(date);
}

export const ROLE_LABELS: Record<UserRole, string> = {
  TENANT: "Pencari",
  OWNER: "Pemilik",
  ADMIN: "Admin",
  GUARDIAN: "Wali",
};

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  PENDING_GUARDIAN: "Menunggu wali",
  PENDING_OWNER: "Menunggu pemilik",
  PENDING_PAYMENT: "Menunggu bayar",
  CONFIRMED: "Terkonfirmasi",
  WAITING_MOVE_IN: "Siap masuk",
  CHECKED_IN: "Sudah check-in",
  DISPUTED: "Dalam sengketa",
  COMPLETED: "Selesai",
  CANCELLED: "Dibatalkan",
  REFUNDED: "Dana dikembalikan",
  REJECTED: "Ditolak pemilik",
  EXPIRED: "Kedaluwarsa",
};

export const GENDER_LABELS: Record<GenderPolicy, string> = {
  MALE_ONLY: "Putra",
  FEMALE_ONLY: "Putri",
  MIXED: "Campur",
  UNKNOWN: "Belum diketahui",
};

export const CURFEW_LABELS: Record<CurfewPolicy, string> = {
  NO_CURFEW: "Tanpa jam malam",
  CURFEW: "Ada jam malam",
  CASE_BY_CASE: "Fleksibel",
  UNKNOWN: "Belum diketahui",
};

export const GUEST_LABELS: Record<GuestPolicy, string> = {
  ALLOWED: "Tamu boleh masuk",
  RESTRICTED: "Tamu dibatasi",
  NOT_ALLOWED: "Tanpa tamu",
  UNKNOWN: "Belum diketahui",
};

export const BATHROOM_LABELS: Record<BathroomType, string> = {
  PRIVATE: "K. mandi dalam",
  SHARED: "K. mandi luar",
  UNKNOWN: "Belum diketahui",
};

export const AVAILABILITY_LABELS: Record<AvailabilityStatus, string> = {
  AVAILABLE: "Tersedia",
  UNAVAILABLE: "Penuh",
  MAINTENANCE: "Perawatan",
  UNKNOWN: "Belum diketahui",
};

export const SOURCE_LABELS: Record<ListingSource, string> = {
  OWNER_CREATED: "Pemilik langsung",
  IMPORTED_MAMIKOS: "Referensi Mamikos",
  IMPORTED_PAPIKOST: "Referensi PapiKost",
  FICTIONAL_SEED: "Pilihan CariKos",
};

export const VERIFICATION_LABELS: Record<VerificationStatus, string> = {
  UNVERIFIED: "Belum terverifikasi",
  PENDING: "Menunggu verifikasi",
  VERIFIED: "Terverifikasi",
  REJECTED: "Ditolak",
};

export const SURVEY_STATUS_LABELS: Record<SurveyStatus, string> = {
  REQUESTED: "Menunggu pemilik",
  SCHEDULED: "Terjadwal",
  ATTENDED: "Hadir",
  TENANT_NO_SHOW: "Penyewa tidak hadir",
  OWNER_NO_SHOW: "Pemilik tidak hadir",
  CANCELLED: "Dibatalkan",
  RESCHEDULE_REQUIRED: "Perlu jadwal ulang",
};

export const TENANT_DECISION_LABELS: Record<TenantDecision, string> = {
  PENDING: "Belum diputuskan",
  SUITABLE: "Cocok",
  NOT_SUITABLE: "Tidak cocok",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  VA: "Virtual Account (simulasi)",
  EWALLET: "E-wallet (simulasi)",
  MINIMARKET: "Minimarket (simulasi)",
  DEMO_BALANCE: "Saldo simulasi",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentIntentStatus, string> = {
  PENDING: "Menunggu",
  SUCCEEDED: "Berhasil",
  FAILED: "Gagal",
  EXPIRED: "Kedaluwarsa",
};

export const ESCROW_TYPE_LABELS: Record<EscrowType, string> = {
  HOLD: "Dana ditahan",
  RELEASE: "Dana diteruskan",
  REFUND: "Dana dikembalikan",
  ADJUSTMENT: "Penyesuaian",
};

export const DISPUTE_CATEGORY_LABELS: Record<DisputeCategory, string> = {
  LISTING_MISMATCH: "Tidak sesuai info",
  ACCESS_DENIED: "Kendala akses kamar",
  OWNER_NO_SHOW: "Pemilik tidak hadir",
  TENANT_NO_SHOW: "Penyewa tidak hadir",
  OTHER: "Lainnya",
};

export const DISPUTE_STATUS_LABELS: Record<DisputeStatus, string> = {
  OPEN: "Terbuka",
  UNDER_REVIEW: "Ditinjau",
  RESOLVED_REFUND: "Selesai · Refund",
  RESOLVED_RELEASE: "Selesai · Release",
};

export const PLACE_LABELS: Record<string, string> = {
  "smk-telkom-malang": "SMK Telkom Malang",
  "kampus-demo-malang": "Area Kampus Malang",
  "sma-demo-malang": "Area SMA Malang",
  polinema: "Politeknik Negeri Malang",
  "universitas-brawijaya": "Universitas Brawijaya",
  "universitas-negeri-malang": "Universitas Negeri Malang",
  "uin-maliki-malang": "UIN Maliki Malang",
};
