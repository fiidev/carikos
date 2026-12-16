import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm";
import { getDb, type Database } from "@/server/db";
import {
  amenities,
  bookings,
  listingAmenities,
  listings,
  ownerProfiles,
  rooms,
  users,
  type AvailabilityStatus,
  type BathroomType,
  type BookingStatus,
  type CurfewPolicy,
  type GenderPolicy,
  type GuestPolicy,
  type ListingRow,
  type ListingSource,
  type RoomRow,
  type VerificationStatus,
} from "@/server/db/schema";
import { HOLDING_BOOKING_STATUSES } from "@/domain/booking/machine";
import { addDaysToDateString } from "@/domain/time";

export type ListingSummary = {
  id: string;
  slug: string;
  title: string;
  areaName: string;
  city: string;
  placeId: string | null;
  genderPolicy: GenderPolicy;
  ownerLivesOnSite: boolean | null;
  curfewPolicy: CurfewPolicy;
  curfewTime: string | null;
  guestPolicy: GuestPolicy;
  bathroomType: BathroomType;
  amenitiesKnown: boolean;
  unknownAmenities: string[];
  verificationStatus: VerificationStatus;
  source: ListingSource;
  sourceUrl: string | null;
  ownerId: string | null;
  ownerName: string | null;
  minMonthlyPrice: number | null;
  maxMonthlyPrice: number | null;
  maxRoomSizeM2: number | null;
  roomCount: number;
  availableRoomCount: number;
  amenities: string[];
};

export type ListingSearchFilters = {
  areaName: string | null;
  genderPolicy: GenderPolicy | null;
  maxMonthlyPrice: number | null;
  requiredAmenities: string[];
  bathroomType: BathroomType | null;
  availableFrom: string | null;
};

const HOLDING_STATUS_LIST = sql.join(
  HOLDING_BOOKING_STATUSES.map((status) => sql`${status}`),
  sql`, `,
);

function summarySelection() {
  return {
    id: listings.id,
    slug: listings.slug,
    title: listings.title,
    areaName: listings.areaName,
    city: listings.city,
    placeId: listings.placeId,
    genderPolicy: listings.genderPolicy,
    ownerLivesOnSite: listings.ownerLivesOnSite,
    curfewPolicy: listings.curfewPolicy,
    curfewTime: listings.curfewTime,
    guestPolicy: listings.guestPolicy,
    bathroomType: listings.bathroomType,
    amenitiesKnown: listings.amenitiesKnown,
    unknownAmenities: listings.unknownAmenities,
    verificationStatus: listings.verificationStatus,
    source: listings.source,
    sourceUrl: listings.sourceUrl,
    ownerId: listings.ownerId,
    ownerName: users.displayName,
  } as const;
}

function baseSummary(row: {
  id: string;
  slug: string;
  title: string;
  areaName: string;
  city: string;
  placeId: string | null;
  genderPolicy: GenderPolicy;
  ownerLivesOnSite: boolean | null;
  curfewPolicy: CurfewPolicy;
  curfewTime: string | null;
  guestPolicy: GuestPolicy;
  bathroomType: BathroomType;
  amenitiesKnown: boolean;
  unknownAmenities: string[];
  verificationStatus: VerificationStatus;
  source: ListingSource;
  sourceUrl: string | null;
  ownerId: string | null;
  ownerName: string | null;
}): ListingSummary {
  return {
    ...row,
    ownerName: row.ownerName ?? null,
    minMonthlyPrice: null,
    maxMonthlyPrice: null,
    maxRoomSizeM2: null,
    roomCount: 0,
    availableRoomCount: 0,
    amenities: [],
  };
}

