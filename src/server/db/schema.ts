import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", [
  "TENANT",
  "OWNER",
  "ADMIN",
  "GUARDIAN",
]);

export const verificationStatusEnum = pgEnum("verification_status", [
  "UNVERIFIED",
  "PENDING",
  "VERIFIED",
  "REJECTED",
]);

export const listingSourceEnum = pgEnum("listing_source", [
  "OWNER_CREATED",
  "IMPORTED_MAMIKOS",
  "IMPORTED_PAPIKOST",
  "FICTIONAL_SEED",
]);

export const genderPolicyEnum = pgEnum("gender_policy", [
  "MALE_ONLY",
  "FEMALE_ONLY",
  "MIXED",
  "UNKNOWN",
]);

export const curfewPolicyEnum = pgEnum("curfew_policy", [
  "NO_CURFEW",
  "CURFEW",
  "CASE_BY_CASE",
  "UNKNOWN",
]);

export const guestPolicyEnum = pgEnum("guest_policy", [
  "ALLOWED",
  "RESTRICTED",
  "NOT_ALLOWED",
  "UNKNOWN",
]);

export const bathroomTypeEnum = pgEnum("bathroom_type", [
  "PRIVATE",
  "SHARED",
  "UNKNOWN",
]);

export const availabilityStatusEnum = pgEnum("availability_status", [
  "AVAILABLE",
  "UNAVAILABLE",
  "MAINTENANCE",
  "UNKNOWN",
]);

export const bookingStatusEnum = pgEnum("booking_status", [
  "PENDING_GUARDIAN",
  "PENDING_OWNER",
  "PENDING_PAYMENT",
  "CONFIRMED",
  "WAITING_MOVE_IN",
  "CHECKED_IN",
  "DISPUTED",
  "COMPLETED",
  "CANCELLED",
  "REFUNDED",
  "REJECTED",
  "EXPIRED",
]);

export const actorTypeEnum = pgEnum("actor_type", [
  "TENANT",
  "OWNER",
  "GUARDIAN",
  "ADMIN",
  "SYSTEM",
]);

export const paymentProviderEnum = pgEnum("payment_provider", ["DEMO"]);

export const paymentMethodEnum = pgEnum("payment_method", [
  "VA",
  "EWALLET",
  "MINIMARKET",
  "DEMO_BALANCE",
]);

export const paymentIntentStatusEnum = pgEnum("payment_intent_status", [
  "PENDING",
  "SUCCEEDED",
  "FAILED",
  "EXPIRED",
]);

export const escrowTypeEnum = pgEnum("escrow_entry_type", [
  "HOLD",
  "RELEASE",
  "REFUND",
  "ADJUSTMENT",
]);

export const escrowDirectionEnum = pgEnum("escrow_direction", ["IN", "OUT"]);

export const surveyStatusEnum = pgEnum("survey_status", [
  "REQUESTED",
  "SCHEDULED",
  "ATTENDED",
  "TENANT_NO_SHOW",
  "OWNER_NO_SHOW",
  "CANCELLED",
  "RESCHEDULE_REQUIRED",
]);

export const tenantDecisionEnum = pgEnum("tenant_decision", [
  "PENDING",
  "SUITABLE",
  "NOT_SUITABLE",
]);

export const guardianConsentStatusEnum = pgEnum("guardian_consent_status", [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "EXPIRED",
]);

export const disputeCategoryEnum = pgEnum("dispute_category", [
  "LISTING_MISMATCH",
  "ACCESS_DENIED",
  "OWNER_NO_SHOW",
  "TENANT_NO_SHOW",
  "OTHER",
]);

export const disputeStatusEnum = pgEnum("dispute_status", [
  "OPEN",
  "UNDER_REVIEW",
  "RESOLVED_REFUND",
  "RESOLVED_RELEASE",
]);

// Singleton row: id is constrained to 1 so every session reads the same clock.
export const demoClock = pgTable(
  "demo_clock",
  {
    id: smallint("id").primaryKey().default(1),
    demoNow: timestamp("demo_now", { withTimezone: true, mode: "date" }).notNull(),
  },
  (table) => [check("demo_clock_singleton", sql`${table.id} = 1`)],
);

