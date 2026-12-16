import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb, type Database } from "@/server/db";
import {
  bookings,
  bookingEvents,
  disputes,
  escrowEntries,
  guardianConsents,
  listings,
  notifications,
  paymentIntents,
  rooms,
  surveys,
  users,
  type BookingRow,
  type DisputeRow,
  type EscrowType,
  type ListingRow,
  type PaymentIntentStatus,
  type PaymentMethod,
  type RoomRow,
  type SurveyRow,
  type GuardianConsentRow,
  type BookingStatus,
  type EscrowDirection,
} from "@/server/db/schema";
import { heldBalance } from "@/domain/money";

const tenantUser = alias(users, "tenant_user");
const ownerUser = alias(users, "owner_user");

const bookingListSelection = {
  booking: bookings,
  room: rooms,
  listing: listings,
  tenantName: tenantUser.displayName,
  ownerName: ownerUser.displayName,
  surveyStatus: surveys.status,
} as const;

type BookingListRow = {
  booking: BookingRow;
  room: RoomRow;
  listing: ListingRow;
  tenantName: string | null;
  ownerName: string | null;
  surveyStatus: SurveyRow["status"] | null;
};

function bookingListBase() {
  return getDb()
    .select(bookingListSelection)
    .from(bookings)
    .innerJoin(rooms, eq(rooms.id, bookings.roomId))
    .innerJoin(listings, eq(listings.id, rooms.listingId))
    .innerJoin(tenantUser, eq(tenantUser.id, bookings.tenantId))
    .leftJoin(ownerUser, eq(ownerUser.id, listings.ownerId))
    .leftJoin(surveys, eq(surveys.bookingId, bookings.id));
}

export type BookingListRecord = {
  booking: BookingRow;
  room: RoomRow;
  listing: ListingRow;
  tenantName: string;
  ownerName: string | null;
  surveyStatus: SurveyRow["status"] | null;
};

function normalizeBookingList(rows: BookingListRow[]): BookingListRecord[] {
  return rows.map((row) => ({
    booking: row.booking,
    room: row.room,
    listing: row.listing,
    tenantName: row.tenantName ?? "Pencari",
    ownerName: row.ownerName ?? null,
    surveyStatus: row.surveyStatus ?? null,
  }));
}

export async function listBookingsForTenant(tenantId: string): Promise<BookingListRecord[]> {
  const rows = await bookingListBase()
    .where(eq(bookings.tenantId, tenantId))
    .orderBy(desc(bookings.createdAt), asc(bookings.id));
  return normalizeBookingList(rows);
}

export async function listBookingsForOwner(ownerId: string): Promise<BookingListRecord[]> {
  const rows = await bookingListBase()
    .where(eq(listings.ownerId, ownerId))
    .orderBy(desc(bookings.createdAt), asc(bookings.id));
  return normalizeBookingList(rows);
}

export async function listBookingsForListingOwner(ownerId: string, bookingIds?: string[]): Promise<BookingListRecord[]> {
  const conditions = [eq(listings.ownerId, ownerId)];
  if (bookingIds) {
    if (bookingIds.length === 0) {
      return [];
    }
    conditions.push(inArray(bookings.id, bookingIds));
  }
  const rows = await bookingListBase()
    .where(and(...conditions))
    .orderBy(desc(bookings.createdAt), asc(bookings.id));
  return normalizeBookingList(rows);
}

export async function listAllBookingsForAdmin(): Promise<BookingListRecord[]> {
  const rows = await bookingListBase().orderBy(desc(bookings.createdAt), asc(bookings.id));
  return normalizeBookingList(rows);
}

