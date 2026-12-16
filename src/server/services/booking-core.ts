import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { HOLDING_BOOKING_STATUSES, transition } from "@/domain/booking/machine";
import { canDebitHeld, heldBalance } from "@/domain/money";
import { addMonthsToDateString } from "@/domain/time";
import type { Database } from "@/server/db";
import {
  bookingEvents,
  bookings,
  escrowEntries,
  listings,
  notifications,
  rooms,
  users,
  type ActorType,
  type BookingRow,
  type BookingStatus,
  type EscrowDirection,
  type EscrowType,
  type ListingRow,
  type RoomRow,
} from "@/server/db/schema";
import { serviceError } from "@/server/services/errors";

export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

export type LockedBooking = {
  booking: BookingRow;
  room: RoomRow;
  listing: ListingRow;
};

export async function lockBooking(tx: Tx, bookingId: string): Promise<LockedBooking> {
  const bookingRows = await tx.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1).for("update");
  const booking = bookingRows[0];
  if (!booking) {
    throw serviceError("NOT_FOUND", "Booking tidak ditemukan.");
  }
  const roomRows = await tx.select().from(rooms).where(eq(rooms.id, booking.roomId)).limit(1);
  const room = roomRows[0];
  if (!room) {
    throw serviceError("NOT_FOUND", "Kamar untuk booking ini tidak ditemukan.");
  }
  const listingRows = await tx.select().from(listings).where(eq(listings.id, room.listingId)).limit(1).for("share");
  const listing = listingRows[0];
  if (!listing) {
    throw serviceError("NOT_FOUND", "Listing untuk booking ini tidak ditemukan.");
  }
  return { booking, room, listing };
}

export async function hasOverlappingHoldingBooking(
  tx: Tx,
  input: { roomId: string; startDate: string; durationMonths: number; excludeBookingId?: string },
): Promise<boolean> {
  const endDate = addMonthsToDateString(input.startDate, input.durationMonths);
  const conditions = [
    eq(bookings.roomId, input.roomId),
    inArray(bookings.status, [...HOLDING_BOOKING_STATUSES]),
    sql`${bookings.startDate} < ${endDate}::date`,
    sql`(${bookings.startDate} + (${bookings.durationMonths} * interval '1 month')) > ${input.startDate}::date`,
  ];
  if (input.excludeBookingId) {
    conditions.push(ne(bookings.id, input.excludeBookingId));
  }
  const rows = await tx
    .select({ id: bookings.id })
    .from(bookings)
    .where(and(...conditions))
    .limit(1);
  return rows.length > 0;
}

/**
 * Replay check for a specific command before state preconditions are evaluated.
 * A key that was already used for a different booking/transition/actor conflicts.
 */
export async function assertTransitionReplay(
  tx: Tx,
  input: {
    bookingId: string;
    idempotencyKey: string;
    to: BookingStatus;
    actorType: ActorType;
    actorId: string | null;
  },
): Promise<boolean> {
  const existing = await tx
    .select()
    .from(bookingEvents)
    .where(eq(bookingEvents.idempotencyKey, input.idempotencyKey))
    .limit(1);
  if (!existing[0]) {
    return false;
  }
  const event = existing[0];
  const expectedActorId = input.actorType === "SYSTEM" ? null : input.actorId;
  if (
    event.bookingId === input.bookingId &&
    event.toStatus === input.to &&
    event.actorType === input.actorType &&
    event.actorId === expectedActorId
  ) {
    return true;
  }
  throw serviceError("IDEMPOTENCY_CONFLICT", "Idempotency key sudah dipakai untuk aksi lain.");
}

export type ApplyTransitionInput = {
  booking: BookingRow;
  to: BookingStatus;
  actor: { type: ActorType; id: string | null };
  reason?: string | null;
  idempotencyKey: string;
  now: Date;
  patch?: Partial<typeof bookings.$inferInsert>;
};

export type ApplyTransitionResult = {
  booking: BookingRow;
  from: BookingStatus;
  to: BookingStatus;
  replayed: boolean;
};

/**
 * The single write path for booking status: checks the idempotency key, delegates
 * the rule check to the pure domain transition(), updates the booking row, and
 * appends the booking_event in the caller's transaction.
 */
