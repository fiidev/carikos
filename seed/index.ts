import { existsSync } from "node:fs";
import { count, eq } from "drizzle-orm";
import { AMENITIES } from "../src/domain/amenities.ts";
import { createSystemClock } from "../src/server/clock.ts";
import { closeDb, getDb } from "../src/server/db/index.ts";
import {
  amenities,
  demoClock,
  listingAmenities,
  listings,
  ownerProfiles,
  rooms,
  tenantProfiles,
  users,
  type AvailabilityStatus,
  type BathroomType,
  type CurfewPolicy,
  type GenderPolicy,
  type GuestPolicy,
  type UserRole,
} from "../src/server/db/schema.ts";
import { importMalangDataset } from "./import-malang.ts";

if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

export const PERSONA_IDS = {
  adultTenant: "11111111-1111-4111-8111-111111111111",
  minorTenant: "22222222-2222-4222-8222-222222222222",
  guardian: "33333333-3333-4333-8333-333333333333",
  owner: "44444444-4444-4444-8444-444444444444",
  admin: "55555555-5555-4555-8555-555555555555",
  ownerTwo: "66666666-6666-4666-8666-666666666666",
  ownerThree: "77777777-7777-4777-8777-777777777777",
  ownerFour: "88888888-8888-4888-8888-888888888888",
  noShowTenant: "99999999-9999-4999-8999-999999999999",
} as const;

type PersonaSeed = {
  id: string;
  displayName: string;
  email: string;
  role: UserRole;
};

// Fictional demo personas only; emails use the reserved .invalid TLD.
const PERSONAS: PersonaSeed[] = [
  { id: PERSONA_IDS.adultTenant, displayName: "Raka Pratama", email: "raka.pratama@demo.invalid", role: "TENANT" },
  { id: PERSONA_IDS.minorTenant, displayName: "Alya Ramadhani", email: "alya.ramadhani@demo.invalid", role: "TENANT" },
  { id: PERSONA_IDS.guardian, displayName: "Dewi Ramadhani", email: "dewi.ramadhani@demo.invalid", role: "GUARDIAN" },
  { id: PERSONA_IDS.owner, displayName: "Bagus Wicaksono", email: "bagus.wicaksono@demo.invalid", role: "OWNER" },
  { id: PERSONA_IDS.admin, displayName: "Admin Demo", email: "admin@demo.invalid", role: "ADMIN" },
  { id: PERSONA_IDS.ownerTwo, displayName: "Sari Puspita", email: "sari.puspita@demo.invalid", role: "OWNER" },
  { id: PERSONA_IDS.ownerThree, displayName: "Hendra Gunawan", email: "hendra.gunawan@demo.invalid", role: "OWNER" },
  { id: PERSONA_IDS.ownerFour, displayName: "Lestari Wulandari", email: "lestari.wulandari@demo.invalid", role: "OWNER" },
  { id: PERSONA_IDS.noShowTenant, displayName: "Dimas Saputra", email: "dimas.saputra@demo.invalid", role: "TENANT" },
];

const TENANT_PROFILE_SEEDS = [
  {
    userId: PERSONA_IDS.adultTenant,
    dateOfBirth: "2003-08-12",
    schoolName: "Kampus Demo Malang",
    guardianUserId: null,
  },
  {
    userId: PERSONA_IDS.minorTenant,
    dateOfBirth: "2010-04-12",
    schoolName: "SMA Demo Malang",
    guardianUserId: PERSONA_IDS.guardian,
  },
  {
    userId: PERSONA_IDS.noShowTenant,
    dateOfBirth: "2004-02-20",
    schoolName: "Kampus Demo Malang",
    guardianUserId: null,
  },
];

const OWNER_PROFILE_SEEDS = [
  {
    userId: PERSONA_IDS.owner,
    verificationStatus: "VERIFIED" as const,
    bankAccountName: "REKENING DEMO PEMILIK 1",
    bankName: "Bank Demo",
  },
  {
    userId: PERSONA_IDS.ownerTwo,
    verificationStatus: "VERIFIED" as const,
    bankAccountName: "REKENING DEMO PEMILIK 2",
    bankName: "Bank Demo",
  },
  {
    userId: PERSONA_IDS.ownerThree,
    verificationStatus: "PENDING" as const,
    bankAccountName: "REKENING DEMO PEMILIK 3",
    bankName: "Bank Demo",
  },
  {
    userId: PERSONA_IDS.ownerFour,
    verificationStatus: "UNVERIFIED" as const,
    bankAccountName: "REKENING DEMO PEMILIK 4",
    bankName: "Bank Demo",
  },
];

