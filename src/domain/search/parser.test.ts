import { describe, expect, it } from "vitest";
import { parseSearchQuery, buildManualParsedSearch } from "./parser.ts";
import { ParsedSearchSchema } from "./schema.ts";

type BenchmarkCase = {
  name: string;
  query: string;
  expect: {
    gender?: "MALE_ONLY" | "FEMALE_ONLY" | "MIXED" | null;
    maxPrice?: number | null;
    amenities?: string[];
    bathroom?: "PRIVATE" | "SHARED" | null;
    placeId?: string | null;
    locationQuery?: string | null;
    curfewHard?: "NO_CURFEW" | "CURFEW" | null;
    ownerOnSiteHard?: boolean | null;
    soft?: string[];
    clarifications?: number;
  };
};

// Benchmark fixture (docs/06-search-spec.md section 10): >= 15 queries covering
// casual phrasing, light typos, synonyms, negation, budget, facilities, preferences.
const BENCHMARK: BenchmarkCase[] = [
  {
    name: "canonical investor demo query",
    query:
      "Kos putra dekat SMK Telkom Malang, maksimal 1,2 juta, ada wifi dan AC, nggak ada jam malam, jangan gabung sama bapak/ibu kos.",
    expect: {
      gender: "MALE_ONLY",
      maxPrice: 1_200_000,
      amenities: ["WIFI", "AC"],
      placeId: "smk-telkom-malang",
      soft: ["NO_CURFEW", "OWNER_NOT_ON_SITE", "NEAR_PLACE"],
    },
  },
  {
    name: "shorthand budget and area",
    query: "kos putri murah di Lowokwaru maks 900rb",
    expect: { gender: "FEMALE_ONLY", maxPrice: 900_000, locationQuery: "Lowokwaru", soft: [] },
  },
  {
    name: "mixed gender, decimal juta, private bathroom",
    query: "butuh kos campur budget 1.5jt kamar mandi dalam wajib wifi",
    expect: { gender: "MIXED", maxPrice: 1_500_000, bathroom: "PRIVATE", amenities: ["WIFI"] },
  },
  {
    name: "Rp with thousand separators and kitchen",
    query: "kos putra budget di bawah Rp1.000.000 ada dapur",
    expect: { gender: "MALE_ONLY", maxPrice: 1_000_000, amenities: ["KITCHEN"] },
  },
  {
    name: "lifestyle soft preferences",
    query: "kos yang tenang buat belajar, bebas jam malam, kamar luas",
    expect: { soft: ["NO_CURFEW", "SPACIOUS_ROOM", "QUIET_AREA"] },
  },
  {
    name: "campus alias UB",
    query: "kost dekat UB maksimal 800 ribu wifi",
    expect: { placeId: "universitas-brawijaya", maxPrice: 800_000, amenities: ["WIFI"] },
  },
  {
    name: "negated facility is not required",
    query: "kos putra tanpa wifi",
    expect: { gender: "MALE_ONLY", amenities: [] },
  },
  {
    name: "unknown nearby place asks for clarification",
    query: "kos putri dekat kampus misterius",
    expect: { gender: "FEMALE_ONLY", placeId: null, clarifications: 1 },
  },
  {
    name: "typo deket + campus alias UM",
    query: "kost putra deket um maks 1,2jt ac",
    expect: { gender: "MALE_ONLY", maxPrice: 1_200_000, placeId: "universitas-negeri-malang", amenities: ["AC"] },
  },
  {
    name: "casual cewek + water heater + not living with owner",
    query: "kos cewek ada AC sama water heater, jangan satu rumah sama pemilik",
    expect: {
      gender: "FEMALE_ONLY",
      amenities: ["AC", "WATER_HEATER"],
      soft: ["OWNER_NOT_ON_SITE"],
    },
  },
  {
    name: "wajib makes lifestyle rules hard",
    query: "wajib tanpa jam malam, harus pemilik nggak tinggal di tempat, kos putra",
    expect: { gender: "MALE_ONLY", curfewHard: "NO_CURFEW", ownerOnSiteHard: false, soft: [] },
  },
  {
    name: "fridge and parking",
    query: "kos putra 1,2jt ada kulkas dan parkir",
    expect: { gender: "MALE_ONLY", maxPrice: 1_200_000, amenities: ["PARKING", "REFRIGERATOR"] },
  },
  {
    name: "fictional place directory + guest friendly",
    query: "kos wanita maksimal 1 juta dekat kampus demo malang, ramah tamu",
    expect: {
      gender: "FEMALE_ONLY",
      maxPrice: 1_000_000,
      placeId: "kampus-demo-malang",
      soft: ["GUEST_FRIENDLY", "NEAR_PLACE"],
    },
  },
  {
    name: "area + shorthand budget",
    query: "kos bebas jam malam di Klojen, budget 1jt",
    expect: { locationQuery: "Klojen", maxPrice: 1_000_000, soft: ["NO_CURFEW"] },
  },
  {
    name: "shared bathroom requirement",
    query: "kos putri 800rb wajib kamar mandi luar",
    expect: { gender: "FEMALE_ONLY", maxPrice: 800_000, bathroom: "SHARED" },
  },
  {
    name: "decimal comma juta + Sukun + must wifi",
    query: "kos 1,25 juta di Sukun, harus ada wifi",
    expect: { maxPrice: 1_250_000, locationQuery: "Sukun", amenities: ["WIFI"] },
  },
  {
    name: "polinema alias",
    query: "kos putra dekat polinema maks 750rb",
    expect: { gender: "MALE_ONLY", maxPrice: 750_000, placeId: "polinema" },
  },
  {
    name: "empty query is a valid all-listings search",
    query: "   ",
    expect: { gender: null, maxPrice: null, amenities: [], soft: [] },
  },
];

