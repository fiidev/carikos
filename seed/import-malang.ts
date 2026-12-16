import { readFile } from "node:fs/promises";
import path from "node:path";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { isKnownAmenityKey } from "../src/domain/amenities.ts";
import type { Database } from "../src/server/db/index.ts";
import {
  amenities,
  listingAmenities,
  listings,
  rooms,
  type BathroomType,
  type ListingSource,
} from "../src/server/db/schema.ts";

export const MALANG_DATASET_DEFAULT_PATH = path.resolve(import.meta.dirname, "../../data/kos-malang.json");

const KNOWN_MALANG_DISTRICTS = ["Lowokwaru", "Klojen", "Blimbing", "Kedungkandang", "Sukun"] as const;

const PHONE_PATTERN = /(?:\+?62|0)[\s\-.]?8(?:[\s\-.]?\d){7,13}/g;
const URL_PATTERN = /https?:\/\/\S+/g;

const rawRecordSchema = z.object({
  source: z.enum(["mamikos", "papikost"]),
  sourceUrl: z.url(),
  sourceListingKey: z.string().trim().min(1).max(200),
  scrapedAt: z.string().refine((value) => !Number.isNaN(Date.parse(value)), "scrapedAt tidak valid"),
  raw: z.record(z.string(), z.unknown()),
  listing: z.object({
    name: z.string().trim().min(2).max(200),
    slug: z.string().max(140).nullable().optional(),
    description: z.string().nullable().optional(),
    area: z.string().nullable().optional(),
    district: z.string().nullable().optional(),
    city: z.string().nullable().optional(),
    address: z.string().nullable().optional(),
    latitude: z.number().nullable().optional(),
    longitude: z.number().nullable().optional(),
    monthlyPrice: z.number().int().positive().max(1_000_000_000),
    priceOther: z.record(z.string(), z.number().int().positive().nullable()).optional(),
    facilitiesRaw: z.array(z.string()).default([]),
    facilityMapping: z.array(z.record(z.string(), z.unknown())).default([]),
    amenities: z.array(z.string()).default([]),
    bathroomType: z.enum(["PRIVATE", "SHARED", "UNKNOWN"]),
    genderPolicy: z.literal("UNKNOWN"),
    genderGuess: z.enum(["MALE_ONLY", "FEMALE_ONLY", "MIXED"]).nullable().optional(),
    genderGuessSource: z.string().nullable().optional(),
    genderVerification: z.string().optional(),
    ownerLivesOnSite: z.null().optional(),
    curfewPolicy: z.literal("UNKNOWN"),
    guestPolicy: z.literal("UNKNOWN"),
    roomSizeM2: z.number().positive().max(10_000).nullable().optional(),
    roomSizeRaw: z.string().nullable().optional(),
    availableRoomsRaw: z.number().int().nonnegative().nullable().optional(),
    availabilityStatus: z.literal("UNKNOWN"),
    photoUrl: z.string().nullable().optional(),
    datePosted: z.string().nullable().optional(),
    verificationStatus: z.literal("UNVERIFIED"),
  }),
});

const datasetSchema = z.object({
  schemaVersion: z.literal(1),
  generatedAt: z.string(),
  generator: z.string(),
  scope: z.literal("Malang"),
  summary: z.unknown().optional(),
  records: z.array(z.unknown()),
});

export type ImportSummary = {
  datasetPath: string;
  datasetFound: boolean;
  totalRecords: number;
  inserted: number;
  updated: number;
  skippedInvalid: number;
  skippedNonMalang: number;
  skippedDuplicate: number;
  skippedOwned: number;
  errors: string[];
};

type NormalizedRecord = {
  source: "mamikos" | "papikost";
  listingSource: ListingSource;
  sourceUrl: string;
  sourceListingKey: string;
  scrapedAt: Date;
  title: string;
  baseSlug: string;
  description: string;
  areaName: string;
  districtKnown: boolean;
  addressLabel: string | null;
  bathroomType: BathroomType;
  amenities: string[];
  amenitiesKnown: boolean;
  monthlyPrice: number;
  roomSizeM2: number | null;
  provenance: Record<string, unknown>;
};

