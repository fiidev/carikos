import { z } from "zod";
import { SEARCH_DEFAULT_PAGE_SIZE, SEARCH_MAX_PAGE_SIZE } from "@/domain/config";
import { findKnownArea } from "@/domain/places";
import { rankListings, type ListingMatch, type ListingMatchInput } from "@/domain/search/matching";
import { ParsedSearchSchema, type ParsedSearch } from "@/domain/search/schema";
import { addDaysToDateString, addMonthsToDateString } from "@/domain/time";
import {
  attachListingSummaries,
  findSearchCandidateListings,
  loadRoomsAndHoldingBookings,
  type ListingSearchFilters,
  type ListingSummary,
} from "@/server/repositories/listings";

export const searchListingsInputSchema = z.object({
  parsedQuery: ParsedSearchSchema,
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(SEARCH_MAX_PAGE_SIZE).default(SEARCH_DEFAULT_PAGE_SIZE),
});

export type SearchResultItem = {
  summary: ListingSummary;
  match: ListingMatch;
};

export type SearchResults = {
  parsedQuery: ParsedSearch;
  areaFilterApplied: string | null;
  unknownLocationQuery: string | null;
  eligible: SearchResultItem[];
  eligibleTotal: number;
  needsConfirmation: SearchResultItem[];
  excludedCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export function resolveAreaFilter(location: ParsedSearch["location"]): {
  areaName: string | null;
  unknownLocationQuery: string | null;
} {
  if (!location.query || location.placeId) {
    return { areaName: null, unknownLocationQuery: null };
  }
  const area = findKnownArea(location.query);
  if (!area) {
    return { areaName: null, unknownLocationQuery: location.query };
  }
  return { areaName: area.label === "Malang" ? null : area.label, unknownLocationQuery: null };
}

export function availabilityForStartDate(
  roomRows: Array<{ id: string; availabilityStatus: string }>,
  bookingsByRoom: Map<string, Array<{ startDate: string; durationMonths: number }>>,
  startDate: string,
): boolean | null {
  // ASSUMPTION: availability query checks a one-month (30 day) window against holding bookings.
  const windowEnd = addDaysToDateString(startDate, 30);
  let hasUnknownAvailable = false;
  for (const room of roomRows) {
    if (room.availabilityStatus !== "AVAILABLE" && room.availabilityStatus !== "UNKNOWN") {
      continue;
    }
    const roomBookings = bookingsByRoom.get(room.id) ?? [];
    const conflicts = roomBookings.some(
      (booking) =>
        booking.startDate < windowEnd && addMonthsToDateString(booking.startDate, booking.durationMonths) > startDate,
    );
    if (conflicts) {
      continue;
    }
    if (room.availabilityStatus === "AVAILABLE") {
      return true;
    }
    hasUnknownAvailable = true;
  }
  return hasUnknownAvailable ? null : false;
}

export async function searchListings(input: {
  parsedQuery: ParsedSearch;
  page?: number;
  pageSize?: number;
}): Promise<SearchResults> {
  const { parsedQuery, page, pageSize } = searchListingsInputSchema.parse({
    parsedQuery: input.parsedQuery,
    page: input.page ?? 1,
    pageSize: input.pageSize ?? SEARCH_DEFAULT_PAGE_SIZE,
  });
  const { areaName, unknownLocationQuery } = resolveAreaFilter(parsedQuery.location);
  const filters: ListingSearchFilters = {
    areaName,
    genderPolicy: parsedQuery.hard.genderPolicy,
    maxMonthlyPrice: parsedQuery.hard.maxMonthlyPrice,
    requiredAmenities: parsedQuery.hard.requiredAmenities,
    bathroomType: parsedQuery.hard.bathroomType,
    availableFrom: parsedQuery.hard.availableFrom,
  };

  const candidateRows = await findSearchCandidateListings(filters);
  const summaries = await attachListingSummaries(candidateRows);
  const summaryById = new Map(summaries.map((summary) => [summary.id, summary] as const));
  const { roomsByListing, bookingsByRoom } = await loadRoomsAndHoldingBookings(
    summaries.map((summary) => summary.id),
  );

  const matchInputs: ListingMatchInput[] = summaries.map((summary) => ({
    listingId: summary.id,
    slug: summary.slug,
    title: summary.title,
    areaName: summary.areaName,
    city: summary.city,
    placeId: summary.placeId,
    genderPolicy: summary.genderPolicy,
    ownerLivesOnSite: summary.ownerLivesOnSite,
    curfewPolicy: summary.curfewPolicy,
    curfewTime: summary.curfewTime,
    guestPolicy: summary.guestPolicy,
    bathroomType: summary.bathroomType,
    amenities: summary.amenities,
    amenitiesKnown: summary.amenitiesKnown,
    unknownAmenities: summary.unknownAmenities,
    minMonthlyPrice: summary.minMonthlyPrice,
    maxRoomSizeM2: summary.maxRoomSizeM2,
    availableForStartDate: parsedQuery.hard.availableFrom
      ? availabilityForStartDate(
          roomsByListing.get(summary.id) ?? [],
          bookingsByRoom,
          parsedQuery.hard.availableFrom,
        )
      : undefined,
    source: summary.source,
    verificationStatus: summary.verificationStatus,
  }));

  const ranked = rankListings(matchInputs, parsedQuery);
  const toItem = (match: ListingMatch): SearchResultItem => ({
    summary: summaryById.get(match.listingId)!,
    match,
  });

  const eligibleTotal = ranked.eligible.length;
  const totalPages = Math.max(1, Math.ceil(eligibleTotal / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    parsedQuery,
    areaFilterApplied: areaName,
    unknownLocationQuery,
    eligible: ranked.eligible.slice(start, start + pageSize).map(toItem),
    eligibleTotal,
    needsConfirmation: ranked.needsConfirmation.map(toItem),
    excludedCount: ranked.excluded.length,
    page: safePage,
    pageSize,
    totalPages,
  };
}