export async function applyBookingTransition(
  tx: Tx,
  input: ApplyTransitionInput,
): Promise<ApplyTransitionResult> {
  const existing = await tx
    .select()
    .from(bookingEvents)
    .where(eq(bookingEvents.idempotencyKey, input.idempotencyKey))
    .limit(1);
  if (existing[0]) {
    const event = existing[0];
    if (
      event.bookingId === input.booking.id &&
      event.toStatus === input.to &&
      event.actorType === input.actor.type &&
      (event.actorId ?? null) === (input.actor.type === "SYSTEM" ? null : input.actor.id)
    ) {
      return {
        booking: input.booking,
        from: event.fromStatus ?? input.booking.status,
        to: event.toStatus,
        replayed: true,
      };
    }
    throw serviceError("IDEMPOTENCY_CONFLICT", "Idempotency key sudah dipakai untuk aksi lain.");
  }

  const actorId = input.actor.type === "SYSTEM" ? "system" : (input.actor.id ?? "");
  const result = transition(input.booking.status, {
    bookingId: input.booking.id,
    to: input.to,
    actor: { type: input.actor.type, id: actorId },
    reason: input.reason ?? undefined,
    idempotencyKey: input.idempotencyKey,
    now: input.now,
  });
  if (!result.ok) {
    throw serviceError(result.code, result.message);
  }
  const updatedRows = await tx
    .update(bookings)
    .set({ status: input.to, updatedAt: input.now, ...(input.patch ?? {}) })
    .where(eq(bookings.id, input.booking.id))
    .returning();
  const updated = updatedRows[0];
  if (!updated) {
    throw serviceError("NOT_FOUND", "Booking tidak ditemukan saat memperbarui status.");
  }
  await tx.insert(bookingEvents).values({
    bookingId: input.booking.id,
    fromStatus: result.event.fromStatus,
    toStatus: result.event.toStatus,
    actorType: result.event.actorType,
    actorId: input.actor.type === "SYSTEM" ? null : input.actor.id,
    reason: result.event.reason,
    idempotencyKey: result.event.idempotencyKey,
    createdAt: result.event.createdAt,
  });
  return { booking: updated, from: result.from, to: result.to, replayed: false };
}

export async function heldBalanceFor(tx: Tx, bookingId: string): Promise<number> {
  const entries = await tx
    .select({
      type: escrowEntries.type,
      amount: escrowEntries.amount,
      direction: escrowEntries.direction,
    })
    .from(escrowEntries)
    .where(eq(escrowEntries.bookingId, bookingId));
  return heldBalance(entries);
}

export async function addEscrowEntry(
  tx: Tx,
  input: {
    bookingId: string;
    type: EscrowType;
    amount: number;
    direction: EscrowDirection;
    reference: string;
    reason?: string | null;
    now: Date;
  },
): Promise<{ replayed: boolean }> {
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) {
    throw serviceError("VALIDATION_ERROR", "Nominal ledger harus integer rupiah positif.");
  }
  const existing = await tx
    .select()
    .from(escrowEntries)
    .where(eq(escrowEntries.reference, input.reference))
    .limit(1);
  if (existing[0]) {
    const entry = existing[0];
    if (
      entry.bookingId === input.bookingId &&
      entry.type === input.type &&
      entry.amount === input.amount &&
      entry.direction === input.direction
    ) {
      return { replayed: true };
    }
    throw serviceError("IDEMPOTENCY_CONFLICT", "Referensi ledger sudah dipakai untuk entri lain.");
  }
  if (input.direction === "OUT") {
    const balance = await heldBalanceFor(tx, input.bookingId);
    if (!canDebitHeld(balance, input.amount)) {
      throw serviceError("INSUFFICIENT_HELD_BALANCE", "Saldo dana ditahan tidak mencukupi untuk aksi ini.");
    }
  }
  await tx.insert(escrowEntries).values({
    bookingId: input.bookingId,
    type: input.type,
    amount: input.amount,
    direction: input.direction,
    reference: input.reference,
    reason: input.reason ?? null,
    createdAt: input.now,
  });
  return { replayed: false };
}

export async function notify(
  tx: Tx,
  input: { userId: string; type: string; title: string; body: string; now: Date },
): Promise<void> {
  await tx.insert(notifications).values({
    userId: input.userId,
    type: input.type,
    title: input.title,
    body: input.body,
    createdAt: input.now,
  });
}

export async function notifyAdmins(
  tx: Tx,
  input: { type: string; title: string; body: string; now: Date },
): Promise<void> {
  const admins = await tx.select({ id: users.id }).from(users).where(eq(users.role, "ADMIN"));
  for (const admin of admins) {
    await notify(tx, { ...input, userId: admin.id });
  }
}

export async function hasActiveDispute(tx: Tx, bookingId: string): Promise<boolean> {
  const rows = await tx
    .select({ id: sql<string>`disputes.id` })
    .from(sql`disputes`)
    .where(sql`disputes.booking_id = ${bookingId} and disputes.status in ('OPEN', 'UNDER_REVIEW')`)
    .limit(1);
  return rows.length > 0;
}