function redactText(value: string | null | undefined, maxLength: number): string {
  if (!value) {
    return "";
  }
  const cleaned = value
    .replace(PHONE_PATTERN, "[kontak disembunyikan]")
    .replace(URL_PATTERN, "[tautan disembunyikan]")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.slice(0, maxLength);
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 110);
}

function normalizeDistrict(raw: string | null | undefined): string | null {
  if (!raw) {
    return null;
  }
  const cleaned = raw.replace(/^(kecamatan|kec\.?)\s+/i, "").trim().toLowerCase();
  return KNOWN_MALANG_DISTRICTS.find((district) => district.toLowerCase() === cleaned) ?? null;
}

function normalizeRecord(input: z.infer<typeof rawRecordSchema>): NormalizedRecord | { skip: "NON_MALANG" } {
  const listing = input.listing;
  const city = (listing.city ?? "").trim().toLowerCase();
  const urlHost = new URL(input.sourceUrl).hostname.toLowerCase();
  const allowedHost = input.source === "mamikos" ? "mamikos.com" : "papikost.com";
  const isMalang =
    city === "malang" || city === "kota malang" || (urlHost === allowedHost && input.sourceUrl.toLowerCase().includes("malang"));
  if (!isMalang || !urlHost.endsWith(allowedHost)) {
    return { skip: "NON_MALANG" };
  }
  const district = normalizeDistrict(listing.area) ?? normalizeDistrict(listing.district);
  const amenityKeys = [...new Set(listing.amenities.filter((key) => isKnownAmenityKey(key)))].sort();
  let bathroomType: BathroomType = listing.bathroomType;
  if (bathroomType === "UNKNOWN") {
    if (amenityKeys.includes("PRIVATE_BATHROOM")) bathroomType = "PRIVATE";
    else if (amenityKeys.includes("SHARED_BATHROOM")) bathroomType = "SHARED";
  }
  const amenitiesKnown = input.source === "mamikos";
  return {
    source: input.source,
    listingSource: input.source === "mamikos" ? "IMPORTED_MAMIKOS" : "IMPORTED_PAPIKOST",
    sourceUrl: input.sourceUrl,
    sourceListingKey: input.sourceListingKey,
    scrapedAt: new Date(input.scrapedAt),
    title: redactText(listing.name, 160),
    baseSlug: slugify(listing.slug || input.sourceListingKey) || slugify(input.sourceListingKey),
    description: redactText(listing.description, 4000),
    areaName: district ?? "Malang",
    districtKnown: district !== null,
    addressLabel: listing.address ? redactText(listing.address, 255) : null,
    bathroomType,
    amenities: amenityKeys,
    amenitiesKnown,
    monthlyPrice: listing.monthlyPrice,
    roomSizeM2: listing.roomSizeM2 ?? null,
    provenance: {
      origin: "public_page_import",
      importer: "seed/import-malang.ts",
      raw: input.raw,
      sourceListing: {
        genderGuess: listing.genderGuess ?? null,
        genderGuessSource: listing.genderGuessSource ?? null,
        genderVerification: "UNVERIFIED",
        roomSizeRaw: listing.roomSizeRaw ?? null,
        facilitiesRaw: listing.facilitiesRaw,
        facilityMapping: listing.facilityMapping,
        priceOther: listing.priceOther ?? {},
        availableRoomsRaw: listing.availableRoomsRaw ?? null,
        photoUrl: listing.photoUrl ?? null,
        datePosted: listing.datePosted ?? null,
        latitude: listing.latitude ?? null,
        longitude: listing.longitude ?? null,
      },
      normalizedNotes: [
        "genderPolicy sengaja UNKNOWN; tebakan sumber hanya tersimpan di sourceListing.",
        "availabilityStatus kamar UNKNOWN; tidak ada ketersediaan yang diklaim.",
        "listing ini data impor publik, belum diverifikasi pemilik, dan tidak dapat dipesan.",
        district === null ? "Kecamatan tidak diketahui dari sumber; areaName diisi kota." : `Kecamatan dari sumber: ${district}.`,
        amenitiesKnown
          ? "Fasilitas dipetakan dari field fasilitas terstruktur sumber."
          : "Sumber tidak punya field fasilitas terstruktur; fasilitas dianggap belum diketahui.",
      ],
      districtKnown: district !== null,
      amenitiesKnown,
    },
  };
}

