import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/server/db";
import { bookings, escrowEntries, listings, notifications, rooms } from "@/server/db/schema";
import { heldBalance } from "@/domain/money";
import {
  addRoom,
  createListing,
  moderateListing,
  updateListing,
  updateRoom,
} from "@/server/services/listings";
import { advanceDemoClock } from "@/server/services/clock";
import { runDueJobs } from "@/server/services/jobs";
import { createBooking, respondToBooking, simulatePayment } from "@/server/services/bookings";
import { chooseBookingPath } from "@/server/services/surveys";
import { demoClock } from "@/server/clock";
import {
  ADMIN,
  LISTING,
  OWNER,
  OTHER_OWNER,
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

function listingInput(overrides: Record<string, unknown> = {}) {
  return {
    title: "Kos Uji Pemilik Baru",
    description: "Listing buatan pemilik untuk pengujian integrasi.",
    addressLabel: "Jl. Uji No. 1",
    areaName: "Lowokwaru",
    placeId: "",
    genderPolicy: "MALE_ONLY",
    ownerLivesOnSite: "false",
    curfewPolicy: "NO_CURFEW",
    curfewTime: "",
    guestPolicy: "ALLOWED",
    bathroomType: "PRIVATE",
    amenities: ["WIFI", "AC"],
    ...overrides,
  };
}

describe("listing ownership and moderation", () => {
  it("owner creates listing + room; other owners and tenants cannot edit it", async () => {
    if (!testDb) return;
    expectError(await createListing(TENANT, listingInput()), "FORBIDDEN");

    const created = expectOk(
      await createListing(OWNER, {
        ...listingInput(),
        initialRoom: {
          roomName: "U-01",
          monthlyPrice: 1_000_000,
          depositAmount: 250_000,
          roomSizeM2: 10.5,
          capacity: 1,
          availabilityStatus: "AVAILABLE",
        },
      }),
    );
    const [row] = await getDb().select().from(listings).where(eq(listings.id, created.listingId));
    expect(row).toMatchObject({
      ownerId: OWNER.id,
      source: "OWNER_CREATED",
      verificationStatus: "UNVERIFIED",
      city: "Malang",
      isActive: true,
      amenitiesKnown: true,
    });
    const roomRows = await getDb().select().from(rooms).where(eq(rooms.listingId, created.listingId));
    expect(roomRows).toHaveLength(1);
    expect(roomRows[0]).toMatchObject({
      roomName: "U-01",
      monthlyPrice: 1_000_000,
      depositAmount: 250_000,
      availabilityStatus: "AVAILABLE",
    });

    // Other owner cannot edit or add rooms.
    expectError(
      await updateListing(OTHER_OWNER, created.listingId, listingInput({ title: "Diambil alih pemilik lain" })),
      "FORBIDDEN",
    );
    expectError(
      await addRoom(OTHER_OWNER, {
        listingId: created.listingId,
        roomName: "U-02",
        monthlyPrice: 900_000,
        depositAmount: 0,
        roomSizeM2: null,
        capacity: 1,
        availabilityStatus: "AVAILABLE",
      }),
      "FORBIDDEN",
    );
    // Owner can edit listing and room.
    expectOk(await updateListing(OWNER, created.listingId, listingInput({ title: "Kos Uji Pemilik Diperbarui" })));
    expectOk(
      await updateRoom(OWNER, {
        listingId: created.listingId,
        roomId: roomRows[0].id,
        roomName: "U-01",
        monthlyPrice: 1_100_000,
        depositAmount: 0,
        roomSizeM2: 11,
        capacity: 1,
        availabilityStatus: "AVAILABLE",
      }),
    );
    const [updatedRoom] = await getDb().select().from(rooms).where(eq(rooms.id, roomRows[0].id));
    expect(updatedRoom.monthlyPrice).toBe(1_100_000);
    expect(updatedRoom.depositAmount).toBe(0);
  });

  it("seed and imported listings are read-only for owners", async () => {
    if (!testDb) return;
    // Seed kos-01 is owned by persona owner, source FICTIONAL_SEED.
    expectError(
      await updateListing(OWNER, LISTING.kos01, listingInput({ title: "Ubah listing seed" })),
      "INVALID_OPERATION",
    );
    expectError(
      await addRoom(OWNER, {
        listingId: LISTING.kos01,
        roomName: "Z-99",
        monthlyPrice: 800_000,
        depositAmount: 0,
        roomSizeM2: null,
        capacity: 1,
        availabilityStatus: "AVAILABLE",
      }),
      "INVALID_OPERATION",
    );
    // Imported listing belongs to nobody, so owner gets FORBIDDEN.
    const imported = await getDb()
      .select({ id: listings.id })
      .from(listings)
      .where(eq(listings.source, "IMPORTED_MAMIKOS"))
      .limit(1);
    expect(imported[0]).toBeTruthy();
    expectError(
      await updateListing(OWNER, imported[0].id, listingInput({ title: "Klaim listing impor" })),
      "FORBIDDEN",
    );
  });

  it("validates listing payloads and moderation rules", async () => {
    if (!testDb) return;
    expectError(
      await createListing(OWNER, listingInput({ amenities: ["WIFI", "WIFI"] })),
      "VALIDATION_ERROR",
    );
    expectError(
      await createListing(OWNER, listingInput({ curfewPolicy: "CURFEW", curfewTime: "" })),
      "VALIDATION_ERROR",
    );
    expectError(
      await createListing(OWNER, listingInput({ curfewPolicy: "NO_CURFEW", curfewTime: "22:00" })),
      "VALIDATION_ERROR",
    );
    expectError(
      await createListing(OWNER, listingInput({ areaName: "Bandung" })),
      "VALIDATION_ERROR",
    );

    const created = expectOk(await createListing(OWNER, listingInput({ title: "Kos Moderasi" })));
    expectError(
      await moderateListing(OWNER, { listingId: created.listingId, action: "VERIFY" }),
      "FORBIDDEN",
    );
    expectOk(await moderateListing(ADMIN, { listingId: created.listingId, action: "VERIFY" }));
    let [row] = await getDb().select().from(listings).where(eq(listings.id, created.listingId));
    expect(row.verificationStatus).toBe("VERIFIED");

    // Ownerless imported listings cannot be verified, only (de)activated.
    const imported = await getDb()
      .select({ id: listings.id })
      .from(listings)
      .where(eq(listings.source, "IMPORTED_MAMIKOS"))
      .limit(1);
    expectError(
      await moderateListing(ADMIN, { listingId: imported[0].id, action: "VERIFY" }),
      "INVALID_OPERATION",
    );
    expectOk(await moderateListing(ADMIN, { listingId: imported[0].id, action: "DEACTIVATE" }));
    [row] = await getDb().select().from(listings).where(eq(listings.id, imported[0].id));
    expect(row.isActive).toBe(false);
    expect(row.verificationStatus).toBe("UNVERIFIED");
    expectOk(await moderateListing(ADMIN, { listingId: imported[0].id, action: "ACTIVATE" }));
  });
});

describe("demo clock idempotency", () => {
  it("advances once per idempotency key and rejects conflicting reuse", async () => {
    if (!testDb) return;
    expectError(
      await advanceDemoClock(TENANT, { minutes: 30, idempotencyKey: key("clock-tenant") }),
      "FORBIDDEN",
    );
    const clockKey = key("clock");
    const first = expectOk(await advanceDemoClock(ADMIN, { minutes: 30, idempotencyKey: clockKey }));
    expect(first.changed).toBe(true);
    expect(first.demoNow.toISOString()).toBe("2026-12-16T03:30:00.000Z");

    const replay = expectOk(await advanceDemoClock(ADMIN, { minutes: 30, idempotencyKey: clockKey }));
    expect(replay.changed).toBe(false);
    expect((await demoClock.now()).toISOString()).toBe("2026-12-16T03:30:00.000Z");

    expectError(
      await advanceDemoClock(ADMIN, { minutes: 60, idempotencyKey: clockKey }),
      "IDEMPOTENCY_CONFLICT",
    );
    expectError(
      await advanceDemoClock(ADMIN, { minutes: 0, idempotencyKey: key("clock-zero") }),
      "VALIDATION_ERROR",
    );
  });
});

describe("fallback H+7 job", () => {
  it("warns on first run and auto-completes on the next run without check-in", async () => {
    if (!testDb) return;
    const created = expectOk(
      await createBooking(TENANT, {
        idempotencyKey: key("fb-create"),
        roomId: ROOM.kos01RoomA01,
        startDate: "2027-01-05",
        durationMonths: 1,
      }),
    );
    expectOk(
      await respondToBooking(OWNER, {
        bookingId: created.bookingId,
        decision: "ACCEPT",
        idempotencyKey: key("fb-accept"),
      }),
    );
    expectOk(
      await simulatePayment(TENANT, {
        bookingId: created.bookingId,
        method: "VA",
        outcome: "SUCCESS",
        idempotencyKey: key("fb-pay"),
      }),
    );
    expectOk(
      await chooseBookingPath(TENANT, {
        bookingId: created.bookingId,
        path: "DIRECT",
        proposedAt: null,
        idempotencyKey: key("fb-direct"),
      }),
    );

    const firstRun = await runDueJobs(new Date("2027-01-12T03:00:00.000Z"));
    expect(firstRun.fallbackWarned).toBeGreaterThanOrEqual(1);
    expect(firstRun.fallbackReleased).toBe(0);
    let [row] = await getDb().select().from(bookings).where(eq(bookings.id, created.bookingId));
    expect(row.status).toBe("WAITING_MOVE_IN");
    const warns = await getDb()
      .select()
      .from(notifications)
      .where(eq(notifications.type, `AUTO_RELEASE_WARNING:${created.bookingId}`));
    expect(warns.length).toBeGreaterThanOrEqual(1);

    const secondRun = await runDueJobs(new Date("2027-01-13T03:00:00.000Z"));
    expect(secondRun.fallbackReleased).toBeGreaterThanOrEqual(1);
    [row] = await getDb().select().from(bookings).where(eq(bookings.id, created.bookingId));
    expect(row.status).toBe("COMPLETED");
    const ledger = await getDb().select().from(escrowEntries).where(eq(escrowEntries.bookingId, created.bookingId));
    expect(heldBalance(ledger)).toBe(0);
    expect(ledger.find((entry) => entry.type === "RELEASE")?.direction).toBe("OUT");
  });
});