type RoomSeed = {
  id: string;
  roomName: string;
  monthlyPrice: number;
  depositAmount: number;
  roomSizeM2: number | null;
  capacity: number | null;
  availabilityStatus: AvailabilityStatus;
};

type ListingSeed = {
  id: string;
  slug: string;
  title: string;
  description: string;
  addressLabel: string;
  areaName: string;
  placeId: string | null;
  ownerId: string;
  genderPolicy: GenderPolicy;
  ownerLivesOnSite: boolean | null;
  curfewPolicy: CurfewPolicy;
  curfewTime: string | null;
  guestPolicy: GuestPolicy;
  bathroomType: BathroomType;
  amenities: string[];
  unknownAmenities: string[];
  rooms: RoomSeed[];
  note: string;
};

// ASSUMPTION: docs/09-seed-and-demo-script.md lists seed rooms without explicit deposits;
// the fictional seed declares deposit 0 (no deposit) so totals stay transparent.
// The 8 fictional listings mirror the docs/09 table; they are demo fixtures, not market data.
const LISTING_SEEDS: ListingSeed[] = [
  {
    id: "a0000000-0000-4000-8000-000000000001",
    slug: "kos-01-melati-putra",
    title: "Kos Melati Putra (Demo)",
    description:
      "Listing fiktif seed demo untuk skenario match kuat: kos putra dekat SMK Telkom Malang, Wi-Fi dan AC, tanpa jam malam, pemilik tidak tinggal di lokasi.",
    addressLabel: "Jl. Contoh Melati No. 1 (fiktif), Malang",
    areaName: "Lowokwaru",
    placeId: "smk-telkom-malang",
    ownerId: PERSONA_IDS.owner,
    genderPolicy: "MALE_ONLY",
    ownerLivesOnSite: false,
    curfewPolicy: "NO_CURFEW",
    curfewTime: null,
    guestPolicy: "ALLOWED",
    bathroomType: "PRIVATE",
    amenities: ["WIFI", "AC", "BED", "WARDROBE", "PRIVATE_BATHROOM", "PARKING"],
    unknownAmenities: [],
    rooms: [
      { id: "b0000000-0000-4000-8000-000000000001", roomName: "A-01", monthlyPrice: 1_150_000, depositAmount: 0, roomSizeM2: 12, capacity: 1, availabilityStatus: "AVAILABLE" },
      { id: "b0000000-0000-4000-8000-000000000002", roomName: "A-02", monthlyPrice: 1_200_000, depositAmount: 0, roomSizeM2: 12, capacity: 1, availabilityStatus: "AVAILABLE" },
    ],
    note: "Match kuat untuk query contoh.",
  },
  {
    id: "a0000000-0000-4000-8000-000000000002",
    slug: "kos-02-mawar-putra",
    title: "Kos Mawar Putra (Demo)",
    description:
      "Listing fiktif seed demo untuk skenario harga cocok tetapi jam malam 22.00 dan pemilik tinggal di lokasi.",
    addressLabel: "Jl. Contoh Mawar No. 2 (fiktif), Malang",
    areaName: "Klojen",
    placeId: null,
    ownerId: PERSONA_IDS.ownerTwo,
    genderPolicy: "MALE_ONLY",
    ownerLivesOnSite: true,
    curfewPolicy: "CURFEW",
    curfewTime: "22:00:00",
    guestPolicy: "RESTRICTED",
    bathroomType: "SHARED",
    amenities: ["WIFI", "SHARED_BATHROOM", "BED", "PARKING"],
    unknownAmenities: [],
    rooms: [
      { id: "b0000000-0000-4000-8000-000000000003", roomName: "B-01", monthlyPrice: 950_000, depositAmount: 0, roomSizeM2: 8.5, capacity: 1, availabilityStatus: "AVAILABLE" },
    ],
    note: "Harga cocok, beberapa preferensi mismatch.",
  },
  {
    id: "a0000000-0000-4000-8000-000000000003",
    slug: "kos-03-anggrek-putra",
    title: "Kos Anggrek Putra (Demo)",
    description:
      "Listing fiktif seed demo dengan harga di atas budget contoh dan atribut jam malam serta tempat tinggal pemilik yang belum diketahui.",
    addressLabel: "Jl. Contoh Anggrek No. 3 (fiktif), Malang",
    areaName: "Lowokwaru",
    placeId: null,
    ownerId: PERSONA_IDS.owner,
    genderPolicy: "MALE_ONLY",
    ownerLivesOnSite: null,
    curfewPolicy: "UNKNOWN",
    curfewTime: null,
    guestPolicy: "UNKNOWN",
    bathroomType: "PRIVATE",
    amenities: ["WIFI", "AC", "BED", "WARDROBE", "DESK", "CHAIR", "PRIVATE_BATHROOM"],
    unknownAmenities: [],
    rooms: [
      { id: "b0000000-0000-4000-8000-000000000004", roomName: "C-01", monthlyPrice: 1_300_000, depositAmount: 0, roomSizeM2: 11, capacity: 1, availabilityStatus: "AVAILABLE" },
    ],
    note: "Di atas budget contoh, sebagian atribut unknown.",
  },
  {
    id: "a0000000-0000-4000-8000-000000000004",
    slug: "kos-04-dahlia-putri",
    title: "Kos Dahlia Putri (Demo)",
    description:
      "Listing fiktif seed demo untuk kos putri dekat SMK Telkom Malang dengan Wi-Fi, AC, dan kamar mandi dalam.",
    addressLabel: "Jl. Contoh Dahlia No. 4 (fiktif), Malang",
    areaName: "Lowokwaru",
    placeId: "smk-telkom-malang",
    ownerId: PERSONA_IDS.ownerTwo,
    genderPolicy: "FEMALE_ONLY",
    ownerLivesOnSite: false,
    curfewPolicy: "NO_CURFEW",
    curfewTime: null,
    guestPolicy: "ALLOWED",
    bathroomType: "PRIVATE",
    amenities: ["WIFI", "AC", "BED", "WARDROBE", "PRIVATE_BATHROOM", "WATER_HEATER"],
    unknownAmenities: [],
    rooms: [
      { id: "b0000000-0000-4000-8000-000000000005", roomName: "D-01", monthlyPrice: 1_100_000, depositAmount: 0, roomSizeM2: 10, capacity: 1, availabilityStatus: "AVAILABLE" },
      { id: "b0000000-0000-4000-8000-000000000006", roomName: "D-02", monthlyPrice: 1_250_000, depositAmount: 0, roomSizeM2: 12, capacity: 1, availabilityStatus: "AVAILABLE" },
    ],
    note: "Gender mismatch untuk query putra.",
  },
  {
    id: "a0000000-0000-4000-8000-000000000005",
    slug: "kos-05-teratai-campur",
    title: "Kos Teratai Campur (Demo)",
    description:
      "Listing fiktif seed demo untuk kos campur dengan Wi-Fi dan AC, tanpa jam malam, pemilik tidak tinggal di lokasi.",
    addressLabel: "Jl. Contoh Teratai No. 5 (fiktif), Malang",
    areaName: "Blimbing",
    placeId: null,
    ownerId: PERSONA_IDS.ownerThree,
    genderPolicy: "MIXED",
    ownerLivesOnSite: false,
    curfewPolicy: "NO_CURFEW",
    curfewTime: null,
    guestPolicy: "ALLOWED",
    bathroomType: "PRIVATE",
    amenities: ["WIFI", "AC", "BED", "PRIVATE_BATHROOM", "PARKING"],
    unknownAmenities: [],
    rooms: [
      { id: "b0000000-0000-4000-8000-000000000007", roomName: "E-01", monthlyPrice: 1_200_000, depositAmount: 0, roomSizeM2: 10, capacity: 1, availabilityStatus: "AVAILABLE" },
    ],
    note: "Aturan gender campur perlu dipahami eksplisit.",
  },
  {
    id: "a0000000-0000-4000-8000-000000000006",
    slug: "kos-06-kamboja-putra",
    title: "Kos Kamboja Putra (Demo)",
    description:
      "Listing fiktif seed demo dengan data belum lengkap: status Wi-Fi sengaja belum diketahui dan jam malam belum dicantumkan.",
    addressLabel: "Jl. Contoh Kamboja No. 6 (fiktif), Malang",
    areaName: "Sukun",
    placeId: null,
    ownerId: PERSONA_IDS.ownerThree,
    genderPolicy: "MALE_ONLY",
    ownerLivesOnSite: false,
    curfewPolicy: "UNKNOWN",
    curfewTime: null,
    guestPolicy: "UNKNOWN",
    bathroomType: "PRIVATE",
    amenities: ["AC", "BED", "PRIVATE_BATHROOM"],
    unknownAmenities: ["WIFI"],
    rooms: [
      { id: "b0000000-0000-4000-8000-000000000008", roomName: "F-01", monthlyPrice: 1_000_000, depositAmount: 0, roomSizeM2: 9, capacity: 1, availabilityStatus: "AVAILABLE" },
    ],
    note: "Menunjukkan data belum lengkap (Wi-Fi unknown, bukan tidak ada).",
  },
  {
    id: "a0000000-0000-4000-8000-000000000007",
    slug: "kos-07-cempaka-putra",
    title: "Kos Cempaka Putra (Demo)",
    description:
      "Listing fiktif seed demo dengan harga di atas budget contoh untuk menunjukkan mismatch harga.",
    addressLabel: "Jl. Contoh Cempaka No. 7 (fiktif), Malang",
    areaName: "Lowokwaru",
    placeId: null,
    ownerId: PERSONA_IDS.ownerFour,
    genderPolicy: "MALE_ONLY",
    ownerLivesOnSite: false,
    curfewPolicy: "NO_CURFEW",
    curfewTime: null,
    guestPolicy: "ALLOWED",
    bathroomType: "PRIVATE",
    amenities: ["WIFI", "AC", "BED", "PRIVATE_BATHROOM", "TV"],
    unknownAmenities: [],
    rooms: [
      { id: "b0000000-0000-4000-8000-000000000009", roomName: "G-01", monthlyPrice: 1_450_000, depositAmount: 0, roomSizeM2: 14, capacity: 1, availabilityStatus: "AVAILABLE" },
    ],
    note: "Harga mismatch untuk budget contoh.",
  },
  {
    id: "a0000000-0000-4000-8000-000000000008",
    slug: "kos-08-flamboyan-putra",
    title: "Kos Flamboyan Putra (Demo)",
    description:
      "Listing fiktif seed demo yang cocok secara preferensi tetapi kamarnya sedang tidak tersedia pada tanggal demo.",
    addressLabel: "Jl. Contoh Flamboyan No. 8 (fiktif), Malang",
    areaName: "Lowokwaru",
    placeId: null,
    ownerId: PERSONA_IDS.ownerFour,
    genderPolicy: "MALE_ONLY",
    ownerLivesOnSite: false,
    curfewPolicy: "NO_CURFEW",
    curfewTime: null,
    guestPolicy: "RESTRICTED",
    bathroomType: "SHARED",
    amenities: ["WIFI", "AC", "BED", "SHARED_BATHROOM"],
    unknownAmenities: [],
    rooms: [
      { id: "b0000000-0000-4000-8000-000000000010", roomName: "H-01", monthlyPrice: 1_100_000, depositAmount: 0, roomSizeM2: 9, capacity: 1, availabilityStatus: "UNAVAILABLE" },
    ],
    note: "Kamar sedang tidak tersedia pada tanggal demo.",
  },
];

