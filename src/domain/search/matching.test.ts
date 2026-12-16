import { describe, expect, it } from "vitest";
import { evaluateListing, rankListings, type ListingMatchInput } from "./matching.ts";
import { parseSearchQuery } from "./parser.ts";

function listing(overrides: Partial<ListingMatchInput> & { listingId: string; slug: string; title: string }): ListingMatchInput {
  return {
    areaName: "Lowokwaru",
    city: "Malang",
    placeId: null,
    genderPolicy: "MALE_ONLY",
    ownerLivesOnSite: false,
    curfewPolicy: "NO_CURFEW",
    curfewTime: null,
    guestPolicy: "ALLOWED",
    bathroomType: "PRIVATE",
    amenities: ["WIFI", "AC"],
    amenitiesKnown: true,
    unknownAmenities: [],
    minMonthlyPrice: 1_150_000,
    maxRoomSizeM2: 12,
    source: "FICTIONAL_SEED",
    verificationStatus: "VERIFIED",
    ...overrides,
  };
}

const DEMO_QUERY = parseSearchQuery(
  "Kos putra dekat SMK Telkom Malang, maksimal 1,2 juta, ada wifi dan AC, nggak ada jam malam, jangan gabung sama bapak/ibu kos.",
);

describe("deterministic matching and ranking (docs/06-search-spec.md)", () => {
  it("never lets a known hard mismatch into eligible or needs-confirmation buckets", () => {
    const listings: ListingMatchInput[] = [
      listing({ listingId: "1", slug: "kos-01", title: "Kos 01", placeId: "smk-telkom-malang" }),
      listing({ listingId: "2", slug: "kos-04", title: "Kos 04", genderPolicy: "FEMALE_ONLY" }),
      listing({ listingId: "3", slug: "kos-03", title: "Kos 03", minMonthlyPrice: 1_300_000 }),
      listing({ listingId: "4", slug: "kos-07", title: "Kos 07", amenities: ["WIFI"] }),
      listing({ listingId: "5", slug: "kos-08", title: "Kos 08", genderPolicy: "MIXED" }),
    ];
    const ranked = rankListings(listings, DEMO_QUERY);
    expect(ranked.eligible.map((m) => m.slug)).toEqual(["kos-01"]);
    expect(ranked.needsConfirmation).toEqual([]);
    expect(ranked.excluded.map((m) => m.slug).sort()).toEqual(["kos-03", "kos-04", "kos-07", "kos-08"]);
    for (const match of [...ranked.eligible, ...ranked.needsConfirmation]) {
      expect(match.hardReasons.some((reason) => reason.state === "MISMATCH")).toBe(false);
    }
  });

  it("puts listings with unknown hard attributes into needs-confirmation, not eligible", () => {
    const listings: ListingMatchInput[] = [
      listing({ listingId: "1", slug: "kos-06", title: "Kos 06", genderPolicy: "MALE_ONLY", amenities: [], amenitiesKnown: false, curfewPolicy: "UNKNOWN", ownerLivesOnSite: null, placeId: "smk-telkom-malang" }),
      listing({ listingId: "2", slug: "kos-import", title: "Kos Import", genderPolicy: "UNKNOWN", amenities: [], amenitiesKnown: false, placeId: "smk-telkom-malang" }),
    ];
    const ranked = rankListings(listings, DEMO_QUERY);
    expect(ranked.eligible).toEqual([]);
    expect(ranked.needsConfirmation.map((m) => m.slug).sort()).toEqual(["kos-06", "kos-import"]);
    const kos06 = ranked.needsConfirmation.find((m) => m.slug === "kos-06");
    expect(kos06?.hardReasons.filter((r) => r.state === "UNKNOWN").map((r) => r.key).sort()).toEqual([
      "amenity:AC",
      "amenity:WIFI",
    ]);
  });

  it("treats absent structured facilities as mismatch only when the source is known", () => {
    const query = parseSearchQuery("kos putra 1,2jt wajib wifi");
    const knownAbsent = evaluateListing(
      listing({ listingId: "1", slug: "a", title: "A", amenities: ["AC"], amenitiesKnown: true }),
      query,
    );
    expect(knownAbsent.eligibility).toBe("EXCLUDED");
    const unknownFacilities = evaluateListing(
      listing({ listingId: "2", slug: "b", title: "B", amenities: [], amenitiesKnown: false }),
      query,
    );
    expect(unknownFacilities.eligibility).toBe("ELIGIBLE");
    expect(unknownFacilities.needsConfirmation).toBe(true);
  });

  it("scores soft preferences by matched weight over evaluable weight and excludes unknown from the denominator", () => {
    const query = parseSearchQuery("kos putra 1,2jt tanpa jam malam, pemilik tidak tinggal di lokasi");
    const match = evaluateListing(
      listing({
        listingId: "1",
        slug: "a",
        title: "A",
        curfewPolicy: "CURFEW",
        curfewTime: "22:00:00",
        ownerLivesOnSite: null,
      }),
      query,
    );
    // NO_CURFEW is MISMATCH (weight 30, evaluable), OWNER_NOT_ON_SITE is UNKNOWN (excluded).
    expect(match.preferenceScore).toBe(0);
    expect(match.knownPreferenceCount).toBe(1);
    expect(match.unknownPreferenceCount).toBe(1);
    const curfewReason = match.softReasons.find((r) => r.key === "soft:NO_CURFEW");
    expect(curfewReason?.label).toBe("Memiliki jam malam pukul 22.00.");

    const full = evaluateListing(listing({ listingId: "2", slug: "b", title: "B" }), query);
    expect(full.preferenceScore).toBe(100);
    expect(full.knownPreferenceCount).toBe(2);
    expect(full.unknownPreferenceCount).toBe(0);
  });

  it("reports honest soft mismatch/unknown reasons rather than hiding them", () => {
    const query = parseSearchQuery("kos putra 1,2jt, nggak ada jam malam, ramah tamu, kamar luas, area tenang");
    const match = evaluateListing(
      listing({
        listingId: "1",
        slug: "a",
        title: "A",
        curfewPolicy: "CURFEW",
        curfewTime: "23:00:00",
        guestPolicy: "NOT_ALLOWED",
        maxRoomSizeM2: 6,
      }),
      query,
    );
    const states = Object.fromEntries(match.softReasons.map((r) => [r.key, r.state]));
    expect(states["soft:NO_CURFEW"]).toBe("MISMATCH");
    expect(states["soft:GUEST_FRIENDLY"]).toBe("MISMATCH");
    expect(states["soft:SPACIOUS_ROOM"]).toBe("MISMATCH");
    expect(states["soft:QUIET_AREA"]).toBe("UNKNOWN");
    expect(match.eligibility).toBe("ELIGIBLE");
  });

  it("does not show a curfew time when the listing has none", () => {
    const query = parseSearchQuery("kos putra 1,2jt tanpa jam malam");
    const match = evaluateListing(
      listing({ listingId: "1", slug: "a", title: "A", curfewPolicy: "CURFEW", curfewTime: null }),
      query,
    );
    const reason = match.softReasons.find((r) => r.key === "soft:NO_CURFEW");
    expect(reason?.label).not.toContain("pukul");
  });

  it("ranks deterministically by score, then fewer unknowns, then title", () => {
    const query = parseSearchQuery("kos putra 1,2jt tanpa jam malam, pemilik tidak tinggal di lokasi");
    const listings: ListingMatchInput[] = [
      // score 100 (2 known matches), 0 unknown
      listing({ listingId: "b", slug: "beta-match", title: "Beta", curfewPolicy: "NO_CURFEW", ownerLivesOnSite: false }),
      // score 0: curfew mismatch, owner unknown → fewer evaluable; ranks after match
      listing({ listingId: "a", slug: "alpha-partial", title: "Alpha", curfewPolicy: "CURFEW", ownerLivesOnSite: null }),
      // score 100 too, title alphabetically earlier than Beta
      listing({ listingId: "c", slug: "aardvark-match", title: "Aardvark", curfewPolicy: "NO_CURFEW", ownerLivesOnSite: false }),
    ];
    const first = rankListings(listings, query);
    const second = rankListings([...listings].reverse(), query);
    expect(first.eligible.map((m) => m.slug)).toEqual(["aardvark-match", "beta-match", "alpha-partial"]);
    expect(second.eligible.map((m) => m.slug)).toEqual(first.eligible.map((m) => m.slug));
    expect(first.needsConfirmation).toEqual([]);
    expect(first.excluded).toEqual([]);
  });

  it("supports availability hard filter when provided", () => {
    const query = parseSearchQuery("kos putra 1,2jt");
    const withDate = { ...query, hard: { ...query.hard, availableFrom: "2027-01-10" } };
    const available = evaluateListing(listing({ listingId: "1", slug: "a", title: "A", availableForStartDate: true }), withDate);
    const unavailable = evaluateListing(listing({ listingId: "2", slug: "b", title: "B", availableForStartDate: false }), withDate);
    const unknown = evaluateListing(listing({ listingId: "3", slug: "c", title: "C", availableForStartDate: null }), withDate);
    expect(available.eligibility).toBe("ELIGIBLE");
    expect(available.needsConfirmation).toBe(false);
    expect(unavailable.eligibility).toBe("EXCLUDED");
    expect(unknown.eligibility).toBe("ELIGIBLE");
    expect(unknown.needsConfirmation).toBe(true);
  });
});
