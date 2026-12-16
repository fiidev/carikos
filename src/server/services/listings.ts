import { and, eq } from "drizzle-orm";
import { getDb, type Database } from "@/server/db";
import {
  amenities,
  listingAmenities,
  listings,
  rooms,
  type ListingRow,
  type RoomRow,
} from "@/server/db/schema";
import { AMENITIES } from "@/domain/amenities";
import {
  createListingSchema,
  createRoomSchema,
  moderateListingSchema,
  updateListingSchema,
  updateRoomSchema,
  type RoomInput,
} from "@/lib/validation/marketplace";
import { demoClock } from "@/server/clock";
import { ServiceError, runService, serviceError, zodFieldErrors } from "@/server/services/errors";
import type { ActorRef } from "@/server/services/actor";
import type { ActionResult } from "@/lib/errors/result";

function requireOwner(actor: ActorRef): void {
  if (actor.role !== "OWNER") {
    throw serviceError("FORBIDDEN", "Hanya pemilik yang dapat mengelola listing.");
  }
}

function requireAdmin(actor: ActorRef): void {
  if (actor.role !== "ADMIN") {
    throw serviceError("FORBIDDEN", "Hanya admin yang dapat melakukan aksi ini.");
  }
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

async function uniqueSlug(db: Database, title: string): Promise<string> {
  const base = slugify(title) || "kos";
  for (let suffix = 0; suffix < 500; suffix += 1) {
    const candidate = (suffix === 0 ? base : `${base}-${suffix + 1}`).slice(0, 180);
    const existing = await db
      .select({ id: listings.id })
      .from(listings)
      .where(eq(listings.slug, candidate))
      .limit(1);
    if (!existing[0]) {
      return candidate;
    }
  }
  throw serviceError("IDEMPOTENCY_CONFLICT", "Tidak dapat membuat slug unik untuk judul ini.");
}

async function amenityIdMap(db: Database): Promise<Map<string, string>> {
  for (const amenity of AMENITIES) {
    await db
      .insert(amenities)
      .values({ key: amenity.key, label: amenity.label, category: amenity.category })
      .onConflictDoUpdate({
        target: amenities.key,
        set: { label: amenity.label, category: amenity.category },
      });
  }
  const rows = await db.select({ id: amenities.id, key: amenities.key }).from(amenities);
  return new Map(rows.map((row) => [row.key, row.id] as const));
}

async function replaceAmenities(db: Database, listingId: string, keys: string[]): Promise<void> {
  await db.delete(listingAmenities).where(eq(listingAmenities.listingId, listingId));
  const unique = [...new Set(keys)].sort();
  if (unique.length === 0) {
    return;
  }
  const map = await amenityIdMap(db);
  for (const key of unique) {
    const amenityId = map.get(key);
    if (!amenityId) {
      throw serviceError("VALIDATION_ERROR", `Fasilitas tidak dikenal: ${key}.`);
    }
    await db.insert(listingAmenities).values({ listingId, amenityId }).onConflictDoNothing();
  }
}

function normalizeCurfewTime(policy: string, time: string | null): string | null {
  if (policy !== "CURFEW" || !time) {
    return null;
  }
  return `${time}:00`;
}

async function insertRoomValues(
  db: Database,
  listingId: string,
  input: RoomInput,
  now: Date,
): Promise<RoomRow> {
  const existing = await db
    .select({ id: rooms.id })
    .from(rooms)
    .where(and(eq(rooms.listingId, listingId), eq(rooms.roomName, input.roomName)))
    .limit(1);
  if (existing[0]) {
    throw serviceError("VALIDATION_ERROR", "Nama kamar sudah dipakai pada listing ini.", {
      roomName: ["Nama kamar sudah dipakai."],
    });
  }
  const inserted = await db
    .insert(rooms)
    .values({
      listingId,
      roomName: input.roomName,
      monthlyPrice: input.monthlyPrice,
      depositAmount: input.depositAmount,
      roomSizeM2: input.roomSizeM2,
      capacity: input.capacity,
      availabilityStatus: input.availabilityStatus,
      isActive: true,
      createdAt: now,
    })
    .returning();
  if (!inserted[0]) {
    throw new ServiceError("INVALID_OPERATION", "Kamar gagal disimpan.");
  }
  return inserted[0];
}

async function loadOwnedEditableListing(
  db: Database,
  actor: ActorRef,
  listingId: string,
): Promise<ListingRow> {
  requireOwner(actor);
  const rows = await db.select().from(listings).where(eq(listings.id, listingId)).limit(1);
  const listing = rows[0];
  if (!listing) {
    throw serviceError("NOT_FOUND", "Listing tidak ditemukan.");
  }
  if (listing.ownerId !== actor.id) {
    throw serviceError("FORBIDDEN", "Listing ini bukan milik Anda.");
  }
  // Imported rows and fictional seed fixtures stay read-only for owners; only
  // owner-created listings are editable through the owner workspace.
  if (listing.source !== "OWNER_CREATED") {
    throw serviceError("INVALID_OPERATION", "Listing ini bersifat baca-saja pada demo.");
  }
  return listing;
}

export async function createListing(
  actor: ActorRef,
  rawInput: unknown,
): Promise<ActionResult<{ listingId: string; slug: string }>> {
  return runService(async () => {
    requireOwner(actor);
    const parsed = createListingSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw serviceError("VALIDATION_ERROR", "Data listing belum valid.", zodFieldErrors(parsed.error.issues));
    }
    const input = parsed.data;
    const now = await demoClock.now();
    return getDb().transaction(async (tx) => {
      const slug = await uniqueSlug(tx, input.title);
      const inserted = await tx
        .insert(listings)
        .values({
          ownerId: actor.id,
          title: input.title,
          slug,
          description: input.description ?? "",
          addressLabel: input.addressLabel,
          areaName: input.areaName,
          city: "Malang",
          placeId: input.placeId,
          genderPolicy: input.genderPolicy,
          ownerLivesOnSite: input.ownerLivesOnSite,
          curfewPolicy: input.curfewPolicy,
          curfewTime: normalizeCurfewTime(input.curfewPolicy, input.curfewTime),
          guestPolicy: input.guestPolicy,
          bathroomType: input.bathroomType,
          amenitiesKnown: true,
          unknownAmenities: [],
          isActive: true,
          verificationStatus: "UNVERIFIED",
          source: "OWNER_CREATED",
          provenance: { origin: "owner_form", createdBy: actor.id },
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: listings.id, slug: listings.slug });
      const listing = inserted[0];
      if (!listing) {
        throw new ServiceError("INVALID_OPERATION", "Listing gagal disimpan.");
      }
      await replaceAmenities(tx, listing.id, input.amenities);
      if (input.initialRoom) {
        try {
          await insertRoomValues(tx, listing.id, input.initialRoom, now);
        } catch (error) {
          // An invalid initial room must roll back the listing too.
          if (error instanceof ServiceError) {
            throw error;
          }
          throw error;
        }
      }
      return { listingId: listing.id, slug: listing.slug };
    });
  });
}