export type BookingDetail = {
  booking: BookingRow;
  room: RoomRow;
  listing: ListingRow;
  tenantName: string;
  tenantEmail: string | null;
  ownerName: string | null;
  ownerId: string | null;
  survey: SurveyRow | null;
  consent: GuardianConsentRow | null;
  guardianName: string | null;
  paymentIntents: Array<{
    id: string;
    method: PaymentMethod;
    status: PaymentIntentStatus;
    amount: number;
    createdAt: Date;
    paidAt: Date | null;
    expiresAt: Date;
  }>;
  events: Array<{
    id: string;
    fromStatus: BookingStatus | null;
    toStatus: BookingStatus;
    actorType: string;
    actorId: string | null;
    reason: string | null;
    createdAt: Date;
  }>;
  escrowEntries: Array<{
    id: string;
    type: EscrowType;
    amount: number;
    direction: EscrowDirection;
    reference: string;
    reason: string | null;
    createdAt: Date;
  }>;
  dispute: DisputeRow | null;
  escrowBalance: number;
};

export async function findBookingDetail(
  bookingId: string,
  db: Database = getDb(),
): Promise<BookingDetail | null> {
  const rows = await db
    .select({
      booking: bookings,
      room: rooms,
      listing: listings,
      tenantName: tenantUser.displayName,
      tenantEmail: tenantUser.email,
      ownerName: ownerUser.displayName,
    })
    .from(bookings)
    .innerJoin(rooms, eq(rooms.id, bookings.roomId))
    .innerJoin(listings, eq(listings.id, rooms.listingId))
    .innerJoin(tenantUser, eq(tenantUser.id, bookings.tenantId))
    .leftJoin(ownerUser, eq(ownerUser.id, listings.ownerId))
    .where(eq(bookings.id, bookingId))
    .limit(1);
  const row = rows[0];
  if (!row) {
    return null;
  }
  const [surveyRows, consentRows, intents, events, ledger, disputeRows] = await Promise.all([
    db.select().from(surveys).where(eq(surveys.bookingId, bookingId)).limit(1),
    db.select().from(guardianConsents).where(eq(guardianConsents.bookingId, bookingId)).limit(1),
    db
      .select({
        id: paymentIntents.id,
        method: paymentIntents.method,
        status: paymentIntents.status,
        amount: paymentIntents.amount,
        createdAt: paymentIntents.createdAt,
        paidAt: paymentIntents.paidAt,
        expiresAt: paymentIntents.expiresAt,
      })
      .from(paymentIntents)
      .where(eq(paymentIntents.bookingId, bookingId))
      .orderBy(desc(paymentIntents.createdAt)),
    db
      .select({
        id: bookingEvents.id,
        fromStatus: bookingEvents.fromStatus,
        toStatus: bookingEvents.toStatus,
        actorType: bookingEvents.actorType,
        actorId: bookingEvents.actorId,
        reason: bookingEvents.reason,
        createdAt: bookingEvents.createdAt,
      })
      .from(bookingEvents)
      .where(eq(bookingEvents.bookingId, bookingId))
      .orderBy(asc(bookingEvents.createdAt)),
    db
      .select({
        id: escrowEntries.id,
        type: escrowEntries.type,
        amount: escrowEntries.amount,
        direction: escrowEntries.direction,
        reference: escrowEntries.reference,
        reason: escrowEntries.reason,
        createdAt: escrowEntries.createdAt,
      })
      .from(escrowEntries)
      .where(eq(escrowEntries.bookingId, bookingId))
      .orderBy(asc(escrowEntries.createdAt)),
    db.select().from(disputes).where(eq(disputes.bookingId, bookingId)).limit(1),
  ]);

  const consent = consentRows[0] ?? null;
  let guardianName: string | null = null;
  if (consent?.guardianUserId) {
    const guardianRows = await db
      .select({ displayName: users.displayName })
      .from(users)
      .where(eq(users.id, consent.guardianUserId))
      .limit(1);
    guardianName = guardianRows[0]?.displayName ?? null;
  }

  return {
    booking: row.booking,
    room: row.room,
    listing: row.listing,
    tenantName: row.tenantName,
    tenantEmail: row.tenantEmail,
    ownerName: row.ownerName ?? null,
    ownerId: row.listing.ownerId,
    survey: surveyRows[0] ?? null,
    consent,
    guardianName,
    paymentIntents: intents,
    events,
    escrowEntries: ledger,
    dispute: disputeRows[0] ?? null,
    escrowBalance: heldBalance(ledger),
  };
}

