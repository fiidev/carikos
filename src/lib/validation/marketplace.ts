import { z } from "zod";
import { AMENITIES } from "@/domain/amenities";
import { KNOWN_PLACES } from "@/domain/places";
import { SEARCH_MAX_QUERY_LENGTH } from "@/domain/config";
import { parseJakartaLocalDateTime } from "@/domain/time";

export const idempotencyKeySchema = z.string().trim().min(12, "Idempotency key minimal 12 karakter").max(100);
export const uuidSchema = z.uuid();
export const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal harus berformat YYYY-MM-DD")
  .refine((value) => {
    const [year, month, day] = value.split("-").map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    return (
      parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day
    );
  }, "Tanggal tidak valid");

const emptyToNull = (value: unknown) =>
  value === "" || value === null || value === undefined || value === "null" ? null : value;

const optionalTrimmed = (max: number) =>
  z.preprocess(emptyToNull, z.string().trim().max(max).nullable()).transform((value) => value ?? null);

const optionalInt = (min: number, max: number) =>
  z.preprocess(emptyToNull, z.coerce.number().int().min(min).max(max).nullable()).transform((value) => value ?? null);

const optionalPositiveNumber = (max: number) =>
  z
    .preprocess(emptyToNull, z.coerce.number().positive().max(max).nullable())
    .transform((value) => (value === null ? null : Math.round(value * 100) / 100));

const optionalBoolean = z.preprocess((value) => {
  if (value === "" || value === null || value === undefined || value === "unknown") return null;
  if (value === "true" || value === "false") return value === "true";
  return value;
}, z.boolean().nullable());

const AMENITY_KEY_ENUM = z.enum(AMENITIES.map((item) => item.key) as [string, ...string[]]);
const PLACE_ID_ENUM = z.enum(KNOWN_PLACES.map((place) => place.placeId) as [string, ...string[]]);
export const MALANG_AREA_ENUM = z.enum([
  "Klojen",
  "Lowokwaru",
  "Blimbing",
  "Kedungkandang",
  "Sukun",
  "Malang",
]);

export const CURFEW_TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const listingFieldsSchema = z
  .object({
    title: z.string().trim().min(4, "Judul minimal 4 karakter").max(160),
    description: z.string().trim().max(4000).default(""),
    addressLabel: optionalTrimmed(255),
    areaName: MALANG_AREA_ENUM,
    placeId: z.preprocess(emptyToNull, PLACE_ID_ENUM.nullable()).transform((value) => value ?? null),
    genderPolicy: z.enum(["MALE_ONLY", "FEMALE_ONLY", "MIXED"]),
    ownerLivesOnSite: optionalBoolean,
    curfewPolicy: z.enum(["NO_CURFEW", "CURFEW", "CASE_BY_CASE", "UNKNOWN"]),
    curfewTime: optionalTrimmed(5),
    guestPolicy: z.enum(["ALLOWED", "RESTRICTED", "NOT_ALLOWED", "UNKNOWN"]),
    bathroomType: z.enum(["PRIVATE", "SHARED"]),
    amenities: z.array(AMENITY_KEY_ENUM).max(40).default([]),
  })
  .superRefine((value, ctx) => {
    if (value.curfewPolicy === "CURFEW") {
      if (!value.curfewTime || !CURFEW_TIME_PATTERN.test(value.curfewTime)) {
        ctx.addIssue({
          code: "custom",
          path: ["curfewTime"],
          message: "Jam malam wajib diisi (HH:MM) jika kebijakan ada jam malam.",
        });
      }
    } else if (value.curfewTime !== null) {
      ctx.addIssue({ code: "custom", path: ["curfewTime"], message: "Jam malam hanya untuk kebijakan ada jam malam." });
    }
    const deduped = [...new Set(value.amenities)];
    if (deduped.length !== value.amenities.length) {
      ctx.addIssue({ code: "custom", path: ["amenities"], message: "Fasilitas duplikat." });
    }
  });

export const roomInputSchema = z.object({
  roomName: z.string().trim().min(1, "Nama kamar wajib diisi").max(40),
  monthlyPrice: z.coerce.number().int("Harga harus integer rupiah").min(1, "Harga wajib > 0").max(1_000_000_000),
  depositAmount: z.coerce.number().int("Deposit harus integer rupiah").min(0).max(1_000_000_000),
  roomSizeM2: optionalPositiveNumber(1000),
  capacity: optionalInt(1, 10),
  availabilityStatus: z.enum(["AVAILABLE", "UNAVAILABLE", "MAINTENANCE"]),
});

export const createListingSchema = listingFieldsSchema.safeExtend({
  initialRoom: roomInputSchema.optional(),
});
export type CreateListingInput = z.infer<typeof createListingSchema>;
export const updateListingSchema = listingFieldsSchema;
export type UpdateListingInput = z.infer<typeof updateListingSchema>;
export type RoomInput = z.infer<typeof roomInputSchema>;

export const createRoomSchema = roomInputSchema.extend({
  listingId: uuidSchema,
});
export const updateRoomSchema = roomInputSchema.extend({
  listingId: uuidSchema,
  roomId: uuidSchema,
});