export async function updateListing(
  actor: ActorRef,
  listingId: string,
  rawInput: unknown,
): Promise<ActionResult<{ listingId: string }>> {
  return runService(async () => {
    const parsed = updateListingSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw serviceError("VALIDATION_ERROR", "Data listing belum valid.", zodFieldErrors(parsed.error.issues));
    }
    const input = parsed.data;
    const now = await demoClock.now();
    return getDb().transaction(async (tx) => {
      const listing = await loadOwnedEditableListing(tx, actor, listingId);
      await tx
        .update(listings)
        .set({
          title: input.title,
          description: input.description ?? "",
          addressLabel: input.addressLabel,
          areaName: input.areaName,
          placeId: input.placeId,
          genderPolicy: input.genderPolicy,
          ownerLivesOnSite: input.ownerLivesOnSite,
          curfewPolicy: input.curfewPolicy,
          curfewTime: normalizeCurfewTime(input.curfewPolicy, input.curfewTime),
          guestPolicy: input.guestPolicy,
          bathroomType: input.bathroomType,
          updatedAt: now,
        })
        .where(eq(listings.id, listing.id));
      await replaceAmenities(tx, listing.id, input.amenities);
      return { listingId: listing.id };
    });
  });
}

export async function addRoom(actor: ActorRef, rawInput: unknown): Promise<ActionResult<{ roomId: string }>> {
  return runService(async () => {
    const parsed = createRoomSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw serviceError("VALIDATION_ERROR", "Data kamar belum valid.", zodFieldErrors(parsed.error.issues));
    }
    const input = parsed.data;
    const now = await demoClock.now();
    return getDb().transaction(async (tx) => {
      const listing = await loadOwnedEditableListing(tx, actor, input.listingId);
      const room = await insertRoomValues(tx, listing.id, input, now);
      await tx.update(listings).set({ updatedAt: now }).where(eq(listings.id, listing.id));
      return { roomId: room.id };
    });
  });
}