// Idempotency log for demo clock changes (one row per accepted advance request).
export const demoClockChanges = pgTable("demo_clock_changes", {
  idempotencyKey: varchar("idempotency_key", { length: 120 }).primaryKey(),
  minutes: integer("minutes").notNull(),
  resultingNow: timestamp("resulting_now", { withTimezone: true, mode: "date" }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull(),
});

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  displayName: varchar("display_name", { length: 100 }).notNull(),
  email: varchar("email", { length: 255 }).unique(),
  phone: varchar("phone", { length: 30 }),
  role: userRoleEnum("role").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull(),
});

export const tenantProfiles = pgTable("tenant_profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "restrict" }),
  dateOfBirth: date("date_of_birth", { mode: "string" }).notNull(),
  schoolName: varchar("school_name", { length: 160 }),
  guardianUserId: uuid("guardian_user_id").references(() => users.id, {
    onDelete: "restrict",
  }),
});

export const ownerProfiles = pgTable("owner_profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "restrict" }),
  verificationStatus: verificationStatusEnum("verification_status")
    .notNull()
    .default("UNVERIFIED"),
  bankAccountName: varchar("bank_account_name", { length: 120 }).notNull(),
  bankName: varchar("bank_name", { length: 80 }),
});

export const listings = pgTable(
  "listings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Imported/extracted listings have no demo owner persona yet.
    ownerId: uuid("owner_id").references(() => users.id, { onDelete: "restrict" }),
    title: varchar("title", { length: 160 }).notNull(),
    slug: varchar("slug", { length: 180 }).notNull().unique(),
    description: text("description").notNull().default(""),
    addressLabel: varchar("address_label", { length: 255 }),
    areaName: varchar("area_name", { length: 120 }).notNull(),
    city: varchar("city", { length: 120 }).notNull().default("Malang"),
    placeId: varchar("place_id", { length: 80 }),
    genderPolicy: genderPolicyEnum("gender_policy").notNull().default("UNKNOWN"),
    ownerLivesOnSite: boolean("owner_lives_on_site"),
    curfewPolicy: curfewPolicyEnum("curfew_policy").notNull().default("UNKNOWN"),
    curfewTime: time("curfew_time"),
    guestPolicy: guestPolicyEnum("guest_policy").notNull().default("UNKNOWN"),
    bathroomType: bathroomTypeEnum("bathroom_type").notNull().default("UNKNOWN"),
    // False when the source has no structured facility data (absence means unknown, not "none").
    amenitiesKnown: boolean("amenities_known").notNull().default(true),
    // Individual facility keys explicitly recorded as unverified/unknown for this listing.
    unknownAmenities: text("unknown_amenities")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    isActive: boolean("is_active").notNull().default(true),
    verificationStatus: verificationStatusEnum("verification_status")
      .notNull()
      .default("UNVERIFIED"),
    source: listingSourceEnum("source").notNull().default("OWNER_CREATED"),
    sourceUrl: text("source_url"),
    sourceListingKey: varchar("source_listing_key", { length: 220 }),
    scrapedAt: timestamp("scraped_at", { withTimezone: true, mode: "date" }),
    importedAt: timestamp("imported_at", { withTimezone: true, mode: "date" }),
    provenance: jsonb("provenance").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull(),
  },
  (table) => [
    index("listings_active_area_gender_idx").on(
      table.isActive,
      table.areaName,
      table.genderPolicy,
    ),
    uniqueIndex("listings_source_key_unique").on(table.source, table.sourceListingKey),
    index("listings_owner_idx").on(table.ownerId),
  ],
);

export const rooms = pgTable(
  "rooms",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id, { onDelete: "restrict" }),
    roomName: varchar("room_name", { length: 80 }).notNull(),
    monthlyPrice: bigint("monthly_price", { mode: "number" }).notNull(),
    // Nullable: imported rows do not know the deposit; null is not zero.
    depositAmount: bigint("deposit_amount", { mode: "number" }),
    roomSizeM2: numeric("room_size_m2", { precision: 6, scale: 2, mode: "number" }),
    // Capacity is nullable because scraped listings usually do not state it.
    capacity: smallint("capacity"),
    availabilityStatus: availabilityStatusEnum("availability_status")
      .notNull()
      .default("UNKNOWN"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull(),
  },
  (table) => [
    check("rooms_monthly_price_positive", sql`${table.monthlyPrice} > 0`),
    check("rooms_deposit_non_negative", sql`${table.depositAmount} >= 0`),
    uniqueIndex("rooms_listing_name_unique").on(table.listingId, table.roomName),
    index("rooms_listing_active_idx").on(table.listingId, table.isActive),
  ],
);

