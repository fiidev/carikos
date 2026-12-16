CREATE TYPE "public"."actor_type" AS ENUM('TENANT', 'OWNER', 'GUARDIAN', 'ADMIN', 'SYSTEM');--> statement-breakpoint
CREATE TYPE "public"."availability_status" AS ENUM('AVAILABLE', 'UNAVAILABLE', 'MAINTENANCE', 'UNKNOWN');--> statement-breakpoint
CREATE TYPE "public"."bathroom_type" AS ENUM('PRIVATE', 'SHARED', 'UNKNOWN');--> statement-breakpoint
CREATE TYPE "public"."booking_status" AS ENUM('PENDING_GUARDIAN', 'PENDING_OWNER', 'PENDING_PAYMENT', 'CONFIRMED', 'WAITING_MOVE_IN', 'CHECKED_IN', 'DISPUTED', 'COMPLETED', 'CANCELLED', 'REFUNDED', 'REJECTED', 'EXPIRED');--> statement-breakpoint
CREATE TYPE "public"."curfew_policy" AS ENUM('NO_CURFEW', 'CURFEW', 'CASE_BY_CASE', 'UNKNOWN');--> statement-breakpoint
CREATE TYPE "public"."dispute_category" AS ENUM('LISTING_MISMATCH', 'ACCESS_DENIED', 'OWNER_NO_SHOW', 'TENANT_NO_SHOW', 'OTHER');--> statement-breakpoint
CREATE TYPE "public"."dispute_status" AS ENUM('OPEN', 'UNDER_REVIEW', 'RESOLVED_REFUND', 'RESOLVED_RELEASE');--> statement-breakpoint
CREATE TYPE "public"."escrow_direction" AS ENUM('IN', 'OUT');--> statement-breakpoint
CREATE TYPE "public"."escrow_entry_type" AS ENUM('HOLD', 'RELEASE', 'REFUND', 'ADJUSTMENT');--> statement-breakpoint
CREATE TYPE "public"."gender_policy" AS ENUM('MALE_ONLY', 'FEMALE_ONLY', 'MIXED', 'UNKNOWN');--> statement-breakpoint
CREATE TYPE "public"."guardian_consent_status" AS ENUM('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED');--> statement-breakpoint
CREATE TYPE "public"."guest_policy" AS ENUM('ALLOWED', 'RESTRICTED', 'NOT_ALLOWED', 'UNKNOWN');--> statement-breakpoint
CREATE TYPE "public"."listing_source" AS ENUM('OWNER_CREATED', 'IMPORTED_MAMIKOS', 'IMPORTED_PAPIKOST', 'FICTIONAL_SEED');--> statement-breakpoint
CREATE TYPE "public"."payment_intent_status" AS ENUM('PENDING', 'SUCCEEDED', 'FAILED', 'EXPIRED');--> statement-breakpoint
CREATE TYPE "public"."payment_method" AS ENUM('VA', 'EWALLET', 'MINIMARKET', 'DEMO_BALANCE');--> statement-breakpoint
CREATE TYPE "public"."payment_provider" AS ENUM('DEMO');--> statement-breakpoint
CREATE TYPE "public"."survey_status" AS ENUM('REQUESTED', 'SCHEDULED', 'ATTENDED', 'TENANT_NO_SHOW', 'OWNER_NO_SHOW', 'CANCELLED', 'RESCHEDULE_REQUIRED');--> statement-breakpoint
CREATE TYPE "public"."tenant_decision" AS ENUM('PENDING', 'SUITABLE', 'NOT_SUITABLE');--> statement-breakpoint
CREATE TABLE "amenities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" varchar(60) NOT NULL,
	"label" varchar(100) NOT NULL,
	"category" varchar(40) NOT NULL,
	CONSTRAINT "amenities_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "booking_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"from_status" "booking_status",
	"to_status" "booking_status" NOT NULL,
	"actor_type" "actor_type" NOT NULL,
	"actor_id" uuid,
	"reason" text,
	"idempotency_key" varchar(120) NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "booking_events_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"room_id" uuid NOT NULL,
	"status" "booking_status" NOT NULL,
	"start_date" date NOT NULL,
	"duration_months" smallint NOT NULL,
	"rent_amount" bigint NOT NULL,
	"deposit_amount" bigint NOT NULL,
	"service_fee" bigint NOT NULL,
	"total_amount" bigint NOT NULL,
	"owner_response_due_at" timestamp with time zone,
	"payment_due_at" timestamp with time zone,
	"check_in_at" timestamp with time zone,
	"idempotency_key" varchar(120) NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "bookings_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "bookings_duration_positive" CHECK ("bookings"."duration_months" > 0),
	CONSTRAINT "bookings_amounts_valid" CHECK ("bookings"."rent_amount" >= 0 and "bookings"."deposit_amount" >= 0 and "bookings"."service_fee" >= 0 and "bookings"."total_amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "disputes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"opened_by" uuid NOT NULL,
	"category" "dispute_category" NOT NULL,
	"description" text NOT NULL,
	"status" "dispute_status" DEFAULT 'OPEN' NOT NULL,
	"resolution_note" text,
	"resolved_by" uuid,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "disputes_booking_id_unique" UNIQUE("booking_id")
);
--> statement-breakpoint
CREATE TABLE "escrow_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"type" "escrow_entry_type" NOT NULL,
	"amount" bigint NOT NULL,
	"direction" "escrow_direction" NOT NULL,
	"reference" varchar(160) NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "escrow_entries_reference_unique" UNIQUE("reference"),
	CONSTRAINT "escrow_entries_amount_positive" CHECK ("escrow_entries"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "guardian_consents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"guardian_user_id" uuid,
	"guardian_name" varchar(120) NOT NULL,
	"guardian_contact" varchar(120) NOT NULL,
	"status" "guardian_consent_status" DEFAULT 'PENDING' NOT NULL,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "guardian_consents_booking_id_unique" UNIQUE("booking_id")
);
--> statement-breakpoint
CREATE TABLE "listing_amenities" (
	"listing_id" uuid NOT NULL,
	"amenity_id" uuid NOT NULL,
	"availability_note" varchar(160),
	CONSTRAINT "listing_amenities_listing_id_amenity_id_pk" PRIMARY KEY("listing_id","amenity_id")
);
--> statement-breakpoint
CREATE TABLE "listings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid,
	"title" varchar(160) NOT NULL,
	"slug" varchar(180) NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"address_label" varchar(255),
	"area_name" varchar(120) NOT NULL,
	"city" varchar(120) DEFAULT 'Malang' NOT NULL,
	"place_id" varchar(80),
	"gender_policy" "gender_policy" DEFAULT 'UNKNOWN' NOT NULL,
	"owner_lives_on_site" boolean,
	"curfew_policy" "curfew_policy" DEFAULT 'UNKNOWN' NOT NULL,
	"curfew_time" time,
	"guest_policy" "guest_policy" DEFAULT 'UNKNOWN' NOT NULL,
	"bathroom_type" "bathroom_type" DEFAULT 'UNKNOWN' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"verification_status" "verification_status" DEFAULT 'UNVERIFIED' NOT NULL,
	"source" "listing_source" DEFAULT 'OWNER_CREATED' NOT NULL,
	"source_url" text,
	"source_listing_key" varchar(220),
	"scraped_at" timestamp with time zone,
	"imported_at" timestamp with time zone,
	"provenance" jsonb,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "listings_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" varchar(60) NOT NULL,
	"title" varchar(160) NOT NULL,
	"body" text NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment_intents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"provider" "payment_provider" DEFAULT 'DEMO' NOT NULL,
	"method" "payment_method" NOT NULL,
	"status" "payment_intent_status" DEFAULT 'PENDING' NOT NULL,
	"amount" bigint NOT NULL,
	"idempotency_key" varchar(120) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"paid_at" timestamp with time zone,
	CONSTRAINT "payment_intents_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "payment_intents_amount_non_negative" CHECK ("payment_intents"."amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "rooms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"room_name" varchar(80) NOT NULL,
	"monthly_price" bigint NOT NULL,
	"deposit_amount" bigint DEFAULT 0 NOT NULL,
	"room_size_m2" numeric(6, 2),
	"capacity" smallint,
	"availability_status" "availability_status" DEFAULT 'UNKNOWN' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "rooms_monthly_price_positive" CHECK ("rooms"."monthly_price" > 0),
	CONSTRAINT "rooms_deposit_non_negative" CHECK ("rooms"."deposit_amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "surveys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"status" "survey_status" DEFAULT 'REQUESTED' NOT NULL,
	"proposed_at" timestamp with time zone NOT NULL,
	"alternative_at" timestamp with time zone,
	"confirmed_at" timestamp with time zone,
	"attendance_code" varchar(6) NOT NULL,
	"code_expires_at" timestamp with time zone NOT NULL,
	"attendance_verified_at" timestamp with time zone,
	"tenant_decision" "tenant_decision" DEFAULT 'PENDING' NOT NULL,
	"tenant_decided_at" timestamp with time zone,
	"no_show_by" varchar(20),
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "surveys_booking_id_unique" UNIQUE("booking_id")
);
--> statement-breakpoint
ALTER TABLE "booking_events" ADD CONSTRAINT "booking_events_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_tenant_id_users_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_opened_by_users_id_fk" FOREIGN KEY ("opened_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "escrow_entries" ADD CONSTRAINT "escrow_entries_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guardian_consents" ADD CONSTRAINT "guardian_consents_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guardian_consents" ADD CONSTRAINT "guardian_consents_guardian_user_id_users_id_fk" FOREIGN KEY ("guardian_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_amenities" ADD CONSTRAINT "listing_amenities_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_amenities" ADD CONSTRAINT "listing_amenities_amenity_id_amenities_id_fk" FOREIGN KEY ("amenity_id") REFERENCES "public"."amenities"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_intents" ADD CONSTRAINT "payment_intents_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "surveys" ADD CONSTRAINT "surveys_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "booking_events_booking_idx" ON "booking_events" USING btree ("booking_id","created_at");--> statement-breakpoint
CREATE INDEX "bookings_room_status_start_idx" ON "bookings" USING btree ("room_id","status","start_date");--> statement-breakpoint
CREATE INDEX "bookings_tenant_created_idx" ON "bookings" USING btree ("tenant_id","created_at");--> statement-breakpoint
CREATE INDEX "escrow_entries_booking_idx" ON "escrow_entries" USING btree ("booking_id","created_at");--> statement-breakpoint
CREATE INDEX "listings_active_area_gender_idx" ON "listings" USING btree ("is_active","area_name","gender_policy");--> statement-breakpoint
CREATE INDEX "listings_source_key_idx" ON "listings" USING btree ("source","source_listing_key");--> statement-breakpoint
CREATE INDEX "listings_owner_idx" ON "listings" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "notifications_user_idx" ON "notifications" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "payment_intents_booking_idx" ON "payment_intents" USING btree ("booking_id");--> statement-breakpoint
CREATE UNIQUE INDEX "rooms_listing_name_unique" ON "rooms" USING btree ("listing_id","room_name");--> statement-breakpoint
CREATE INDEX "rooms_listing_active_idx" ON "rooms" USING btree ("listing_id","is_active");