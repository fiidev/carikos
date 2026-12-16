import {
  SPACIOUS_ROOM_MIN_M2,
  SEARCH_SOFT_WEIGHTS,
} from "../config.ts";
import { amenityLabel } from "../amenities.ts";
import { findKnownPlaceById } from "../places.ts";
import type {
  BathroomType,
  CurfewPolicy,
  GenderPolicy,
  GuestPolicy,
} from "../../server/db/schema.ts";
import type { ParsedSearch, SearchSoftKey } from "./schema.ts";

export type MatchState = "MATCH" | "MISMATCH" | "UNKNOWN" | "NOT_APPLICABLE";

export type MatchReason = {
  key: string;
  kind: "HARD" | "SOFT";
  state: MatchState;
  label: string;
  sourceField: string;
};

export type ListingMatchInput = {
  listingId: string;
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
  amenities: string[];
  // False when the source has no structured facility field at all (absence = unknown, not mismatch).
  amenitiesKnown: boolean;
  // Specific facility keys whose status is explicitly unknown for this listing.
  unknownAmenities: string[];
  // Lowest monthly price among active rooms, null when no priced room exists.
  minMonthlyPrice: number | null;
  maxRoomSizeM2: number | null;
  // SQL-computed availability for an explicitly requested start date.
  availableForStartDate?: boolean | null;
  source: string;
  verificationStatus: string;
};

export type ListingMatch = {
  listingId: string;
  slug: string;
  title: string;
  eligibility: "ELIGIBLE" | "EXCLUDED";
  needsConfirmation: boolean;
  preferenceScore: number;
  matchedWeight: number;
  evaluableWeight: number;
  knownPreferenceCount: number;
  unknownPreferenceCount: number;
  reasons: MatchReason[];
  hardReasons: MatchReason[];
  softReasons: MatchReason[];
};

export type RankedMatches = {
  eligible: ListingMatch[];
  needsConfirmation: ListingMatch[];
  excluded: ListingMatch[];
};

function formatTime(time: string): string {
  return time.slice(0, 5).replace(":", ".");
}

function formatRupiah(value: number): string {
  return `Rp${value.toLocaleString("id-ID")}`;
}

function evaluateGender(listing: ListingMatchInput, query: ParsedSearch): MatchReason | null {
  const wanted = query.hard.genderPolicy;
  if (!wanted) {
    return null;
  }
  const wantedLabel = { MALE_ONLY: "putra", FEMALE_ONLY: "putri", MIXED: "campur" }[wanted];
  const sourceField = "listings.genderPolicy";
  if (listing.genderPolicy === "UNKNOWN") {
    return {
      key: "genderPolicy",
      kind: "HARD",
      state: "UNKNOWN",
      label: `Kebijakan gender belum tercantum; tidak dapat dipastikan kos ${wantedLabel}.`,
      sourceField,
    };
  }
  if (listing.genderPolicy === wanted) {
    return {
      key: "genderPolicy",
      kind: "HARD",
      state: "MATCH",
      label: `Kos ${wantedLabel} sesuai permintaan.`,
      sourceField,
    };
  }
  const actual = { MALE_ONLY: "putra", FEMALE_ONLY: "putri", MIXED: "campur" }[listing.genderPolicy];
  return {
    key: "genderPolicy",
    kind: "HARD",
    state: "MISMATCH",
    label: `Kos ini tercatat ${actual}, bukan ${wantedLabel}.`,
    sourceField,
  };
}

