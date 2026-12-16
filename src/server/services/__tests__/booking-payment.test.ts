import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/server/db";
import {
  bookingEvents,
  bookings,
  escrowEntries,
  listings,
  paymentIntents,
  rooms,
} from "@/server/db/schema";
import { heldBalance } from "@/domain/money";
import {
  cancelBooking,
  checkIn,
  createBooking,
  openDispute,
  resolveDispute,
  respondToBooking,
  simulatePayment,
} from "@/server/services/bookings";
import { chooseBookingPath } from "@/server/services/surveys";
import { advanceDemoClock } from "@/server/services/clock";
import { runDueJobs } from "@/server/services/jobs";
import {
  ADMIN,
  OTHER_OWNER,
  OTHER_TENANT,
  OWNER,
  ROOM,
  TENANT,
  TEST_NOW,
  expectError,
  expectOk,
  key,
  setDemoClock,
  setupTestDatabase,
  type TestDb,
} from "@/test-utils/db";

const START_DATE = "2026-12-20";

let testDb: TestDb | null = null;

beforeAll(async () => {
  testDb = await setupTestDatabase();
});

afterAll(async () => {
  await testDb?.cleanup();
});

beforeEach(async () => {
  if (!testDb) return;
  await setDemoClock(TEST_NOW);
});

async function createAdultBooking(roomId: string, startDate = START_DATE, durationMonths = 2) {
  return expectOk(
    await createBooking(TENANT, {
      idempotencyKey: key("create"),
      roomId,
      startDate,
      durationMonths,
    }),
  );
}

async function acceptBooking(bookingId: string) {
  return expectOk(
    await respondToBooking(OWNER, {
      bookingId,
      decision: "ACCEPT",
      idempotencyKey: key("accept"),
    }),
  );
}

async function payBooking(bookingId: string, keyValue = key("pay")) {
  return {
    keyValue,
    result: await simulatePayment(TENANT, {
      bookingId,
      method: "VA",
      outcome: "SUCCESS",
      idempotencyKey: keyValue,
    }),
  };
}

