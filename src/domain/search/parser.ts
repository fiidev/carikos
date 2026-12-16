import { amenityLabel } from "../amenities.ts";
import { findKnownArea, findKnownPlaceByAlias, KNOWN_PLACES, escapeRegExp } from "../places.ts";
import { ParsedSearchSchema, type ParsedSearch, type SearchSoftPreference } from "./schema.ts";

type HardFields = ParsedSearch["hard"];

type MatchRange = { start: number; end: number; text: string };

function collectMatches(text: string, pattern: RegExp): MatchRange[] {
  const global = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`);
  const results: MatchRange[] = [];
  for (const match of text.matchAll(global)) {
    if (typeof match.index === "number" && match[0].length > 0) {
      results.push({ start: match.index, end: match.index + match[0].length, text: match[0] });
    }
  }
  return results;
}

function isNegated(text: string, start: number): boolean {
  const window = text.slice(Math.max(0, start - 32), start);
  return /\b(?:tanpa|nggak|gak|ga|tidak|bukan|jangan)\b(?:\s+\w+){0,3}\s*$/i.test(window);
}

function isRequiredPhrase(text: string, start: number): boolean {
  const window = text.slice(Math.max(0, start - 28), start);
  return /\b(?:wajib|harus|harusnya|mesti)\b(?:\s+\w+){0,3}\s*$/i.test(window);
}

function parseNumericValue(rawNumber: string, unit: string | undefined): number | null {
  const suffix = unit?.toLowerCase();
  const value = rawNumber.trim();
  if (!value) {
    return null;
  }
  if (suffix) {
    let normalized = value;
    if (normalized.includes(".") && normalized.includes(",")) {
      normalized = normalized.replace(/\./g, "").replace(",", ".");
    } else if (normalized.includes(",")) {
      const parts = normalized.split(",");
      normalized = parts.length === 2 && parts[1].length <= 2 ? `${parts[0]}.${parts[1]}` : normalized.replace(/,/g, "");
    } else if (normalized.includes(".")) {
      const parts = normalized.split(".");
      normalized = parts.length === 2 && parts[1].length <= 2 ? `${parts[0]}.${parts[1]}` : normalized.replace(/\./g, "");
    }
    const numeric = Number(normalized);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      return null;
    }
    const multiplier = suffix === "juta" || suffix === "jt" ? 1_000_000 : 1_000;
    const result = Math.round(numeric * multiplier);
    return Number.isSafeInteger(result) ? result : null;
  }
  const digits = value.replace(/[.,]/g, "");
  if (!/^\d+$/.test(digits)) {
    return null;
  }
  const numeric = Number(digits);
  if (!Number.isSafeInteger(numeric) || numeric < 1_000) {
    return null;
  }
  return numeric;
}

function extractBudget(text: string): number | null {
  const patterns = [
    /(?:maks(?:imal|imum)?|max|budget|sampai|s\/d|di\s*bawah|kurang\s+dari|paling\s+mahal|harga|<=|≤)\s*(?:rp\.?\s*)?([\d.,]+)\s*(juta|jt|ribu|rb|k)?/i,
    /\brp\.?\s*([\d.,]+)\s*(juta|jt|ribu|rb|k)?/i,
    /\b([\d.,]+)\s*(juta|jt|ribu|rb)\b/i,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (!match) {
      continue;
    }
    const parsed = parseNumericValue(match[1], match[2]);
    if (parsed !== null) {
      return parsed;
    }
  }
  return null;
}

function extractGender(text: string): HardFields["genderPolicy"] {
  if (/\b(?:campur(?:an)?|putra[\s-]*putri|putri[\s-]*putra|pria[\s-]*wanita|wanita[\s-]*pria|co[\s-]?ed)\b/i.test(text)) {
    return "MIXED";
  }
  const female = /\b(?:putri|putr[ie]|wanita|perempuan|cewek|cowok\s+putri)\b/i.test(text);
  const male = /\b(?:putra|putro|pria|laki[\s-]?laki|cowok|bujang)\b/i.test(text);
  if (female && !male) {
    return "FEMALE_ONLY";
  }
  if (male && !female) {
    return "MALE_ONLY";
  }
  if (female && male) {
    return "MIXED";
  }
  return null;
}

const AMENITY_PATTERNS: readonly { key: string; pattern: RegExp; phrase: string }[] = [
  { key: "WIFI", pattern: /\b(?:wi[\s-]?fi|internet)\b/i, phrase: "Wi-Fi" },
  { key: "AC", pattern: /\b(?:ac|pendingin)\b/i, phrase: "AC" },
  { key: "PARKING", pattern: /\b(?:parkir(?:an)?|tempat\s+parkir)\b/i, phrase: "Parkir" },
  { key: "KITCHEN", pattern: /\b(?:dapur|dapur\s+bersama)\b/i, phrase: "Dapur" },
  { key: "LAUNDRY", pattern: /\b(?:laundry|mesin\s+cuci)\b/i, phrase: "Laundry" },
  { key: "WATER_HEATER", pattern: /\b(?:air\s+panas|water\s+heater)\b/i, phrase: "Air panas" },
  { key: "TV", pattern: /\btv\b/i, phrase: "TV" },
  { key: "REFRIGERATOR", pattern: /\b(?:kulkas|fridge)\b/i, phrase: "Kulkas" },
  { key: "DISPENSER", pattern: /\b(?:dispenser)\b/i, phrase: "Dispenser" },
  { key: "SECURITY", pattern: /\b(?:penjaga|security|satpam)\b/i, phrase: "Penjaga" },
  { key: "ACCESS_24H", pattern: /\bakses\s+24\s+jam\b/i, phrase: "Akses 24 jam" },
  { key: "BED", pattern: /\b(?:kasur|springbed)\b/i, phrase: "Kasur" },
  { key: "WARDROBE", pattern: /\b(?:lemari|wardrobe)\b/i, phrase: "Lemari" },
  { key: "DESK", pattern: /\b(?:meja)\b/i, phrase: "Meja" },
  { key: "CHAIR", pattern: /\b(?:kursi)\b/i, phrase: "Kursi" },
  { key: "WINDOW", pattern: /\b(?:jendela)\b/i, phrase: "Jendela" },
];

function extractAmenitiesAndBathroom(text: string): {
  requiredAmenities: string[];
  bathroomType: HardFields["bathroomType"];
} {
  const amenities: string[] = [];
  for (const item of AMENITY_PATTERNS) {
    const matches = collectMatches(text, item.pattern);
    const positive = matches.some((match) => !isNegated(text, match.start));
    if (positive && !amenities.includes(item.key)) {
      amenities.push(item.key);
    }
  }
  let bathroomType: HardFields["bathroomType"] = null;
  const privateMatches = collectMatches(text, /\b(?:kamar\s+mandi\s+dalam|km\s+dalam|mandi\s+dalam|en[\s-]?suite)\b/i);
  const sharedMatches = collectMatches(text, /\b(?:kamar\s+mandi\s+luar|km\s+luar|mandi\s+luar|kamar\s+mandi\s+bersama)\b/i);
  if (privateMatches.some((match) => !isNegated(text, match.start))) {
    bathroomType = "PRIVATE";
  } else if (sharedMatches.some((match) => !isNegated(text, match.start))) {
    bathroomType = "SHARED";
  }
  return { requiredAmenities: amenities, bathroomType };
}

function locationFromPlace(place: (typeof KNOWN_PLACES)[number]): ParsedSearch["location"] {
  return { query: place.name, placeId: place.placeId, radiusMeters: null };
}

function extractLocation(text: string, originalQuery: string): {
  location: ParsedSearch["location"];
  nearPhrase: string | null;
  clarification: string | null;
} {
  const place = findKnownPlaceByAlias(text);
  if (place) {
    return { location: locationFromPlace(place), nearPhrase: `dekat ${place.name}`, clarification: null };
  }

  // "dekat X" where X is not in the small verified directory.
  const nearMatch =
    /\b(?:dekat|deket|dkt|near)\s+(?:dengan\s+|dari\s+|ke\s+)?([a-z0-9][a-z0-9 .'-]{1,45}?)(?=\s*(?:[,.;]|\b(?:yang|dan|dengan|maks|maksimal|max|budget|harga|ada|wifi|wi-fi|ac|nggak|gak|ga|tidak|jangan|sampai|di\s*bawah|kurang\s+dari|kamar|kos|kost|putra|putri|campur|murah)\b|$))/i.exec(
      text,
    );
  if (nearMatch) {
    const captured = nearMatch[1].trim().replace(/\s+/g, " ");
    if (captured.length >= 2) {
      const area = findKnownArea(captured);
      if (area) {
        return {
          location: { query: area.label, placeId: null, radiusMeters: null },
          nearPhrase: `dekat ${area.label}`,
          clarification: null,
        };
      }
      return {
        location: { query: captured, placeId: null, radiusMeters: null },
        nearPhrase: nearMatch[0].trim(),
        clarification: `Tempat "${captured}" belum ada di direktori tempat demo; hasil ditampilkan tanpa filter lokasi keras dan kecocokan lokasi ditandai belum jelas.`,
      };
    }
  }

  const area = findKnownArea(text);
  if (area) {
    return {
      location: { query: area.label, placeId: null, radiusMeters: null },
      nearPhrase: null,
      clarification: null,
    };
  }

  const stopwords = new Set([
    "bawah",
    "sini",
    "situ",
    "kos",
    "kost",
    "kamar",
    "rumah",
    "lokasi",
    "dekat",
    "sekitar",
    "daerah",
    "dalam",
    "luar",
    "atas",
    "sana",
  ]);
  const explicitArea =
    /\bdi\s+([A-Z][a-zA-Z'-]+(?:\s+[A-Z][a-zA-Z'-]+)?)/.exec(originalQuery) ??
    /\bdi\s+([a-z][a-z'-]{2,})\b/.exec(text);
  if (explicitArea) {
    const candidate = explicitArea[1].trim();
    if (!stopwords.has(candidate.toLowerCase())) {
      const normalized = candidate
        .split(/\s+/)
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
        .join(" ");
      return {
        location: { query: normalized, placeId: null, radiusMeters: null },
        nearPhrase: null,
        clarification: null,
      };
    }
  }

  return { location: { query: null, placeId: null, radiusMeters: null }, nearPhrase: null, clarification: null };
}

function formatRupiah(value: number): string {
  return `Rp${value.toLocaleString("id-ID")}`;
}

export function parseSearchQuery(input: string): ParsedSearch {
  const normalized = input
    .normalize("NFKC")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
  const text = normalized.toLowerCase();

  const budget = extractBudget(text);
  const genderPolicy = extractGender(text);
  const { requiredAmenities, bathroomType } = extractAmenitiesAndBathroom(text);
  const { location, nearPhrase, clarification } = extractLocation(text, normalized);

  const soft: SearchSoftPreference[] = [];
  const hard: HardFields = {
    genderPolicy,
    maxMonthlyPrice: budget,
    requiredAmenities,
    bathroomType,
    availableFrom: null,
    curfewPolicy: null,
    ownerLivesOnSite: null,
  };
  const clarifications: string[] = [];
  if (clarification) {
    clarifications.push(clarification);
  }

  const addSoft = (key: SearchSoftPreference["key"], importance: SearchSoftPreference["importance"], phrase: string) => {
    if (!soft.some((item) => item.key === key)) {
      soft.push({ key, importance, originalPhrase: phrase.slice(0, 160) });
    }
  };

  // No curfew: soft by default, hard when the query says wajib/harus.
  const curfewHard = /\b(?:wajib|harus|mesti)\s+(?:ada\s+)?(?:nggak|gak|ga|tidak|tanpa|bebas)\s+(?:ada\s+)?jam\s+malam\b/i.exec(text);
  const curfewSoft = /(?:nggak|gak|ga|tidak|tanpa|bebas)\s+(?:ada\s+)?jam\s+malam\b|\bjam\s+malam\s+(?:tidak|nggak|gak)\s+ada\b|\bbebas\s+keluar\s+malam\b/i.exec(text);
  if (curfewHard) {
    hard.curfewPolicy = "NO_CURFEW";
  } else if (curfewSoft && !isNegated(text, curfewSoft.index)) {
    addSoft("NO_CURFEW", "HIGH", curfewSoft[0]);
  }

  // Owner not living on site / not boarding with the owner.
  const ownerHard = /\b(?:wajib|harus|mesti)\s+(?:jangan\s+gabung|tidak\s+(?:mau\s+)?(?:gabung|satu\s+rumah|tinggal\s+bersama)|pemilik(?:nya)?\s+(?:tidak|nggak|gak|ga)\s+(?:tinggal|di\s+tempat|di\s+rumah))\b/i.exec(text);
  const ownerSoft = /\b(?:jangan\s+(?:gabung|satu\s+rumah|tinggal\s+bersama|dengan\s+pemilik)|tidak\s+(?:mau\s+)?(?:gabung|satu\s+rumah|tinggal\s+bersama)|pemilik(?:nya)?\s+(?:tidak|nggak|gak|ga)\s+(?:tinggal|ada\s+di\s+tempat|di\s+rumah|di\s+lokasi)|tanpa\s+pemilik|owner\s+(?:tidak|nggak|gak)\s+tinggal|tidak\s+tinggal\s+(?:bareng|bersama)\s+pemilik)\b/i.exec(text);
  if (ownerHard) {
    hard.ownerLivesOnSite = false;
  } else if (ownerSoft) {
    addSoft("OWNER_NOT_ON_SITE", "HIGH", ownerSoft[0]);
  }

  const spacious = /\b(?:luas|lega|besar|spacious)\b/i.exec(text);
  if (spacious) {
    addSoft("SPACIOUS_ROOM", isRequiredPhrase(text, spacious.index) ? "HIGH" : "MEDIUM", spacious[0]);
  }
  const guest = /\b(?:ramah\s+tamu|boleh\s+(?:bawa\s+)?tamu|tamu\s+(?:boleh|bebas|diperbolehkan)|bebas\s+(?:bawa\s+)?tamu|guest\s+friendly|boleh\s+dijenguk)\b/i.exec(text);
  if (guest) {
    addSoft("GUEST_FRIENDLY", "MEDIUM", guest[0]);
  }
  const quiet = /\b(?:tenang|sepi|tidak\s+bising|nggak\s+bising|gak\s+bising|nyaman\s+belajar|kondusif)\b/i.exec(text);
  if (quiet) {
    addSoft("QUIET_AREA", "MEDIUM", quiet[0]);
  }
  if (nearPhrase) {
    addSoft("NEAR_PLACE", "HIGH", nearPhrase);
  }

  const summaryParts: string[] = [];
  if (location.query) {
    summaryParts.push(location.placeId ? `Dekat ${location.query}` : `Lokasi ${location.query}`);
  }
  if (hard.genderPolicy) {
    const labels = { MALE_ONLY: "putra", FEMALE_ONLY: "putri", MIXED: "campur" } as const;
    summaryParts.push(`Kos ${labels[hard.genderPolicy]}`);
  }
  if (hard.maxMonthlyPrice !== null) {
    summaryParts.push(`maksimal ${formatRupiah(hard.maxMonthlyPrice)}/bulan`);
  }
  if (hard.requiredAmenities.length > 0) {
    summaryParts.push(
      `wajib ${hard.requiredAmenities.map((key) => amenityLabel(key)).join(", ")}`,
    );
  }
  if (hard.bathroomType) {
    summaryParts.push(hard.bathroomType === "PRIVATE" ? "kamar mandi dalam" : "kamar mandi luar");
  }
  if (hard.curfewPolicy === "NO_CURFEW") {
    summaryParts.push("wajib tanpa jam malam");
  }
  if (hard.ownerLivesOnSite === false) {
    summaryParts.push("wajib pemilik tidak tinggal di lokasi");
  }
  const softLabels: Record<SearchSoftPreference["key"], string> = {
    NO_CURFEW: "tanpa jam malam",
    OWNER_NOT_ON_SITE: "pemilik tidak tinggal di lokasi",
    SPACIOUS_ROOM: "kamar luas",
    GUEST_FRIENDLY: "ramah tamu",
    QUIET_AREA: "area tenang",
    NEAR_PLACE: "dekat lokasi yang disebut",
  };
  const summaryBase =
    summaryParts.length > 0 ? summaryParts.join(", ") : "Semua kos aktif di Malang";
  const summary =
    soft.length > 0
      ? `${summaryBase}. Preferensi: ${soft.map((item) => softLabels[item.key]).join(", ")}.`
      : `${summaryBase}.`;

  return ParsedSearchSchema.parse({
    location,
    hard,
    soft,
    clarificationNeeded: clarifications,
    userFacingSummary: summary.charAt(0).toUpperCase() + summary.slice(1),
  });
}

export function buildManualParsedSearch(input: {
  locationQuery?: string | null;
  genderPolicy?: HardFields["genderPolicy"];
  maxMonthlyPrice?: number | null;
  requiredAmenities?: string[];
  bathroomType?: HardFields["bathroomType"];
  hardCurfew?: HardFields["curfewPolicy"];
  hardOwnerLivesOnSite?: boolean | null;
  availableFrom?: string | null;
  softKeys?: SearchSoftPreference["key"][];
}): ParsedSearch {
  const locationText = input.locationQuery?.trim() ?? "";
  const place = locationText ? findKnownPlaceByAlias(locationText) : null;
  const area = !place && locationText ? findKnownArea(locationText) : null;
  const location = {
    query: place ? place.name : area ? area.label : locationText || null,
    placeId: place?.placeId ?? null,
    radiusMeters: null,
  };
  const softDefaults: Record<SearchSoftPreference["key"], string> = {
    NO_CURFEW: "tanpa jam malam",
    OWNER_NOT_ON_SITE: "pemilik tidak tinggal di lokasi",
    SPACIOUS_ROOM: "kamar luas",
    GUEST_FRIENDLY: "ramah tamu",
    QUIET_AREA: "area tenang",
    NEAR_PLACE: `dekat ${location.query ?? "lokasi"}`,
  };
  const soft: SearchSoftPreference[] = (input.softKeys ?? []).map((key) => ({
    key,
    importance: "MEDIUM",
    originalPhrase: softDefaults[key],
  }));
  const parts: string[] = [];
  if (location.query) {
    parts.push(place ? `Dekat ${place.name}` : `Lokasi ${location.query}`);
  }
  if (input.genderPolicy) {
    parts.push(
      `Kos ${({ MALE_ONLY: "putra", FEMALE_ONLY: "putri", MIXED: "campur" } as const)[input.genderPolicy]}`,
    );
  }
  if (typeof input.maxMonthlyPrice === "number") {
    parts.push(`maksimal ${formatRupiah(input.maxMonthlyPrice)}/bulan`);
  }
  if (input.requiredAmenities && input.requiredAmenities.length > 0) {
    parts.push(`wajib ${input.requiredAmenities.map((key) => amenityLabel(key)).join(", ")}`);
  }
  if (input.bathroomType) {
    parts.push(input.bathroomType === "PRIVATE" ? "kamar mandi dalam" : "kamar mandi luar");
  }
  if (input.hardCurfew === "NO_CURFEW") {
    parts.push("wajib tanpa jam malam");
  }
  if (input.hardOwnerLivesOnSite === false) {
    parts.push("wajib pemilik tidak tinggal di lokasi");
  }
  if (input.availableFrom) {
    parts.push(`tersedia mulai ${input.availableFrom}`);
  }
  const summary = parts.length > 0 ? parts.join(", ") : "Semua kos aktif di Malang";
  return ParsedSearchSchema.parse({
    location: { ...location, radiusMeters: null },
    hard: {
      genderPolicy: input.genderPolicy ?? null,
      maxMonthlyPrice: input.maxMonthlyPrice ?? null,
      requiredAmenities: input.requiredAmenities ?? [],
      bathroomType: input.bathroomType ?? null,
      availableFrom: input.availableFrom ?? null,
      curfewPolicy: input.hardCurfew ?? null,
      ownerLivesOnSite: input.hardOwnerLivesOnSite ?? null,
    },
    soft,
    clarificationNeeded: [],
    userFacingSummary: `${summary}.`,
  });
}

// Re-exported for tests that assert alias coverage without importing the registry directly.
export const SEARCH_PLACE_ALIAS_PATTERN = KNOWN_PLACES.map((place) =>
  escapeRegExp(place.name.toLowerCase()),
).join("|");