function evaluateBudget(listing: ListingMatchInput, query: ParsedSearch): MatchReason | null {
  const max = query.hard.maxMonthlyPrice;
  if (max === null) {
    return null;
  }
  const sourceField = "rooms.monthlyPrice";
  if (listing.minMonthlyPrice === null) {
    return {
      key: "maxMonthlyPrice",
      kind: "HARD",
      state: "UNKNOWN",
      label: "Harga bulanan belum tersedia.",
      sourceField,
    };
  }
  if (listing.minMonthlyPrice <= max) {
    return {
      key: "maxMonthlyPrice",
      kind: "HARD",
      state: "MATCH",
      label: `Harga mulai ${formatRupiah(listing.minMonthlyPrice)}/bulan, dalam batas ${formatRupiah(max)}.`,
      sourceField,
    };
  }
  return {
    key: "maxMonthlyPrice",
    kind: "HARD",
    state: "MISMATCH",
    label: `Harga mulai ${formatRupiah(listing.minMonthlyPrice)}/bulan, di atas batas ${formatRupiah(max)}.`,
    sourceField,
  };
}

function evaluateAmenities(listing: ListingMatchInput, query: ParsedSearch): MatchReason[] {
  const reasons: MatchReason[] = [];
  for (const key of query.hard.requiredAmenities) {
    const label = amenityLabel(key);
    const sourceField = "listing_amenities";
    if (listing.amenities.includes(key)) {
      reasons.push({
        key: `amenity:${key}`,
        kind: "HARD",
        state: "MATCH",
        label: `${label} tercantum pada listing.`,
        sourceField,
      });
    } else if (listing.unknownAmenities.includes(key) || !listing.amenitiesKnown) {
      reasons.push({
        key: `amenity:${key}`,
        kind: "HARD",
        state: "UNKNOWN",
        label: `Fasilitas belum dicantumkan sumber; ${label} belum dapat dipastikan.`,
        sourceField,
      });
    } else {
      reasons.push({
        key: `amenity:${key}`,
        kind: "HARD",
        state: "MISMATCH",
        label: `${label} tidak tercantum pada fasilitas listing.`,
        sourceField,
      });
    }
  }
  return reasons;
}

function evaluateBathroom(listing: ListingMatchInput, query: ParsedSearch): MatchReason | null {
  const wanted = query.hard.bathroomType;
  if (!wanted) {
    return null;
  }
  const sourceField = "listings.bathroomType";
  const wantedLabel = wanted === "PRIVATE" ? "kamar mandi dalam" : "kamar mandi luar";
  if (listing.bathroomType === "UNKNOWN") {
    return {
      key: "bathroomType",
      kind: "HARD",
      state: "UNKNOWN",
      label: `Tipe kamar mandi belum tercantum; ${wantedLabel} belum dapat dipastikan.`,
      sourceField,
    };
  }
  if (listing.bathroomType === wanted) {
    return {
      key: "bathroomType",
      kind: "HARD",
      state: "MATCH",
      label: `Tercatat ${wantedLabel}.`,
      sourceField,
    };
  }
  return {
    key: "bathroomType",
    kind: "HARD",
    state: "MISMATCH",
    label: `Tercatat ${listing.bathroomType === "PRIVATE" ? "kamar mandi dalam" : "kamar mandi luar"}.`,
    sourceField,
  };
}

function evaluateHardCurfew(listing: ListingMatchInput, query: ParsedSearch): MatchReason | null {
  const wanted = query.hard.curfewPolicy;
  if (!wanted) {
    return null;
  }
  const sourceField = "listings.curfewPolicy";
  if (listing.curfewPolicy === "UNKNOWN") {
    return {
      key: "curfewPolicy",
      kind: "HARD",
      state: "UNKNOWN",
      label: "Aturan jam malam belum dicantumkan.",
      sourceField,
    };
  }
  if (wanted === "NO_CURFEW") {
    if (listing.curfewPolicy === "NO_CURFEW") {
      return {
        key: "curfewPolicy",
        kind: "HARD",
        state: "MATCH",
        label: "Tidak ada jam malam.",
        sourceField,
      };
    }
    return {
      key: "curfewPolicy",
      kind: "HARD",
      state: "MISMATCH",
      label:
        listing.curfewPolicy === "CURFEW" && listing.curfewTime
          ? `Memiliki jam malam pukul ${formatTime(listing.curfewTime)}.`
          : "Tidak memenuhi syarat bebas jam malam.",
      sourceField,
    };
  }
  if (listing.curfewPolicy === "CURFEW") {
    return {
      key: "curfewPolicy",
      kind: "HARD",
      state: "MATCH",
      label: listing.curfewTime ? `Ada jam malam pukul ${formatTime(listing.curfewTime)}.` : "Ada jam malam.",
      sourceField,
    };
  }
  return {
    key: "curfewPolicy",
    kind: "HARD",
    state: "MISMATCH",
    label: "Tidak ada jam malam.",
    sourceField,
  };
}

