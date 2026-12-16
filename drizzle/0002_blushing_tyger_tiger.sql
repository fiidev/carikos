DROP INDEX "listings_source_key_idx";--> statement-breakpoint
ALTER TABLE "rooms" ALTER COLUMN "deposit_amount" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "rooms" ALTER COLUMN "deposit_amount" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "amenities_known" boolean DEFAULT true NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "listings_source_key_unique" ON "listings" USING btree ("source","source_listing_key");