export type DisputeQueueItem = {
  dispute: DisputeRow;
  booking: BookingRow;
  listingTitle: string;
  roomName: string;
  tenantName: string;
  openedByName: string;
  escrowBalance: number;
};

export async function listDisputesForAdmin(db: Database = getDb()): Promise<DisputeQueueItem[]> {
  const openedBy = alias(users, "opened_by_user");
  const rows = await db
    .select({
      dispute: disputes,
      booking: bookings,
      listingTitle: listings.title,
      roomName: rooms.roomName,
      tenantName: tenantUser.displayName,
      openedByName: openedBy.displayName,
    })
    .from(disputes)
    .innerJoin(bookings, eq(bookings.id, disputes.bookingId))
    .innerJoin(rooms, eq(rooms.id, bookings.roomId))
    .innerJoin(listings, eq(listings.id, rooms.listingId))
    .innerJoin(tenantUser, eq(tenantUser.id, bookings.tenantId))
    .innerJoin(openedBy, eq(openedBy.id, disputes.openedBy))
    .orderBy(asc(disputes.status), desc(disputes.createdAt));
  const bookingIds = rows.map((row) => row.dispute.bookingId);
  const ledgerRows =
    bookingIds.length > 0
      ? await db
          .select({
            bookingId: escrowEntries.bookingId,
            type: escrowEntries.type,
            amount: escrowEntries.amount,
            direction: escrowEntries.direction,
          })
          .from(escrowEntries)
          .where(inArray(escrowEntries.bookingId, bookingIds))
      : [];
  const balances = new Map<string, number>();
  for (const entry of ledgerRows) {
    const list = balances.get(entry.bookingId) ?? 0;
    balances.set(entry.bookingId, list + (entry.direction === "IN" ? entry.amount : -entry.amount));
  }
  return rows.map((row) => ({
    ...row,
    escrowBalance: balances.get(row.dispute.bookingId) ?? 0,
  }));
}

export type GuardianConsentItem = {
  consent: GuardianConsentRow;
  booking: BookingRow;
  listingTitle: string;
  roomName: string;
  tenantName: string;
};

export async function listConsentsForGuardian(guardianUserId: string, db: Database = getDb()): Promise<GuardianConsentItem[]> {
  const rows = await db
    .select({
      consent: guardianConsents,
      booking: bookings,
      listingTitle: listings.title,
      roomName: rooms.roomName,
      tenantName: tenantUser.displayName,
    })
    .from(guardianConsents)
    .innerJoin(bookings, eq(bookings.id, guardianConsents.bookingId))
    .innerJoin(rooms, eq(rooms.id, bookings.roomId))
    .innerJoin(listings, eq(listings.id, rooms.listingId))
    .innerJoin(tenantUser, eq(tenantUser.id, bookings.tenantId))
    .where(eq(guardianConsents.guardianUserId, guardianUserId))
    .orderBy(desc(guardianConsents.createdAt));
  return rows.map((row) => ({ ...row, tenantName: row.tenantName }));
}

export type NotificationItem = {
  id: string;
  type: string;
  title: string;
  body: string;
  readAt: Date | null;
  createdAt: Date;
};

export async function listNotificationsForUser(userId: string, limit = 20): Promise<NotificationItem[]> {
  return getDb()
    .select({
      id: notifications.id,
      type: notifications.type,
      title: notifications.title,
      body: notifications.body,
      readAt: notifications.readAt,
      createdAt: notifications.createdAt,
    })
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(limit);
}

export async function markAllNotificationsRead(userId: string, now: Date): Promise<void> {
  await getDb()
    .update(notifications)
    .set({ readAt: now })
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
}