function evaluateHardOwnerOnSite(listing: ListingMatchInput, query: ParsedSearch): MatchReason | null {
  const wanted = query.hard.ownerLivesOnSite;
  if (wanted === null) {
    return null;
  }
  const sourceField = "listings.ownerLivesOnSite";
  if (listing.ownerLivesOnSite === null) {
    return {
      key: "ownerLivesOnSite",
      kind: "HARD",
      state: "UNKNOWN",
      label: "Informasi tempat tinggal pemilik belum tersedia.",
      sourceField,
    };
  }
  if (listing.ownerLivesOnSite === wanted) {
    return {
      key: "ownerLivesOnSite",
      kind: "HARD",
      state: "MATCH",
      label: wanted
        ? "Pemilik tinggal di lokasi."
        : "Pemilik tidak tinggal di lokasi.",
      sourceField,
    };
  }
  return {
    key: "ownerLivesOnSite",
    kind: "HARD",
    state: "MISMATCH",
    label: wanted ? "Pemilik tidak tinggal di lokasi." : "Pemilik tinggal di lokasi.",
    sourceField,
  };
}

function evaluateAvailableFrom(listing: ListingMatchInput, query: ParsedSearch): MatchReason | null {
  if (!query.hard.availableFrom) {
    return null;
  }
  const state = listing.availableForStartDate;
  const sourceField = "bookings + rooms.availabilityStatus";
  if (state === true) {
    return {
      key: "availableFrom",
      kind: "HARD",
      state: "MATCH",
      label: `Kamar tersedia untuk tanggal mulai ${query.hard.availableFrom}.`,
      sourceField,
    };
  }
  if (state === false) {
    return {
      key: "availableFrom",
      kind: "HARD",
      state: "MISMATCH",
      label: `Tidak ada kamar aktif yang tersedia untuk tanggal mulai ${query.hard.availableFrom}.`,
      sourceField,
    };
  }
  return {
    key: "availableFrom",
    kind: "HARD",
    state: "UNKNOWN",
    label: "Ketersediaan tanggal mulai belum dapat dipastikan.",
    sourceField,
  };
}

export function preferenceWeight(key: SearchSoftKey, importance: "LOW" | "MEDIUM" | "HIGH"): number {
  const base = SEARCH_SOFT_WEIGHTS[key];
  const factor = importance === "HIGH" ? 1.5 : importance === "LOW" ? 0.5 : 1;
  return Math.round(base * factor);
}

