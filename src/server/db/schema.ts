import { sql } from "drizzle-orm";
import {
  check,
  date,
  pgEnum,
  pgTable,
  smallint,
  timestamp,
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

// Singleton row: id is constrained to 1 so every session reads the same clock.
export const demoClock = pgTable(
  "demo_clock",
  {
    id: smallint("id").primaryKey().default(1),
    demoNow: timestamp("demo_now", { withTimezone: true, mode: "date" }).notNull(),
  },
  (table) => [check("demo_clock_singleton", sql`${table.id} = 1`)],
);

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

export type UserRole = (typeof users.$inferSelect)["role"];
export type VerificationStatus = (typeof ownerProfiles.$inferSelect)["verificationStatus"];