export async function findSearchCandidateListings(
  filters: ListingSearchFilters,
  db: Database = getDb(),
): Promise<ListingSummary[]> {
  const conditions = [
    eq(listings.isActive, true),
    eq(listings.city, "Malang"),
    sql`exists (select 1 from ${rooms} r where r.listing_id = ${listings.id} and r.is_active = true)`,
  ];
  if (filters.areaName) {
    conditions.push(eq(listings.areaName, filters.areaName));
  }
  if (filters.genderPolicy) {
    conditions.push(
      or(eq(listings.genderPolicy, filters.genderPolicy), eq(listings.genderPolicy, "UNKNOWN"))!,
    );
  }
  if (filters.bathroomType) {
    conditions.push(
      or(eq(listings.bathroomType, filters.bathroomType), eq(listings.bathroomType, "UNKNOWN"))!,
    );
  }
  if (filters.maxMonthlyPrice !== null) {
    const max = filters.maxMonthlyPrice;
    conditions.push(
      sql`exists (select 1 from ${rooms} r where r.listing_id = ${listings.id} and r.is_active = true and r.monthly_price <= ${max})`,
    );
  }
  for (const key of filters.requiredAmenities) {
    conditions.push(
      sql`(exists (select 1 from ${listingAmenities} la join ${amenities} a on a.id = la.amenity_id where la.listing_id = ${listings.id} and a.key = ${key}) or ${listings.amenitiesKnown} = false or ${key} = any(${listings.unknownAmenities}))`,
    );
  }
  if (filters.availableFrom) {
    const from = filters.availableFrom;
    // ASSUMPTION: a search start date checks a one-month stay window (30 days) for overlap.
    const end = addDaysToDateString(from, 30);
    conditions.push(
      sql`exists (select 1 from ${rooms} r where r.listing_id = ${listings.id} and r.is_active = true and r.availability_status in ('AVAILABLE', 'UNKNOWN') and not exists (select 1 from ${bookings} b where b.room_id = r.id and b.status in (${HOLDING_STATUS_LIST}) and b.start_date < ${end}::date and (b.start_date + (b.duration_months * interval '1 month')) > ${from}::date))`,
    );
  }

  const rows = await db
    .select(summarySelection())
    .from(listings)
    .leftJoin(users, eq(users.id, listings.ownerId))
    .where(and(...conditions))
    .orderBy(asc(listings.title), asc(listings.id));

  return rows.map((row) => baseSummary({ ...row, ownerName: row.ownerName ?? null }));
}

export async function attachListingSummaries(
  summaries: ListingSummary[],
  db: Database = getDb(),
): Promise<ListingSummary[]> {
  if (summaries.length === 0) {
    return [];
  }
  const listingIds = summaries.map((item) => item.id);
  const roomRows = await db
    .select()
    .from(rooms)
    .where(and(inArray(rooms.listingId, listingIds), eq(rooms.isActive, true)));
  const amenityRows = await db
    .select({ listingId: listingAmenities.listingId, key: amenities.key })
    .from(listingAmenities)
    .innerJoin(amenities, eq(amenities.id, listingAmenities.amenityId))
    .where(inArray(listingAmenities.listingId, listingIds));

  const roomsByListing = new Map<string, RoomRow[]>();
  for (const room of roomRows) {
    const list = roomsByListing.get(room.listingId) ?? [];
    list.push(room);
    roomsByListing.set(room.listingId, list);
  }
  const amenitiesByListing = new Map<string, string[]>();
  for (const row of amenityRows) {
    const list = amenitiesByListing.get(row.listingId) ?? [];
    list.push(row.key);
    amenitiesByListing.set(row.listingId, list);
  }
  return summaries.map((summary) => {
    const listingRooms = roomsByListing.get(summary.id) ?? [];
    const prices = listingRooms.map((room) => room.monthlyPrice);
    const sizes = listingRooms
      .map((room) => room.roomSizeM2)
      .filter((size): size is number => typeof size === "number");
    return {
      ...summary,
      minMonthlyPrice: prices.length > 0 ? Math.min(...prices) : null,
      maxMonthlyPrice: prices.length > 0 ? Math.max(...prices) : null,
      maxRoomSizeM2: sizes.length > 0 ? Math.max(...sizes) : null,
      roomCount: listingRooms.length,
      availableRoomCount: listingRooms.filter((room) => room.availabilityStatus === "AVAILABLE").length,
      amenities: (amenitiesByListing.get(summary.id) ?? []).sort(),
    };
  });
}