describe.skipIf(false)("booking + payment service (PostgreSQL)", () => {
  it("rejects creation by non-tenant, past start date, unavailable rooms and imported listings", async () => {
    if (!testDb) return;
    expectError(
      await createBooking(OWNER, {
        idempotencyKey: key("wrong-role"),
        roomId: ROOM.kos01RoomA01,
        startDate: START_DATE,
        durationMonths: 1,
      }),
      "FORBIDDEN",
    );
    expectError(
      await createBooking(TENANT, {
        idempotencyKey: key("past-date"),
        roomId: ROOM.kos01RoomA01,
        startDate: "2026-12-15",
        durationMonths: 1,
      }),
      "VALIDATION_ERROR",
    );
    expectError(
      await createBooking(TENANT, {
        idempotencyKey: key("unavailable"),
        roomId: ROOM.kos08RoomH01,
        startDate: START_DATE,
        durationMonths: 1,
      }),
      "ROOM_UNAVAILABLE",
    );
    expectError(
      await createBooking(TENANT, {
        idempotencyKey: key("missing-room"),
        roomId: "b0000000-0000-4000-8000-0000000000ff",
        startDate: START_DATE,
        durationMonths: 1,
      }),
      "NOT_FOUND",
    );

    const importedRooms = await getDb()
      .select({ id: rooms.id })
      .from(rooms)
      .innerJoin(listings, eq(listings.id, rooms.listingId))
      .where(inArray(listings.source, ["IMPORTED_MAMIKOS", "IMPORTED_PAPIKOST"]))
      .limit(1);
    expect(importedRooms[0]).toBeTruthy();
    expectError(
      await createBooking(TENANT, {
        idempotencyKey: key("imported"),
        roomId: importedRooms[0].id,
        startDate: START_DATE,
        durationMonths: 1,
      }),
      "ROOM_UNAVAILABLE",
    );
  });

  it("creates a booking with server-computed totals and replays idempotently", async () => {
    if (!testDb) return;
    const createKey = key("replay");
    const created = expectOk(
      await createBooking(TENANT, {
        idempotencyKey: createKey,
        roomId: ROOM.kos01RoomA01,
        startDate: START_DATE,
        durationMonths: 3,
      }),
    );
    expect(created.status).toBe("PENDING_OWNER");
    expect(created.replayed).toBe(false);

    const replay = expectOk(
      await createBooking(TENANT, {
        idempotencyKey: createKey,
        roomId: ROOM.kos01RoomA01,
        startDate: START_DATE,
        durationMonths: 3,
      }),
    );
    expect(replay.bookingId).toBe(created.bookingId);
    expect(replay.replayed).toBe(true);

    expectError(
      await createBooking(TENANT, {
        idempotencyKey: createKey,
        roomId: ROOM.kos01RoomA02,
        startDate: START_DATE,
        durationMonths: 3,
      }),
      "IDEMPOTENCY_CONFLICT",
    );
    expectError(
      await createBooking(OTHER_TENANT, {
        idempotencyKey: createKey,
        roomId: ROOM.kos01RoomA01,
        startDate: START_DATE,
        durationMonths: 3,
      }),
      "IDEMPOTENCY_CONFLICT",
    );

    const [row] = await getDb().select().from(bookings).where(eq(bookings.id, created.bookingId));
    expect(row.rentAmount).toBe(1_150_000 * 3);
    expect(row.depositAmount).toBe(0);
    expect(row.serviceFee).toBe(0);
    expect(row.totalAmount).toBe(3_450_000);
    expect(row.ownerResponseDueAt?.toISOString()).toBe("2026-12-17T03:00:00.000Z");
    const events = await getDb()
      .select()
      .from(bookingEvents)
      .where(eq(bookingEvents.bookingId, created.bookingId));
    expect(events).toHaveLength(1);
    expect(events[0].toStatus).toBe("PENDING_OWNER");
  });

  it("enforces owner ownership, accept -> hold, and transitions only through the machine", async () => {
    if (!testDb) return;
    const { bookingId } = await createAdultBooking(ROOM.kos01RoomA01, START_DATE, 1);

    expectError(
      await respondToBooking(OTHER_OWNER, {
        bookingId,
        decision: "ACCEPT",
        idempotencyKey: key("other-owner"),
      }),
      "FORBIDDEN",
    );
    expectError(
      await respondToBooking(TENANT, {
        bookingId,
        decision: "ACCEPT",
        idempotencyKey: key("tenant-accept"),
      }),
      "FORBIDDEN",
    );
    // Paying before owner acceptance is not allowed.
    expectError(
      await simulatePayment(TENANT, {
        bookingId,
        method: "VA",
        outcome: "SUCCESS",
        idempotencyKey: key("early-pay"),
      }),
      "PAYMENT_NOT_READY",
    );

    const accepted = await acceptBooking(bookingId);
    expect(accepted.status).toBe("PENDING_PAYMENT");
    const [afterAccept] = await getDb().select().from(bookings).where(eq(bookings.id, bookingId));
    expect(afterAccept.paymentDueAt?.toISOString()).toBe("2026-12-16T03:30:00.000Z");

    // Cannot accept twice or reject after accepting.
    expectError(
      await respondToBooking(OWNER, {
        bookingId,
        decision: "ACCEPT",
        idempotencyKey: key("accept-twice"),
      }),
      "INVALID_TRANSITION",
    );
    expectError(
      await respondToBooking(OWNER, {
        bookingId,
        decision: "REJECT",
        idempotencyKey: key("reject-after"),
      }),
      "INVALID_TRANSITION",
    );
    // Cannot cancel once confirmed.
    const { result } = await payBooking(bookingId);
    expectOk(result);
    expectError(
      await cancelBooking(TENANT, { bookingId, idempotencyKey: key("cancel-late") }),
      "INVALID_TRANSITION",
    );
    // Cannot book the same room/range while it is held.
    expectError(
      await createBooking(OTHER_TENANT, {
        idempotencyKey: key("overlap-create"),
        roomId: ROOM.kos01RoomA01,
        startDate: START_DATE,
        durationMonths: 1,
      }),
      "ROOM_UNAVAILABLE",
    );
  });

  it("handles failed payments, duplicate payment idempotency and atomic HOLD ledger", async () => {
    if (!testDb) return;
    const { bookingId } = await createAdultBooking(ROOM.kos01RoomA02, START_DATE, 1);
    await acceptBooking(bookingId);

    expectError(
      await simulatePayment(OTHER_TENANT, {
        bookingId,
        method: "VA",
        outcome: "FAIL",
        idempotencyKey: key("other-pay"),
      }),
      "FORBIDDEN",
    );

    const failKey = key("fail");
    const failed = expectOk(
      await simulatePayment(TENANT, {
        bookingId,
        method: "EWALLET",
        outcome: "FAIL",
        idempotencyKey: failKey,
      }),
    );
    expect(failed.paymentStatus).toBe("FAILED");
    expect(failed.bookingStatus).toBe("PENDING_PAYMENT");
    const failReplay = expectOk(
      await simulatePayment(TENANT, {
        bookingId,
        method: "EWALLET",
        outcome: "FAIL",
        idempotencyKey: failKey,
      }),
    );
    expect(failReplay.replayed).toBe(true);
    // Same key reused for a different outcome is a conflict.
    expectError(
      await simulatePayment(TENANT, {
        bookingId,
        method: "EWALLET",
        outcome: "SUCCESS",
        idempotencyKey: failKey,
      }),
      "IDEMPOTENCY_CONFLICT",
    );

    const successKey = key("success");
    const paid = expectOk(
      await simulatePayment(TENANT, {
        bookingId,
        method: "VA",
        outcome: "SUCCESS",
        idempotencyKey: successKey,
      }),
    );
    expect(paid).toMatchObject({ paymentStatus: "SUCCEEDED", bookingStatus: "CONFIRMED", replayed: false });

    // Duplicate success with the same key replays without a second ledger entry.
    const paidReplay = expectOk(
      await simulatePayment(TENANT, {
        bookingId,
        method: "VA",
        outcome: "SUCCESS",
        idempotencyKey: successKey,
      }),
    );
    expect(paidReplay.replayed).toBe(true);

    // A brand new key on an already confirmed booking cannot charge again.
    expectError(
      await simulatePayment(TENANT, {
        bookingId,
        method: "VA",
        outcome: "SUCCESS",
        idempotencyKey: key("second-charge"),
      }),
      "PAYMENT_NOT_READY",
    );

    const intents = await getDb()
      .select()
      .from(paymentIntents)
      .where(eq(paymentIntents.bookingId, bookingId));
    expect(intents.map((intent) => intent.status).sort()).toEqual(["FAILED", "SUCCEEDED"]);

    const ledger = await getDb()
      .select()
      .from(escrowEntries)
      .where(eq(escrowEntries.bookingId, bookingId));
    expect(ledger).toHaveLength(1);
    expect(ledger[0]).toMatchObject({
      type: "HOLD",
      direction: "IN",
      amount: 1_200_000,
      reference: `hold:${bookingId}`,
    });
    expect(heldBalance(ledger)).toBe(1_200_000);
  });

  it("expires owner SLA and payment deadline through due jobs", async () => {
    if (!testDb) return;
    const sla = await createAdultBooking(ROOM.kos01RoomA01, "2027-03-10", 1);
    // Advance past owner response SLA (24h).
    expectOk(
      await advanceDemoClock(ADMIN, {
        minutes: 24 * 60 + 1,
        idempotencyKey: key("advance-sla"),
      }),
    );
    const [slaRow] = await getDb().select().from(bookings).where(eq(bookings.id, sla.bookingId));
    expect(slaRow.status).toBe("EXPIRED");
    expectError(
      await respondToBooking(OWNER, {
        bookingId: sla.bookingId,
        decision: "ACCEPT",
        idempotencyKey: key("late-accept"),
      }),
      "INVALID_TRANSITION",
    );

    // New booking on the same room is allowed after expiry.
    await setDemoClock("2026-12-17T03:05:00.000Z");
    const payment = await createAdultBooking(ROOM.kos01RoomA01, "2027-05-01", 1);
    await acceptBooking(payment.bookingId);
    expectOk(
      await advanceDemoClock(ADMIN, {
        minutes: 31,
        idempotencyKey: key("advance-pay"),
      }),
    );
    const [expiredRow] = await getDb().select().from(bookings).where(eq(bookings.id, payment.bookingId));
    expect(expiredRow.status).toBe("EXPIRED");
    expectError(
      await simulatePayment(TENANT, {
        bookingId: payment.bookingId,
        method: "VA",
        outcome: "SUCCESS",
        idempotencyKey: key("pay-expired"),
      }),
      "PAYMENT_NOT_READY",
    );
  });

  it("check-in is blocked before start date and moves CONFIRMED -> WAITING_MOVE_IN -> CHECKED_IN", async () => {
    if (!testDb) return;
    const { bookingId } = await createAdultBooking(ROOM.kos01RoomA01, "2027-06-10", 1);
    await acceptBooking(bookingId);
    expectOk((await payBooking(bookingId)).result);

    // DIRECT path moves to WAITING_MOVE_IN.
    const direct = expectOk(
      await chooseBookingPath(TENANT, {
        bookingId,
        path: "DIRECT",
        proposedAt: null,
        idempotencyKey: key("direct"),
      }),
    );
    expect(direct.status).toBe("WAITING_MOVE_IN");

    expectError(
      await checkIn(TENANT, { bookingId, idempotencyKey: key("early-checkin") }),
      "TOO_EARLY",
    );
    // Advance clock to 2027-06-10 08:00 WIB (01:00Z).
    await setDemoClock("2027-06-10T01:00:00.000Z");
    expectOk(await checkIn(TENANT, { bookingId, idempotencyKey: key("checkin") }));
    const [checkedIn] = await getDb().select().from(bookings).where(eq(bookings.id, bookingId));
    expect(checkedIn.status).toBe("CHECKED_IN");
    expect(checkedIn.checkInAt?.toISOString()).toBe("2027-06-10T01:00:00.000Z");

    expectError(
      await checkIn(TENANT, { bookingId, idempotencyKey: key("double-checkin") }),
      "INVALID_TRANSITION",
    );

    // Auto-release 24h after check-in.
    const summary = await runDueJobs(new Date("2027-06-11T01:00:01.000Z"));
    expect(summary.autoReleased).toBeGreaterThanOrEqual(1);
    const [completed] = await getDb().select().from(bookings).where(eq(bookings.id, bookingId));
    expect(completed.status).toBe("COMPLETED");
    const ledger = await getDb()
      .select()
      .from(escrowEntries)
      .where(eq(escrowEntries.bookingId, bookingId));
    expect(heldBalance(ledger)).toBe(0);
    const release = ledger.find((entry) => entry.type === "RELEASE");
    expect(release).toMatchObject({ direction: "OUT", amount: 1_150_000, reference: `release:${bookingId}` });
  });

  it("blocks auto-release while a dispute is active, and admin resolves atomically", async () => {
    if (!testDb) return;
    const { bookingId } = await createAdultBooking(ROOM.kos01RoomA02, "2027-02-10", 1);
    await acceptBooking(bookingId);
    expectOk((await payBooking(bookingId)).result);
    expectOk(
      await chooseBookingPath(TENANT, {
        bookingId,
        path: "DIRECT",
        proposedAt: null,
        idempotencyKey: key("direct-2"),
      }),
    );
    await setDemoClock("2027-02-10T01:00:00.000Z");
    expectOk(await checkIn(TENANT, { bookingId, idempotencyKey: key("checkin-2") }));

    const disputeKey = key("dispute");
    const dispute = expectOk(
      await openDispute(TENANT, {
        bookingId,
        category: "LISTING_MISMATCH",
        description: "Kondisi kamar tidak sesuai dengan yang dijanjikan saat survei.",
        idempotencyKey: disputeKey,
      }),
    );
    // Replay returns same dispute.
    const disputeReplay = expectOk(
      await openDispute(TENANT, {
        bookingId,
        category: "LISTING_MISMATCH",
        description: "Kondisi kamar tidak sesuai dengan yang dijanjikan saat survei.",
        idempotencyKey: disputeKey,
      }),
    );
    expect(disputeReplay.disputeId).toBe(dispute.disputeId);

    // 24h+ after check-in: opening the dispute moved the booking to DISPUTED, so the
    // auto-release job must leave it and the held balance untouched.
    const summary = await runDueJobs(new Date("2027-02-11T02:00:00.000Z"));
    expect(summary.autoReleased).toBe(0);
    expect(summary.fallbackReleased).toBe(0);
    const stillDisputed = await getDb().select().from(bookings).where(eq(bookings.id, bookingId));
    expect(stillDisputed[0].status).toBe("DISPUTED");
    const heldLedger = await getDb()
      .select()
      .from(escrowEntries)
      .where(eq(escrowEntries.bookingId, bookingId));
    expect(heldBalance(heldLedger)).toBe(1_200_000);

    // Non-admin cannot resolve.
    expectError(
      await resolveDispute(TENANT, {
        disputeId: dispute.disputeId,
        decision: "REFUND",
        resolutionNote: "Pencari mencoba memutuskan sendiri.",
        idempotencyKey: key("resolve-self"),
      }),
      "FORBIDDEN",
    );

    const resolveKey = key("resolve");
    const resolved = expectOk(
      await resolveDispute(ADMIN, {
        disputeId: dispute.disputeId,
        decision: "REFUND",
        resolutionNote: "Fakta tidak sesuai; dana dikembalikan penuh ke pencari.",
        idempotencyKey: resolveKey,
      }),
    );
    expect(resolved.bookingStatus).toBe("REFUNDED");
    const ledger = await getDb()
      .select()
      .from(escrowEntries)
      .where(eq(escrowEntries.bookingId, bookingId));
    expect(ledger.map((entry) => entry.type).sort()).toEqual(["HOLD", "REFUND"]);
    expect(heldBalance(ledger)).toBe(0);
    const refund = ledger.find((entry) => entry.type === "REFUND");
    expect(refund).toMatchObject({ direction: "OUT", amount: 1_200_000, reference: `refund:${bookingId}` });

    // Replay is idempotent; a second decision with a new key is rejected.
    const replay = expectOk(
      await resolveDispute(ADMIN, {
        disputeId: dispute.disputeId,
        decision: "REFUND",
        resolutionNote: "Fakta tidak sesuai; dana dikembalikan penuh ke pencari.",
        idempotencyKey: resolveKey,
      }),
    );
    expect(replay.bookingStatus).toBe("REFUNDED");
    expectError(
      await resolveDispute(ADMIN, {
        disputeId: dispute.disputeId,
        decision: "RELEASE",
        resolutionNote: "Keputusan kedua seharusnya ditolak.",
        idempotencyKey: key("resolve-second"),
      }),
      "INVALID_OPERATION",
    );
    const ledgerAfter = await getDb()
      .select()
      .from(escrowEntries)
      .where(eq(escrowEntries.bookingId, bookingId));
    expect(ledgerAfter).toHaveLength(2);
  });
});