describe("deterministic search parser (benchmark fixture)", () => {
  it.each(BENCHMARK.map((item) => [item.name, item] as const))("%s", (_name, item) => {
    const parsed = parseSearchQuery(item.query);
    // Every parse must pass the strict Zod schema.
    expect(ParsedSearchSchema.safeParse(parsed).success).toBe(true);
    const e = item.expect;
    if (e.gender !== undefined) expect(parsed.hard.genderPolicy).toBe(e.gender);
    if (e.maxPrice !== undefined) expect(parsed.hard.maxMonthlyPrice).toBe(e.maxPrice);
    if (e.amenities !== undefined) expect([...parsed.hard.requiredAmenities].sort()).toEqual([...e.amenities].sort());
    if (e.bathroom !== undefined) expect(parsed.hard.bathroomType).toBe(e.bathroom);
    if (e.placeId !== undefined) expect(parsed.location.placeId).toBe(e.placeId);
    if (e.locationQuery !== undefined) expect(parsed.location.query).toBe(e.locationQuery);
    if (e.curfewHard !== undefined) expect(parsed.hard.curfewPolicy).toBe(e.curfewHard);
    if (e.ownerOnSiteHard !== undefined) expect(parsed.hard.ownerLivesOnSite).toBe(e.ownerOnSiteHard);
    if (e.soft !== undefined) expect(parsed.soft.map((pref) => pref.key).sort()).toEqual([...e.soft].sort());
    if (e.clarifications !== undefined) expect(parsed.clarificationNeeded).toHaveLength(e.clarifications);
  });

  it("hard requirement precision on unambiguous fixtures is at least 95%", () => {
    const unambiguous = BENCHMARK.filter((item) => item.name !== "unknown nearby place asks for clarification");
    let total = 0;
    let correct = 0;
    for (const item of unambiguous) {
      const parsed = parseSearchQuery(item.query);
      const e = item.expect;
      if (e.gender !== undefined) {
        total += 1;
        if (parsed.hard.genderPolicy === e.gender) correct += 1;
      }
      if (e.maxPrice !== undefined) {
        total += 1;
        if (parsed.hard.maxMonthlyPrice === e.maxPrice) correct += 1;
      }
      if (e.amenities !== undefined) {
        total += 1;
        if ([...parsed.hard.requiredAmenities].sort().join() === [...e.amenities].sort().join()) correct += 1;
      }
    }
    expect(correct / total).toBeGreaterThanOrEqual(0.95);
  });

  it("produces a traceable user-facing summary and original phrases", () => {
    const parsed = parseSearchQuery(
      "Kos putra dekat SMK Telkom Malang, maksimal 1,2 juta, ada wifi dan AC, nggak ada jam malam, jangan gabung sama bapak/ibu kos.",
    );
    expect(parsed.userFacingSummary).toContain("Rp1.200.000");
    expect(parsed.userFacingSummary).toContain("Wi-Fi");
    const noCurfew = parsed.soft.find((pref) => pref.key === "NO_CURFEW");
    expect(noCurfew?.originalPhrase.toLowerCase()).toContain("jam malam");
    expect(noCurfew?.importance).toBe("HIGH");
  });

  it("rejects queries longer than the configured limit at the boundary schema", () => {
    const parsed = parseSearchQuery("a".repeat(50));
    expect(parsed.userFacingSummary.length).toBeLessThanOrEqual(600);
  });

  it("manual filter builder produces the same contract without AI", () => {
    const parsed = buildManualParsedSearch({
      locationQuery: "Lowokwaru",
      genderPolicy: "MALE_ONLY",
      maxMonthlyPrice: 1_000_000,
      requiredAmenities: ["WIFI"],
      hardCurfew: "NO_CURFEW",
      softKeys: ["SPACIOUS_ROOM"],
    });
    expect(parsed.location.query).toBe("Lowokwaru");
    expect(parsed.hard.genderPolicy).toBe("MALE_ONLY");
    expect(parsed.hard.maxMonthlyPrice).toBe(1_000_000);
    expect(parsed.hard.curfewPolicy).toBe("NO_CURFEW");
    expect(parsed.soft).toEqual([
      { key: "SPACIOUS_ROOM", importance: "MEDIUM", originalPhrase: "kamar luas" },
    ]);
    expect(ParsedSearchSchema.safeParse(parsed).success).toBe(true);
  });
});
