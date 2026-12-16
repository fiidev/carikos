import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/server/db";
import { listings } from "@/server/db/schema";
import { eq } from "drizzle-orm";
import { buildManualParsedSearch, parseSearchQuery } from "@/domain/search/parser";
import { searchListings, type SearchResults } from "@/server/services/search";
import { createBooking, respondToBooking, simulatePayment } from "@/server/services/bookings";
import {
  ROOM,
  TENANT,
  TEST_NOW,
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

const KOS01_ID = "a0000000-0000-4000-8000-000000000001";
const KOS04_ID = "a0000000-0000-4000-8000-000000000004";
const KOS06_ID = "a0000000-0000-4000-8000-000000000006";
const KOS07_ID = "a0000000-0000-4000-8000-000000000007";

function ids(results: SearchResults) {
  return {
    eligible: results.eligible.map((item) => item.summary.id),
    needsConfirmation: results.needsConfirmation.map((item) => item.summary.id),
  };
}

async function run(parsedQuery: ReturnType<typeof parseSearchQuery>, pageSize = 24) {
  return searchListings({ parsedQuery, pageSize });
}

describe("deterministic search against PostgreSQL", () => {
  it("natural query applies hard filters and separates eligible / needs-confirmation / excluded", async () => {
    if (!testDb) return;
    const results = await run(
      parseSearchQuery("kos putri dekat SMK Telkom maksimal 1,2 juta tanpa jam malam"),
    );
    const { eligible, needsConfirmation } = ids(results);
    expect(eligible).toContain(KOS04_ID);
    expect(eligible).not.toContain(KOS01_ID);
    expect(eligible).not.toContain(KOS07_ID);
    // KOS06 is MALE_ONLY with unknown WIFI: a hard gender mismatch excludes it
    // instead of surfacing it as needs-confirmation.
    expect(needsConfirmation).not.toContain(KOS06_ID);
    expect(eligible.length).toBeGreaterThan(0);
    // Imported rows have unknown gender, so they land in needs-confirmation.
    expect(
      results.needsConfirmation.some((item) => item.summary.source.startsWith("IMPORTED_")),
    ).toBe(true);
    // Male-only seed listings are excluded by the SQL hard filter before ranking.
    expect(needsConfirmation).not.toContain(KOS01_ID);
    expect(eligible.length + needsConfirmation.length).toBeGreaterThan(0);

    for (const item of results.eligible) {
      expect(item.summary.source.startsWith("IMPORTED_")).toBe(false);
      expect(item.summary.genderPolicy).toBe("FEMALE_ONLY");
      expect(item.match.eligibility).toBe("ELIGIBLE");
      expect(item.match.needsConfirmation).toBe(false);
      expect(item.summary.minMonthlyPrice).toBeLessThanOrEqual(1_200_000);
      expect(item.match.hardReasons.every((reason) => reason.state !== "MISMATCH")).toBe(true);
      expect(item.match.hardReasons.every((reason) => reason.state !== "UNKNOWN")).toBe(true);
    }
    for (const item of results.needsConfirmation) {
      expect(item.match.hardReasons.some((reason) => reason.state === "UNKNOWN")).toBe(true);
      expect(item.match.hardReasons.every((reason) => reason.state !== "MISMATCH")).toBe(true);
    }
  });

  it("budget and gender hard filters exclude mismatches, unknown gender needs confirmation", async () => {
    if (!testDb) return;
    const budget = await run(buildManualParsedSearch({ maxMonthlyPrice: 1_000_000 }));
    expect(ids(budget).eligible).toContain(KOS06_ID);
    expect(ids(budget).eligible).not.toContain(KOS07_ID);
    for (const item of budget.eligible) {
      expect(item.summary.minMonthlyPrice).toBeLessThanOrEqual(1_000_000);
    }

    const male = await run(buildManualParsedSearch({ genderPolicy: "MALE_ONLY" }));
    expect(ids(male).eligible).toContain(KOS01_ID);
    expect(ids(male).eligible).not.toContain(KOS04_ID);
    // Imported listings have gender UNKNOWN -> needsConfirmation, not eligible.
    expect(
      male.needsConfirmation.some((item) => item.summary.source.startsWith("IMPORTED_")),
    ).toBe(true);
    expect(male.eligible.some((item) => item.summary.source.startsWith("IMPORTED_"))).toBe(false);

    const female = await run(buildManualParsedSearch({ genderPolicy: "FEMALE_ONLY" }));
    expect(ids(female).eligible).toContain(KOS04_ID);
    expect(ids(female).eligible).not.toContain(KOS01_ID);
  });

  it("required amenity unknown is needsConfirmation, known absence is excluded", async () => {
    if (!testDb) return;
    const wifi = await run(buildManualParsedSearch({ requiredAmenities: ["WIFI"] }));
    expect(ids(wifi).eligible).toContain(KOS01_ID);
    expect(ids(wifi).needsConfirmation).toContain(KOS06_ID);
    // PapiKost imported rows have amenitiesKnown=false -> needsConfirmation.
    const papi = await getDb()
      .select({ id: listings.id })
      .from(listings)
      .where(eq(listings.source, "IMPORTED_PAPIKOST"))
      .limit(1);
    if (papi[0]) {
      expect(ids(wifi).needsConfirmation).toContain(papi[0].id);
      expect(ids(wifi).eligible).not.toContain(papi[0].id);
    }
    const wifiItem = wifi.needsConfirmation.find((item) => item.summary.id === KOS06_ID);
    expect(wifiItem?.match.reasons.some((reason) => reason.state === "UNKNOWN" && reason.key.includes("WIFI"))).toBe(
      true,
    );
  });

  it("area filter applies only for known Malang areas and reports unknown locations", async () => {
    if (!testDb) return;
    const lowokwaru = await run(buildManualParsedSearch({ locationQuery: "Lowokwaru" }));
    expect(lowokwaru.areaFilterApplied).toBe("Lowokwaru");
    expect(lowokwaru.unknownLocationQuery).toBeNull();
    for (const item of [...lowokwaru.eligible, ...lowokwaru.needsConfirmation]) {
      expect(item.summary.areaName).toBe("Lowokwaru");
    }
    expect(ids(lowokwaru).eligible).toContain(KOS01_ID);

    const unknown = await run(buildManualParsedSearch({ locationQuery: "Atlantis" }));
    expect(unknown.areaFilterApplied).toBeNull();
    expect(unknown.unknownLocationQuery).toBe("Atlantis");
    expect(unknown.eligible.length).toBeGreaterThan(0);
  });

  it("availableFrom is a hard filter against holding bookings", async () => {
    if (!testDb) return;
    // Hold both rooms of kos-01 for 2 months starting 2027-01-10.
    for (const roomId of [ROOM.kos01RoomA01, ROOM.kos01RoomA02]) {
      const created = expectOk(
        await createBooking(TENANT, {
          idempotencyKey: key("hold-create"),
          roomId,
          startDate: "2027-01-10",
          durationMonths: 2,
        }),
      );
      expectOk(
        await respondToBooking(
          { id: "44444444-4444-4444-8444-444444444444", role: "OWNER" },
          {
            bookingId: created.bookingId,
            decision: "ACCEPT",
            idempotencyKey: key("hold-accept"),
          },
        ),
      );
      expectOk(
        await simulatePayment(TENANT, {
          bookingId: created.bookingId,
          method: "VA",
          outcome: "SUCCESS",
          idempotencyKey: key("hold-pay"),
        }),
      );
    }

    const duringHold = await run(buildManualParsedSearch({ availableFrom: "2027-02-01" }));
    expect(ids(duringHold).eligible).not.toContain(KOS01_ID);
    expect(ids(duringHold).needsConfirmation).not.toContain(KOS01_ID);
    const afterHold = await run(buildManualParsedSearch({ availableFrom: "2027-06-01" }));
    expect(ids(afterHold).eligible).toContain(KOS01_ID);
  });

  it("soft preferences reorder but never exclude listings", async () => {
    if (!testDb) return;
    const plain = await run(buildManualParsedSearch({}));
    const withSoft = await run(
      buildManualParsedSearch({
        softKeys: ["NO_CURFEW", "OWNER_NOT_ON_SITE", "QUIET_AREA", "SPACIOUS_ROOM"],
      }),
    );
    expect(withSoft.eligibleTotal).toBe(plain.eligibleTotal);
    expect(withSoft.needsConfirmation.length).toBe(plain.needsConfirmation.length);
    expect(withSoft.excludedCount).toBe(plain.excludedCount);
    for (const item of withSoft.eligible) {
      expect(item.match.knownPreferenceCount).toBeGreaterThanOrEqual(0);
      expect(item.match.unknownPreferenceCount).toBeGreaterThanOrEqual(0);
      expect(item.match.preferenceScore).toBeGreaterThanOrEqual(0);
      expect(item.match.preferenceScore).toBeLessThanOrEqual(100);
    }
    // Sorted by preferenceScore descending among eligible results.
    const scores = withSoft.eligible.map((item) => item.match.preferenceScore);
    const sorted = [...scores].sort((a, b) => b - a);
    expect(scores).toEqual(sorted);
  });

  it("pagination returns stable pages without changing totals", async () => {
    if (!testDb) return;
    const parsed = buildManualParsedSearch({});
    const full = await searchListings({ parsedQuery: parsed, pageSize: 24 });
    const page1 = await searchListings({ parsedQuery: parsed, page: 1, pageSize: 5 });
    const page2 = await searchListings({ parsedQuery: parsed, page: 2, pageSize: 5 });
    expect(page1.eligibleTotal).toBe(full.eligibleTotal);
    expect(page1.eligibleTotal).toBeGreaterThan(5);
    expect(page1.eligible).toHaveLength(5);
    expect(page2.eligible).toHaveLength(5);
    expect(page1.totalPages).toBe(Math.ceil(page1.eligibleTotal / 5));
    expect(page1.eligible.map((i) => i.summary.id)).not.toEqual(page2.eligible.map((i) => i.summary.id));
  });
});