export const createBookingSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  roomId: uuidSchema,
  startDate: dateOnlySchema,
  durationMonths: z.coerce.number().int().min(1).max(24),
  guardianName: optionalTrimmed(120),
  guardianContact: optionalTrimmed(120),
});
export type CreateBookingInput = z.infer<typeof createBookingSchema>;

export const bookingActionSchema = z.object({
  bookingId: uuidSchema,
  idempotencyKey: idempotencyKeySchema,
});

export const respondBookingSchema = bookingActionSchema.extend({
  decision: z.enum(["ACCEPT", "REJECT"]),
  reason: optionalTrimmed(500),
});

export const paymentSchema = bookingActionSchema.extend({
  method: z.enum(["VA", "EWALLET", "MINIMARKET", "DEMO_BALANCE"]),
  outcome: z.enum(["SUCCESS", "FAIL"]),
});

export const proposedSlotSchema = z
  .string()
  .trim()
  .min(1, "Jadwal wajib diisi")
  .transform((value, ctx) => {
    const parsed = parseJakartaLocalDateTime(value);
    if (!parsed) {
      ctx.addIssue({ code: "custom", message: "Format jadwal tidak valid." });
      return z.NEVER;
    }
    return parsed;
  });

export const choosePathSchema = bookingActionSchema.extend({
  path: z.enum(["SURVEY", "DIRECT"]),
  proposedAt: z.preprocess(emptyToNull, proposedSlotSchema.nullable()),
});

export const respondSurveySchema = z.object({
  surveyId: uuidSchema,
  decision: z.enum(["ACCEPT", "REJECT"]),
  alternativeAt: z.preprocess(emptyToNull, proposedSlotSchema.nullable()),
  idempotencyKey: idempotencyKeySchema,
});

export const verifySurveySchema = z.object({
  surveyId: uuidSchema,
  code: z.string().trim().regex(/^\d{6}$/, "Kode harus 6 digit angka"),
  idempotencyKey: idempotencyKeySchema,
});

export const suitabilitySchema = bookingActionSchema.extend({
  decision: z.enum(["SUITABLE", "NOT_SUITABLE"]),
  note: optionalTrimmed(500),
});

export const disputeSchema = bookingActionSchema.extend({
  category: z.enum(["LISTING_MISMATCH", "ACCESS_DENIED", "OWNER_NO_SHOW", "TENANT_NO_SHOW", "OTHER"]),
  description: z.string().trim().min(10, "Deskripsi minimal 10 karakter").max(2000),
});

export const resolveDisputeSchema = z.object({
  disputeId: uuidSchema,
  decision: z.enum(["REFUND", "RELEASE"]),
  resolutionNote: z.string().trim().min(10, "Catatan keputusan minimal 10 karakter").max(1000),
  idempotencyKey: idempotencyKeySchema,
});

export const guardianDecisionSchema = z.object({
  consentId: uuidSchema,
  decision: z.enum(["APPROVE", "REJECT"]),
  idempotencyKey: idempotencyKeySchema,
});

export const advanceClockSchema = z.object({
  minutes: z.coerce.number().int().min(1).max(43_200),
  idempotencyKey: idempotencyKeySchema,
});

export const moderateListingSchema = z.object({
  listingId: uuidSchema,
  action: z.enum(["VERIFY", "UNVERIFY", "ACTIVATE", "DEACTIVATE"]),
});

export const searchQueryParamSchema = z.string().trim().min(1).max(SEARCH_MAX_QUERY_LENGTH);

// Manual search form input (GET query string values are strings).
export const manualSearchParamsSchema = z.object({
  loc: z.string().trim().max(120).optional().default(""),
  gender: z.enum(["", "MALE_ONLY", "FEMALE_ONLY", "MIXED"]).optional().default(""),
  max: z.preprocess(emptyToNull, z.coerce.number().int().min(0).max(1_000_000_000).nullable()).transform((value) => value ?? null),
  amenities: z.string().trim().max(400).optional().default(""),
  bathroom: z.enum(["", "PRIVATE", "SHARED"]).optional().default(""),
  curfew: z.enum(["", "NO_CURFEW", "CURFEW"]).optional().default(""),
  ownerOnSite: z.enum(["", "false", "true"]).optional().default(""),
  availableFrom: z
    .union([z.literal(""), dateOnlySchema])
    .optional()
    .default(""),
  soft: z.string().trim().max(200).optional().default(""),
});

export function safeInternalPath(value: unknown, fallback: string): string {
  if (typeof value !== "string") {
    return fallback;
  }
  const trimmed = value.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  return trimmed;
}

export function appendQueryParam(url: string, key: string, value: string): string {
  const [pathname, hash] = url.split("#");
  const [path, query] = pathname.split("?");
  const params = new URLSearchParams(query ?? "");
  params.set(key, value);
  const search = params.toString();
  return `${path}${search ? `?${search}` : ""}${hash ? `#${hash}` : ""}`;
}