function evaluateSoft(
  listing: ListingMatchInput,
  query: ParsedSearch,
): { reasons: MatchReason[]; matchedWeight: number; evaluableWeight: number; known: number; unknown: number } {
  const reasons: MatchReason[] = [];
  let matchedWeight = 0;
  let evaluableWeight = 0;
  let unknown = 0;
  for (const pref of query.soft) {
    const weight = preferenceWeight(pref.key, pref.importance);
    let reason: MatchReason;
    switch (pref.key) {
      case "NO_CURFEW": {
        const sourceField = "listings.curfewPolicy";
        if (listing.curfewPolicy === "UNKNOWN") {
          reason = {
            key: "soft:NO_CURFEW",
            kind: "SOFT",
            state: "UNKNOWN",
            label: "Aturan jam malam belum dicantumkan.",
            sourceField,
          };
        } else if (listing.curfewPolicy === "NO_CURFEW") {
          reason = {
            key: "soft:NO_CURFEW",
            kind: "SOFT",
            state: "MATCH",
            label: "Tidak ada jam malam.",
            sourceField,
          };
        } else {
          reason = {
            key: "soft:NO_CURFEW",
            kind: "SOFT",
            state: "MISMATCH",
            label:
              listing.curfewPolicy === "CURFEW" && listing.curfewTime
                ? `Memiliki jam malam pukul ${formatTime(listing.curfewTime)}.`
                : "Memiliki aturan jam malam / kasus per kasus.",
            sourceField,
          };
        }
        break;
      }
      case "OWNER_NOT_ON_SITE": {
        const sourceField = "listings.ownerLivesOnSite";
        if (listing.ownerLivesOnSite === null) {
          reason = {
            key: "soft:OWNER_NOT_ON_SITE",
            kind: "SOFT",
            state: "UNKNOWN",
            label: "Informasi tempat tinggal pemilik belum tersedia.",
            sourceField,
          };
        } else if (listing.ownerLivesOnSite === false) {
          reason = {
            key: "soft:OWNER_NOT_ON_SITE",
            kind: "SOFT",
            state: "MATCH",
            label: "Pemilik tidak tinggal di lokasi.",
            sourceField,
          };
        } else {
          reason = {
            key: "soft:OWNER_NOT_ON_SITE",
            kind: "SOFT",
            state: "MISMATCH",
            label: "Pemilik tinggal di lokasi.",
            sourceField,
          };
        }
        break;
      }
      case "SPACIOUS_ROOM": {
        const sourceField = "rooms.roomSizeM2";
        if (listing.maxRoomSizeM2 === null) {
          reason = {
            key: "soft:SPACIOUS_ROOM",
            kind: "SOFT",
            state: "UNKNOWN",
            label: "Ukuran kamar belum tersedia.",
            sourceField,
          };
        } else if (listing.maxRoomSizeM2 >= SPACIOUS_ROOM_MIN_M2) {
          reason = {
            key: "soft:SPACIOUS_ROOM",
            kind: "SOFT",
            state: "MATCH",
            label: `Ukuran kamar ${listing.maxRoomSizeM2} m² (≥ ${SPACIOUS_ROOM_MIN_M2} m²).`,
            sourceField,
          };
        } else {
          reason = {
            key: "soft:SPACIOUS_ROOM",
            kind: "SOFT",
            state: "MISMATCH",
            label: `Ukuran kamar ${listing.maxRoomSizeM2} m² (di bawah ${SPACIOUS_ROOM_MIN_M2} m²).`,
            sourceField,
          };
        }
        break;
      }
      case "GUEST_FRIENDLY": {
        const sourceField = "listings.guestPolicy";
        if (listing.guestPolicy === "UNKNOWN") {
          reason = {
            key: "soft:GUEST_FRIENDLY",
            kind: "SOFT",
            state: "UNKNOWN",
            label: "Aturan tamu belum dicantumkan.",
            sourceField,
          };
        } else if (listing.guestPolicy === "ALLOWED") {
          reason = {
            key: "soft:GUEST_FRIENDLY",
            kind: "SOFT",
            state: "MATCH",
            label: "Tamu diperbolehkan.",
            sourceField,
          };
        } else {
          reason = {
            key: "soft:GUEST_FRIENDLY",
            kind: "SOFT",
            state: "MISMATCH",
            label: listing.guestPolicy === "RESTRICTED" ? "Tamu dibatasi." : "Tamu tidak diperbolehkan.",
            sourceField,
          };
        }
        break;
      }
      case "QUIET_AREA": {
        reason = {
          key: "soft:QUIET_AREA",
          kind: "SOFT",
          state: "UNKNOWN",
          label: "Tingkat kebisingan area belum memiliki data terverifikasi.",
          sourceField: "listings.provenance",
        };
        break;
      }
      case "NEAR_PLACE": {
        const sourceField = "seed/places.json + listings.placeId";
        const place = query.location.placeId ? findKnownPlaceById(query.location.placeId) : null;
        if (place && listing.placeId === place.placeId) {
          reason = {
            key: "soft:NEAR_PLACE",
            kind: "SOFT",
            state: "MATCH",
            label: `Terdaftar dekat ${place.name}.`,
            sourceField,
          };
        } else if (place) {
          const nearLabel = `dekat ${place.name}`;
          reason = {
            key: "soft:NEAR_PLACE",
            kind: "SOFT",
            state: "UNKNOWN",
            label: `Jarak ke ${place.name} belum terverifikasi; ${nearLabel} belum dapat dipastikan.`,
            sourceField,
          };
        } else {
          reason = {
            key: "soft:NEAR_PLACE",
            kind: "SOFT",
            state: "UNKNOWN",
            label: "Lokasi pembanding belum terdaftar; jarak belum dapat dipastikan.",
            sourceField,
          };
        }
        break;
      }
    }
    reasons.push(reason);
    if (reason.state === "UNKNOWN") {
      unknown += 1;
    } else if (reason.state === "MATCH" || reason.state === "MISMATCH") {
      evaluableWeight += weight;
      if (reason.state === "MATCH") {
        matchedWeight += weight;
      }
    }
  }
  const known = query.soft.length - unknown;
  return { reasons, matchedWeight, evaluableWeight, known, unknown };
}