async function seed(): Promise<void> {
  const now = await createSystemClock().now();
  const db = getDb();

  await db.transaction(async (tx) => {
    // Insert the singleton clock once; re-running seed never rewinds demo time.
    await tx.insert(demoClock).values({ id: 1, demoNow: now }).onConflictDoNothing();

    for (const persona of PERSONAS) {
      await tx
        .insert(users)
        .values({
          id: persona.id,
          displayName: persona.displayName,
          email: persona.email,
          phone: null,
          role: persona.role,
          createdAt: now,
        })
        .onConflictDoUpdate({
          target: users.id,
          set: {
            displayName: persona.displayName,
            email: persona.email,
            role: persona.role,
          },
        });
    }

    for (const profile of TENANT_PROFILE_SEEDS) {
      await tx
        .insert(tenantProfiles)
        .values(profile)
        .onConflictDoUpdate({
          target: tenantProfiles.userId,
          set: {
            dateOfBirth: profile.dateOfBirth,
            schoolName: profile.schoolName,
            guardianUserId: profile.guardianUserId,
          },
        });
    }

    for (const profile of OWNER_PROFILE_SEEDS) {
      await tx
        .insert(ownerProfiles)
        .values(profile)
        .onConflictDoUpdate({
          target: ownerProfiles.userId,
          set: {
            verificationStatus: profile.verificationStatus,
            bankAccountName: profile.bankAccountName,
            bankName: profile.bankName,
          },
        });
    }

    for (const amenity of AMENITIES) {
      await tx
        .insert(amenities)
        .values({ key: amenity.key, label: amenity.label, category: amenity.category })
        .onConflictDoUpdate({
          target: amenities.key,
          set: { label: amenity.label, category: amenity.category },
        });
    }
    const amenityRows = await tx.select({ id: amenities.id, key: amenities.key }).from(amenities);
    const amenityIds = new Map(amenityRows.map((row) => [row.key, row.id] as const));

    for (const listing of LISTING_SEEDS) {
      const values = {
        ownerId: listing.ownerId,
        title: listing.title,
        slug: listing.slug,
        description: listing.description,
        addressLabel: listing.addressLabel,
        areaName: listing.areaName,
        city: "Malang",
        placeId: listing.placeId,
        genderPolicy: listing.genderPolicy,
        ownerLivesOnSite: listing.ownerLivesOnSite,
        curfewPolicy: listing.curfewPolicy,
        curfewTime: listing.curfewTime,
        guestPolicy: listing.guestPolicy,
        bathroomType: listing.bathroomType,
        amenitiesKnown: true,
        unknownAmenities: listing.unknownAmenities,
        isActive: true,
        // VERIFIED here is only a demo seed marker, never a KYC result.
        verificationStatus: "VERIFIED" as const,
        source: "FICTIONAL_SEED" as const,
        sourceUrl: null,
        sourceListingKey: null,
        scrapedAt: null,
        importedAt: null,
        provenance: { fictional: true, seed: "seed/index.ts", note: listing.note },
        updatedAt: now,
      };
      await tx
        .insert(listings)
        .values({ id: listing.id, createdAt: now, ...values })
        .onConflictDoUpdate({ target: listings.id, set: values });

      for (const room of listing.rooms) {
        const roomValues = {
          monthlyPrice: room.monthlyPrice,
          depositAmount: room.depositAmount,
          roomSizeM2: room.roomSizeM2,
          capacity: room.capacity,
          availabilityStatus: room.availabilityStatus,
          isActive: true,
        };
        const existingRoom = await tx
          .select({ id: rooms.id })
          .from(rooms)
          .where(eq(rooms.id, room.id))
          .limit(1);
        if (existingRoom[0]) {
          await tx.update(rooms).set(roomValues).where(eq(rooms.id, room.id));
        } else {
          await tx.insert(rooms).values({
            id: room.id,
            listingId: listing.id,
            roomName: room.roomName,
            createdAt: now,
            ...roomValues,
          });
        }
      }

      await tx.delete(listingAmenities).where(eq(listingAmenities.listingId, listing.id));
      for (const key of listing.amenities) {
        const amenityId = amenityIds.get(key);
        if (!amenityId) {
          throw new Error(`Amenity seed tidak dikenal: ${key}`);
        }
        await tx.insert(listingAmenities).values({ listingId: listing.id, amenityId });
      }
    }
  });

  const [userCount] = await db.select({ value: count() }).from(users);
  const [listingCount] = await db.select({ value: count() }).from(listings);
  const clockRows = await db
    .select({ demoNow: demoClock.demoNow })
    .from(demoClock)
    .where(eq(demoClock.id, 1));

  console.log(
    `Seed fiktif selesai: ${userCount?.value ?? 0} persona, ${listingCount?.value ?? 0} listing total, ` +
      `demo_clock=${clockRows[0]?.demoNow.toISOString() ?? "missing"}`,
  );

  // Optional Malang import: runs only when the external dataset is present.
  const summary = await importMalangDataset({
    db,
    now: new Date(),
    log: (message) => console.log(message),
  });
  if (summary.errors.length > 0) {
    console.log(`Catatan impor: ${summary.errors.length} catatan (lihat scripts/import-malang.ts).`);
  }
}

seed()
  .catch((error: unknown) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