export async function updateRoom(actor: ActorRef, rawInput: unknown): Promise<ActionResult<{ roomId: string }>> {
  return runService(async () => {
    const parsed = updateRoomSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw serviceError("VALIDATION_ERROR", "Data kamar belum valid.", zodFieldErrors(parsed.error.issues));
    }
    const input = parsed.data;
    const now = await demoClock.now();
    return getDb().transaction(async (tx) => {
      const listing = await loadOwnedEditableListing(tx, actor, input.listingId);
      const rows = await tx.select().from(rooms).where(eq(rooms.id, input.roomId)).limit(1);
      const room = rows[0];
      if (!room || room.listingId !== listing.id) {
        throw serviceError("NOT_FOUND", "Kamar tidak ditemukan pada listing ini.");
      }
      if (room.roomName !== input.roomName) {
        const duplicate = await tx
          .select({ id: rooms.id })
          .from(rooms)
          .where(and(eq(rooms.listingId, listing.id), eq(rooms.roomName, input.roomName)))
          .limit(1);
        if (duplicate[0]) {
          throw serviceError("VALIDATION_ERROR", "Nama kamar sudah dipakai pada listing ini.", {
            roomName: ["Nama kamar sudah dipakai."],
          });
        }
      }
      await tx
        .update(rooms)
        .set({
          roomName: input.roomName,
          monthlyPrice: input.monthlyPrice,
          depositAmount: input.depositAmount,
          roomSizeM2: input.roomSizeM2,
          capacity: input.capacity,
          availabilityStatus: input.availabilityStatus,
        })
        .where(eq(rooms.id, room.id));
      await tx.update(listings).set({ updatedAt: now }).where(eq(listings.id, listing.id));
      return { roomId: room.id };
    });
  });
}

export async function moderateListing(actor: ActorRef, rawInput: unknown): Promise<ActionResult<{ listingId: string }>> {
  return runService(async () => {
    requireAdmin(actor);
    const parsed = moderateListingSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw serviceError("VALIDATION_ERROR", "Aksi moderasi tidak valid.", zodFieldErrors(parsed.error.issues));
    }
    const { listingId, action } = parsed.data;
    const now = await demoClock.now();
    return getDb().transaction(async (tx) => {
      const rows = await tx.select().from(listings).where(eq(listings.id, listingId)).limit(1).for("update");
      const listing = rows[0];
      if (!listing) {
        throw serviceError("NOT_FOUND", "Listing tidak ditemukan.");
      }
      if (action === "VERIFY" && listing.ownerId === null) {
        // Imported public rows never become verified listings automatically or by a
        // single click; they stay UNVERIFIED and non-bookable.
        throw serviceError("INVALID_OPERATION", "Listing impor tanpa pemilik tidak dapat diverifikasi.");
      }
      const patch: Partial<typeof listings.$inferInsert> = { updatedAt: now };
      if (action === "VERIFY") patch.verificationStatus = "VERIFIED";
      if (action === "UNVERIFY") patch.verificationStatus = "UNVERIFIED";
      if (action === "ACTIVATE") patch.isActive = true;
      if (action === "DEACTIVATE") patch.isActive = false;
      await tx.update(listings).set(patch).where(eq(listings.id, listing.id));
      return { listingId: listing.id };
    });
  });
}