export function evaluateListing(listing: ListingMatchInput, query: ParsedSearch): ListingMatch {
  const hardReasons: MatchReason[] = [];
  const push = (reason: MatchReason | null) => {
    if (reason) {
      hardReasons.push(reason);
    }
  };
  push(evaluateGender(listing, query));
  push(evaluateBudget(listing, query));
  hardReasons.push(...evaluateAmenities(listing, query));
  push(evaluateBathroom(listing, query));
  push(evaluateHardCurfew(listing, query));
  push(evaluateHardOwnerOnSite(listing, query));
  push(evaluateAvailableFrom(listing, query));

  const hardMismatch = hardReasons.some((reason) => reason.state === "MISMATCH");
  const hardUnknown = hardReasons.some((reason) => reason.state === "UNKNOWN");
  const softResult = evaluateSoft(listing, query);
  const preferenceScore =
    softResult.evaluableWeight === 0
      ? 0
      : Math.round((softResult.matchedWeight / softResult.evaluableWeight) * 100);

  const eligibility = hardMismatch ? "EXCLUDED" : "ELIGIBLE";
  const needsConfirmation = !hardMismatch && hardUnknown;

  return {
    listingId: listing.listingId,
    slug: listing.slug,
    title: listing.title,
    eligibility,
    needsConfirmation,
    preferenceScore,
    matchedWeight: softResult.matchedWeight,
    evaluableWeight: softResult.evaluableWeight,
    knownPreferenceCount: softResult.known,
    unknownPreferenceCount: softResult.unknown,
    reasons: [...hardReasons, ...softResult.reasons],
    hardReasons,
    softReasons: softResult.reasons,
  };
}

function compareRanked(a: ListingMatch, b: ListingMatch): number {
  if (b.preferenceScore !== a.preferenceScore) {
    return b.preferenceScore - a.preferenceScore;
  }
  if (a.unknownPreferenceCount !== b.unknownPreferenceCount) {
    return a.unknownPreferenceCount - b.unknownPreferenceCount;
  }
  if (a.title !== b.title) {
    return a.title.localeCompare(b.title, "id");
  }
  return a.listingId.localeCompare(b.listingId);
}

export function rankListings(listings: readonly ListingMatchInput[], query: ParsedSearch): RankedMatches {
  const eligible: ListingMatch[] = [];
  const needsConfirmation: ListingMatch[] = [];
  const excluded: ListingMatch[] = [];
  for (const listing of listings) {
    const match = evaluateListing(listing, query);
    if (match.eligibility === "EXCLUDED") {
      excluded.push(match);
    } else if (match.needsConfirmation) {
      needsConfirmation.push(match);
    } else {
      eligible.push(match);
    }
  }
  eligible.sort(compareRanked);
  needsConfirmation.sort(compareRanked);
  excluded.sort(compareRanked);
  return { eligible, needsConfirmation, excluded };
}