export const amenities = pgTable("amenities", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: varchar("key", { length: 60 }).notNull().unique(),
  label: varchar("label", { length: 100 }).notNull(),
  category: varchar("category", { length: 40 }).notNull(),
});

export const listingAmenities = pgTable(
  "listing_amenities",
  {
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id, { onDelete: "restrict" }),
    amenityId: uuid("amenity_id")
      .notNull()
      .references(() => amenities.id, { onDelete: "restrict" }),
    availabilityNote: varchar("availability_note", { length: 160 }),
  },
  (table) => [
    primaryKey({ columns: [table.listingId, table.amenityId] }),
  ],
);

export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "restrict" }),
    status: bookingStatusEnum("status").notNull(),
    startDate: date("start_date", { mode: "string" }).notNull(),
    durationMonths: smallint("duration_months").notNull(),
    rentAmount: bigint("rent_amount", { mode: "number" }).notNull(),
    depositAmount: bigint("deposit_amount", { mode: "number" }).notNull(),
    serviceFee: bigint("service_fee", { mode: "number" }).notNull(),
    totalAmount: bigint("total_amount", { mode: "number" }).notNull(),
    ownerResponseDueAt: timestamp("owner_response_due_at", {
      withTimezone: true,
      mode: "date",
    }),
    paymentDueAt: timestamp("payment_due_at", { withTimezone: true, mode: "date" }),
    checkInAt: timestamp("check_in_at", { withTimezone: true, mode: "date" }),
    idempotencyKey: varchar("idempotency_key", { length: 120 }).notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull(),
  },
  (table) => [
    check("bookings_duration_positive", sql`${table.durationMonths} > 0`),
    check(
      "bookings_amounts_valid",
      sql`${table.rentAmount} >= 0 and ${table.depositAmount} >= 0 and ${table.serviceFee} >= 0 and ${table.totalAmount} >= 0`,
    ),
    index("bookings_room_status_start_idx").on(
      table.roomId,
      table.status,
      table.startDate,
    ),
    index("bookings_tenant_created_idx").on(table.tenantId, table.createdAt),
  ],
);

export const paymentIntents = pgTable(
  "payment_intents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "restrict" }),
    provider: paymentProviderEnum("provider").notNull().default("DEMO"),
    method: paymentMethodEnum("method").notNull(),
    status: paymentIntentStatusEnum("status").notNull().default("PENDING"),
    amount: bigint("amount", { mode: "number" }).notNull(),
    idempotencyKey: varchar("idempotency_key", { length: 120 }).notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true, mode: "date" }),
  },
  (table) => [
    check("payment_intents_amount_non_negative", sql`${table.amount} >= 0`),
    index("payment_intents_booking_idx").on(table.bookingId),
  ],
);

export const bookingEvents = pgTable(
  "booking_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "restrict" }),
    fromStatus: bookingStatusEnum("from_status"),
    toStatus: bookingStatusEnum("to_status").notNull(),
    actorType: actorTypeEnum("actor_type").notNull(),
    actorId: uuid("actor_id"),
    reason: text("reason"),
    idempotencyKey: varchar("idempotency_key", { length: 120 }).notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull(),
  },
  (table) => [index("booking_events_booking_idx").on(table.bookingId, table.createdAt)],
);

export const escrowEntries = pgTable(
  "escrow_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "restrict" }),
    type: escrowTypeEnum("type").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    direction: escrowDirectionEnum("direction").notNull(),
    reference: varchar("reference", { length: 160 }).notNull().unique(),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull(),
  },
  (table) => [
    check("escrow_entries_amount_positive", sql`${table.amount} > 0`),
    index("escrow_entries_booking_idx").on(table.bookingId, table.createdAt),
  ],
);