async function ensureAmenities(db: Database, now: Date): Promise<Map<string, string>> {
  const { AMENITIES } = await import("../src/domain/amenities.ts");
  for (const amenity of AMENITIES) {
    await db
      .insert(amenities)
      .values({ key: amenity.key, label: amenity.label, category: amenity.category })
      .onConflictDoUpdate({
        target: amenities.key,
        set: { label: amenity.label, category: amenity.category },
      });
  }
  const rows = await db.select({ id: amenities.id, key: amenities.key }).from(amenities);
  void now;
  return new Map(rows.map((row) => [row.key, row.id] as const));
}

function uniqueSlug(base: string, taken: Set<string>): string {
  if (!taken.has(base)) {
    taken.add(base);
    return base;
  }
  for (let suffix = 2; suffix < 1000; suffix += 1) {
    const candidate = `${base}-${suffix}`.slice(0, 180);
    if (!taken.has(candidate)) {
      taken.add(candidate);
      return candidate;
    }
  }
  throw new Error("Tidak dapat membuat slug unik.");
}

export async function importMalangDataset(options: {
  db: Database;
  datasetPath?: string;
  now: Date;
  log?: (message: string) => void;
}): Promise<ImportSummary> {
  const datasetPath = options.datasetPath ?? MALANG_DATASET_DEFAULT_PATH;
  const log = options.log ?? (() => {});
  const summary: ImportSummary = {
    datasetPath,
    datasetFound: false,
    totalRecords: 0,
    inserted: 0,
    updated: 0,
    skippedInvalid: 0,
    skippedNonMalang: 0,
    skippedDuplicate: 0,
    skippedOwned: 0,
    errors: [],
  };

  let text: string;
  try {
    text = await readFile(datasetPath, "utf8");
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      log(`Dataset Malang tidak ditemukan di ${datasetPath}; impor dilewati.`);
      return summary;
    }
    throw error;
  }
  summary.datasetFound = true;

  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch (error) {
    summary.errors.push(`JSON tidak valid: ${(error as Error).message}`);
    return summary;
  }
  const outer = datasetSchema.safeParse(payload);
  if (!outer.success) {
    for (const issue of outer.error.issues) {
      summary.errors.push(`Struktur dataset: ${issue.path.join(".") || "(root)"} ${issue.message}`);
    }
    return summary;
  }
  summary.totalRecords = outer.data.records.length;

  const amenityMap = await ensureAmenities(options.db, options.now);
  const takenSlugs = new Set(
    (await options.db.select({ slug: listings.slug }).from(listings)).map((row) => row.slug),
  );
  const seenKeys = new Set<string>();
  const seenUrls = new Set<string>();

  for (let index = 0; index < outer.data.records.length; index += 1) {
    const parsed = rawRecordSchema.safeParse(outer.data.records[index]);
    if (!parsed.success) {
      summary.skippedInvalid += 1;
      const issue = parsed.error.issues[0];
      summary.errors.push(`record[${index}] tidak valid: ${issue?.path.join(".") ?? "?"} ${issue?.message ?? ""}`);
      continue;
    }
    const record = parsed.data;
    const key = `${record.source}:${record.sourceListingKey}`;
    if (seenKeys.has(key) || seenUrls.has(record.sourceUrl)) {
      summary.skippedDuplicate += 1;
      continue;
    }
    seenKeys.add(key);
    seenUrls.add(record.sourceUrl);

    const normalized = normalizeRecord(record);
    if ("skip" in normalized) {
      summary.skippedNonMalang += 1;
      continue;
    }

    const result = await options.db.transaction(async (tx) => {
      const existing = await tx
        .select({ id: listings.id, ownerId: listings.ownerId })
        .from(listings)
        .where(
          and(
            eq(listings.source, normalized.listingSource),
            eq(listings.sourceListingKey, normalized.sourceListingKey),
          ),
        )
        .limit(1);
      const existingRow = existing[0];
      if (existingRow?.ownerId) {
        return { action: "protected" as const };
      }

      let listingId: string;
      if (existingRow) {
        await tx
          .update(listings)
          .set({
            title: normalized.title,
            description: normalized.description,
            addressLabel: normalized.addressLabel,
            areaName: normalized.areaName,
            city: "Malang",
            genderPolicy: "UNKNOWN",
            ownerLivesOnSite: null,
            curfewPolicy: "UNKNOWN",
            guestPolicy: "UNKNOWN",
            bathroomType: normalized.bathroomType,
            amenitiesKnown: normalized.amenitiesKnown,
            unknownAmenities: [],
            isActive: true,
            verificationStatus: "UNVERIFIED",
            sourceUrl: normalized.sourceUrl,
            scrapedAt: normalized.scrapedAt,
            importedAt: options.now,
            provenance: normalized.provenance,
            updatedAt: options.now,
          })
          .where(eq(listings.id, existingRow.id));
        listingId = existingRow.id;
      } else {
        const slug = uniqueSlug(`impor-${normalized.source}-${normalized.baseSlug}`.slice(0, 175), takenSlugs);
        const inserted = await tx
          .insert(listings)
          .values({
            ownerId: null,
            title: normalized.title,
            slug,
            description: normalized.description,
            addressLabel: normalized.addressLabel,
            areaName: normalized.areaName,
            city: "Malang",
            placeId: null,
            genderPolicy: "UNKNOWN",
            ownerLivesOnSite: null,
            curfewPolicy: "UNKNOWN",
            guestPolicy: "UNKNOWN",
            bathroomType: normalized.bathroomType,
            amenitiesKnown: normalized.amenitiesKnown,
            unknownAmenities: [],
            isActive: true,
            verificationStatus: "UNVERIFIED",
            source: normalized.listingSource,
            sourceUrl: normalized.sourceUrl,
            sourceListingKey: normalized.sourceListingKey,
            scrapedAt: normalized.scrapedAt,
            importedAt: options.now,
            provenance: normalized.provenance,
            createdAt: options.now,
            updatedAt: options.now,
          })
          .returning({ id: listings.id });
        listingId = inserted[0].id;
      }

      // One synthetic room row per imported listing preserves the source price without inventing stock.
      const roomExisting = await tx
        .select({ id: rooms.id })
        .from(rooms)
        .where(and(eq(rooms.listingId, listingId), eq(rooms.roomName, "Kamar (data sumber)")))
        .limit(1);
      if (roomExisting[0]) {
        await tx
          .update(rooms)
          .set({
            monthlyPrice: normalized.monthlyPrice,
            roomSizeM2: normalized.roomSizeM2,
            depositAmount: null,
            availabilityStatus: "UNKNOWN",
            isActive: true,
          })
          .where(eq(rooms.id, roomExisting[0].id));
      } else {
        await tx.insert(rooms).values({
          listingId,
          roomName: "Kamar (data sumber)",
          monthlyPrice: normalized.monthlyPrice,
          depositAmount: null,
          roomSizeM2: normalized.roomSizeM2,
          capacity: null,
          availabilityStatus: "UNKNOWN",
          isActive: true,
          createdAt: options.now,
        });
      }

      await tx.delete(listingAmenities).where(eq(listingAmenities.listingId, listingId));
      for (const amenityKey of normalized.amenities) {
        const amenityId = amenityMap.get(amenityKey);
        if (amenityId) {
          await tx.insert(listingAmenities).values({ listingId, amenityId }).onConflictDoNothing();
        }
      }
      return { action: existingRow ? ("updated" as const) : ("inserted" as const) };
    });

    if (result.action === "inserted") {
      summary.inserted += 1;
    } else if (result.action === "updated") {
      summary.updated += 1;
    } else {
      summary.skippedOwned += 1;
    }
  }

  // Guard: nothing else should have removed the isNull import path reference.
  void isNull;
  log(
    `Impor Malang: total=${summary.totalRecords} baru=${summary.inserted} diperbarui=${summary.updated} ` +
      `tidak_valid=${summary.skippedInvalid} non_malang=${summary.skippedNonMalang} duplikat=${summary.skippedDuplicate}`,
  );
  return summary;
}