export async function loadRoomsAndHoldingBookings(
  listingIds: string[],
  db: Database = getDb(),
): Promise<{
  roomsByListing: Map<string, RoomRow[]>;
  bookingsByRoom: Map<string, Array<{ startDate: string; durationMonths: number; status: BookingStatus }>>;
}> {
  const roomsByListing = new Map<string, RoomRow[]>();
  const bookingsByRoom = new Map<string, Array<{ startDate: string; durationMonths: number; status: BookingStatus }>>();
  if (listingIds.length === 0) {
    return { roomsByListing, bookingsByRoom };
  }
  const roomRows = await db
    .select()
    .from(rooms)
    .where(and(inArray(rooms.listingId, listingIds), eq(rooms.isActive, true)));
  for (const room of roomRows) {
    const list = roomsByListing.get(room.listingId) ?? [];
    list.push(room);
    roomsByListing.set(room.listingId, list);
  }
  const roomIds = roomRows.map((room) => room.id);
  if (roomIds.length > 0) {
    const bookingRows = await db
      .select({
        roomId: bookings.roomId,
        startDate: bookings.startDate,
        durationMonths: bookings.durationMonths,
        status: bookings.status,
      })
      .from(bookings)
      .where(and(inArray(bookings.roomId, roomIds), inArray(bookings.status, [...HOLDING_BOOKING_STATUSES])));
    for (const booking of bookingRows) {
      const list = bookingsByRoom.get(booking.roomId) ?? [];
      list.push(booking);
      bookingsByRoom.set(booking.roomId, list);
    }
  }
  return { roomsByListing, bookingsByRoom };
}

export async function listRecentActiveListings(limit: number, db: Database = getDb()): Promise<ListingSummary[]> {
  const rows = await db
    .select(summarySelection())
    .from(listings)
    .leftJoin(users, eq(users.id, listings.ownerId))
    .where(
      and(
        eq(listings.isActive, true),
        eq(listings.city, "Malang"),
        sql`exists (select 1 from ${rooms} r where r.listing_id = ${listings.id} and r.is_active = true)`,
      ),
    )
    .orderBy(desc(listings.verificationStatus), desc(listings.createdAt), asc(listings.title))
    .limit(limit);
  return attachListingSummaries(
    rows.map((row) => baseSummary({ ...row, ownerName: row.ownerName ?? null })),
    db,
  );
}

export type ListingDetail = {
  listing: ListingRow;
  ownerName: string | null;
  ownerVerification: VerificationStatus | null;
  rooms: RoomRow[];
  amenities: string[];
};

export async function findListingDetailBySlug(
  slug: string,
  options: { includeInactive?: boolean } = {},
  db: Database = getDb(),
): Promise<ListingDetail | null> {
  const conditions = [eq(listings.slug, slug)];
  if (!options.includeInactive) {
    conditions.push(eq(listings.isActive, true));
  }
  const rows = await db
    .select({
      listing: listings,
      ownerName: users.displayName,
    })
    .from(listings)
    .leftJoin(users, eq(users.id, listings.ownerId))
    .where(and(...conditions))
    .limit(1);
  const row = rows[0];
  if (!row) {
    return null;
  }
  const [roomRows, amenityRows, ownerProfileRows] = await Promise.all([
    db
      .select()
      .from(rooms)
      .where(and(eq(rooms.listingId, row.listing.id), eq(rooms.isActive, true)))
      .orderBy(asc(rooms.monthlyPrice), asc(rooms.roomName)),
    db
      .select({ key: amenities.key })
      .from(listingAmenities)
      .innerJoin(amenities, eq(amenities.id, listingAmenities.amenityId))
      .where(eq(listingAmenities.listingId, row.listing.id)),
    row.listing.ownerId
      ? db
          .select({ verificationStatus: ownerProfiles.verificationStatus })
          .from(ownerProfiles)
          .where(eq(ownerProfiles.userId, row.listing.ownerId))
          .limit(1)
      : Promise.resolve([]),
  ]);
  const ownerVerification: VerificationStatus | null = ownerProfileRows[0]?.verificationStatus ?? null;
  return {
    listing: row.listing,
    ownerName: row.ownerName ?? null,
    ownerVerification,
    rooms: roomRows,
    amenities: amenityRows.map((item) => item.key).sort(),
  };
}