export const surveys = pgTable("surveys", {
  id: uuid("id").primaryKey().defaultRandom(),
  bookingId: uuid("booking_id")
    .notNull()
    .unique()
    .references(() => bookings.id, { onDelete: "restrict" }),
  status: surveyStatusEnum("status").notNull().default("REQUESTED"),
  proposedAt: timestamp("proposed_at", { withTimezone: true, mode: "date" }).notNull(),
  alternativeAt: timestamp("alternative_at", { withTimezone: true, mode: "date" }),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true, mode: "date" }),
  attendanceCode: varchar("attendance_code", { length: 6 }).notNull(),
  codeExpiresAt: timestamp("code_expires_at", { withTimezone: true, mode: "date" }).notNull(),
  attendanceVerifiedAt: timestamp("attendance_verified_at", {
    withTimezone: true,
    mode: "date",
  }),
  tenantDecision: tenantDecisionEnum("tenant_decision").notNull().default("PENDING"),
  tenantDecidedAt: timestamp("tenant_decided_at", { withTimezone: true, mode: "date" }),
  noShowBy: varchar("no_show_by", { length: 20 }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull(),
});

export const guardianConsents = pgTable("guardian_consents", {
  id: uuid("id").primaryKey().defaultRandom(),
  bookingId: uuid("booking_id")
    .notNull()
    .unique()
    .references(() => bookings.id, { onDelete: "restrict" }),
  guardianUserId: uuid("guardian_user_id").references(() => users.id, {
    onDelete: "restrict",
  }),
  guardianName: varchar("guardian_name", { length: 120 }).notNull(),
  guardianContact: varchar("guardian_contact", { length: 120 }).notNull(),
  status: guardianConsentStatusEnum("status").notNull().default("PENDING"),
  decidedAt: timestamp("decided_at", { withTimezone: true, mode: "date" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull(),
});

export const disputes = pgTable("disputes", {
  id: uuid("id").primaryKey().defaultRandom(),
  bookingId: uuid("booking_id")
    .notNull()
    .unique()
    .references(() => bookings.id, { onDelete: "restrict" }),
  openedBy: uuid("opened_by")
    .notNull()
    .references(() => users.id, { onDelete: "restrict" }),
  category: disputeCategoryEnum("category").notNull(),
  description: text("description").notNull(),
  status: disputeStatusEnum("status").notNull().default("OPEN"),
  resolutionNote: text("resolution_note"),
  resolvedBy: uuid("resolved_by").references(() => users.id, { onDelete: "restrict" }),
  resolvedAt: timestamp("resolved_at", { withTimezone: true, mode: "date" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull(),
});

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    type: varchar("type", { length: 60 }).notNull(),
    title: varchar("title", { length: 160 }).notNull(),
    body: text("body").notNull(),
    readAt: timestamp("read_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull(),
  },
  (table) => [index("notifications_user_idx").on(table.userId, table.createdAt)],
);

export type UserRole = (typeof users.$inferSelect)["role"];
export type VerificationStatus = (typeof ownerProfiles.$inferSelect)["verificationStatus"];
export type ListingSource = (typeof listings.$inferSelect)["source"];
export type GenderPolicy = (typeof listings.$inferSelect)["genderPolicy"];
export type CurfewPolicy = (typeof listings.$inferSelect)["curfewPolicy"];
export type GuestPolicy = (typeof listings.$inferSelect)["guestPolicy"];
export type BathroomType = (typeof listings.$inferSelect)["bathroomType"];
export type AvailabilityStatus = (typeof rooms.$inferSelect)["availabilityStatus"];
export type BookingStatus = (typeof bookings.$inferSelect)["status"];
export type ActorType = (typeof bookingEvents.$inferSelect)["actorType"];
export type PaymentMethod = (typeof paymentIntents.$inferSelect)["method"];
export type PaymentIntentStatus = (typeof paymentIntents.$inferSelect)["status"];
export type EscrowType = (typeof escrowEntries.$inferSelect)["type"];
export type EscrowDirection = (typeof escrowEntries.$inferSelect)["direction"];
export type SurveyStatus = (typeof surveys.$inferSelect)["status"];
export type TenantDecision = (typeof surveys.$inferSelect)["tenantDecision"];
export type GuardianConsentStatus = (typeof guardianConsents.$inferSelect)["status"];
export type DisputeCategory = (typeof disputes.$inferSelect)["category"];
export type DisputeStatus = (typeof disputes.$inferSelect)["status"];
export type ListingRow = typeof listings.$inferSelect;
export type RoomRow = typeof rooms.$inferSelect;
export type BookingRow = typeof bookings.$inferSelect;
export type SurveyRow = typeof surveys.$inferSelect;
export type DisputeRow = typeof disputes.$inferSelect;
export type GuardianConsentRow = typeof guardianConsents.$inferSelect;
