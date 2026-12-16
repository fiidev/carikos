import { z } from "zod";

export const genderPolicyFilterSchema = z.enum(["MALE_ONLY", "FEMALE_ONLY", "MIXED"]);
export const bathroomTypeFilterSchema = z.enum(["PRIVATE", "SHARED"]);

export const searchSoftKeySchema = z.enum([
  "NO_CURFEW",
  "OWNER_NOT_ON_SITE",
  "SPACIOUS_ROOM",
  "GUEST_FRIENDLY",
  "QUIET_AREA",
  "NEAR_PLACE",
]);

export const searchImportanceSchema = z.enum(["LOW", "MEDIUM", "HIGH"]);

export const amenityKeySchema = z.string().trim().min(1).max(60);

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal harus YYYY-MM-DD");

export const ParsedSearchSchema = z
  .object({
    location: z
      .object({
        query: z.string().trim().min(1).max(120).nullable(),
        placeId: z.string().trim().min(1).max(80).nullable(),
        radiusMeters: z.number().int().positive().nullable(),
      })
      .strict(),
    hard: z
      .object({
        genderPolicy: genderPolicyFilterSchema.nullable(),
        maxMonthlyPrice: z.number().int().nonnegative().nullable(),
        requiredAmenities: z.array(amenityKeySchema).max(20),
        bathroomType: bathroomTypeFilterSchema.nullable(),
        availableFrom: isoDateSchema.nullable(),
        // Optional hard versions of soft lifestyle rules (docs/06 section 5).
        curfewPolicy: z.enum(["NO_CURFEW", "CURFEW"]).nullable().default(null),
        ownerLivesOnSite: z.boolean().nullable().default(null),
      })
      .strict(),
    soft: z
      .array(
        z
          .object({
            key: searchSoftKeySchema,
            importance: searchImportanceSchema,
            originalPhrase: z.string().trim().min(1).max(160),
          })
          .strict(),
      )
      .max(10),
    clarificationNeeded: z.array(z.string().trim().min(1).max(300)).max(10),
    userFacingSummary: z.string().trim().min(1).max(600),
  })
  .strict();

export type ParsedSearch = z.infer<typeof ParsedSearchSchema>;
export type SearchSoftKey = z.infer<typeof searchSoftKeySchema>;
export type SearchSoftPreference = ParsedSearch["soft"][number];

export function emptyParsedSearch(summary = "Semua kos aktif di Malang."): ParsedSearch {
  return ParsedSearchSchema.parse({
    location: { query: null, placeId: null, radiusMeters: null },
    hard: {
      genderPolicy: null,
      maxMonthlyPrice: null,
      requiredAmenities: [],
      bathroomType: null,
      availableFrom: null,
      curfewPolicy: null,
      ownerLivesOnSite: null,
    },
    soft: [],
    clarificationNeeded: [],
    userFacingSummary: summary,
  });
}