export type OwnerListingRow = ListingRow & { ownerName: string | null };

export async function listListingsForOwner(ownerId: string, db: Database = getDb()): Promise<OwnerListingRow[]> {
  const rows = await db
    .select({ listing: listings, ownerName: users.displayName })
    .from(listings)
    .leftJoin(users, eq(users.id, listings.ownerId))
    .where(eq(listings.ownerId, ownerId))
    .orderBy(desc(listings.createdAt), asc(listings.title));
  return rows.map((row) => ({ ...row.listing, ownerName: row.ownerName ?? null }));
}

export async function listAllListingsForAdmin(db: Database = getDb()): Promise<
  Array<{ listing: ListingRow; ownerName: string | null; roomCount: number; minPrice: number | null }>
> {
  const rows = await db
    .select({ listing: listings, ownerName: users.displayName })
    .from(listings)
    .leftJoin(users, eq(users.id, listings.ownerId))
    .orderBy(asc(listings.source), asc(listings.title));
  const roomRows = await db
    .select({ listingId: rooms.listingId, monthlyPrice: rooms.monthlyPrice, isActive: rooms.isActive })
    .from(rooms);
  const byListing = new Map<string, { roomCount: number; minPrice: number | null }>();
  for (const room of roomRows) {
    if (!room.isActive) continue;
    const entry = byListing.get(room.listingId) ?? { roomCount: 0, minPrice: null };
    entry.roomCount += 1;
    entry.minPrice = entry.minPrice === null ? room.monthlyPrice : Math.min(entry.minPrice, room.monthlyPrice);
    byListing.set(room.listingId, entry);
  }
  return rows.map((row) => ({
    listing: row.listing,
    ownerName: row.ownerName ?? null,
    roomCount: byListing.get(row.listing.id)?.roomCount ?? 0,
    minPrice: byListing.get(row.listing.id)?.minPrice ?? null,
  }));
}

export async function findListingWithRoomsById(
  listingId: string,
  db: Database = getDb(),
): Promise<{ listing: ListingRow; rooms: RoomRow[]; amenityKeys: string[] } | null> {
  const rows = await db.select().from(listings).where(eq(listings.id, listingId)).limit(1);
  const listing = rows[0];
  if (!listing) {
    return null;
  }
  const [roomRows, amenityRows] = await Promise.all([
    db.select().from(rooms).where(eq(rooms.listingId, listingId)).orderBy(asc(rooms.roomName)),
    db
      .select({ key: amenities.key })
      .from(listingAmenities)
      .innerJoin(amenities, eq(amenities.id, listingAmenities.amenityId))
      .where(eq(listingAmenities.listingId, listingId)),
  ]);
  return { listing, rooms: roomRows, amenityKeys: amenityRows.map((item) => item.key).sort() };
}

export async function listRoomsForListing(listingId: string, db: Database = getDb()): Promise<RoomRow[]> {
  return db.select().from(rooms).where(eq(rooms.listingId, listingId)).orderBy(asc(rooms.roomName));
}

export type { AvailabilityStatus };
