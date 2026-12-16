import { existsSync } from "node:fs";
import { count, eq } from "drizzle-orm";
import { createSystemClock } from "../src/server/clock.ts";
import { closeDb, getDb } from "../src/server/db/index.ts";
import {
  demoClock,
  ownerProfiles,
  tenantProfiles,
  users,
  type UserRole,
} from "../src/server/db/schema.ts";

if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

const PERSONA_IDS = {
  adultTenant: "11111111-1111-4111-8111-111111111111",
  minorTenant: "22222222-2222-4222-8222-222222222222",
  guardian: "33333333-3333-4333-8333-333333333333",
  owner: "44444444-4444-4444-8444-444444444444",
  admin: "55555555-5555-4555-8555-555555555555",
} as const;

type PersonaSeed = {
  id: string;
  displayName: string;
  email: string;
  role: UserRole;
};

// Fictional demo personas only; emails use the reserved .invalid TLD.
const PERSONAS: PersonaSeed[] = [
  {
    id: PERSONA_IDS.adultTenant,
    displayName: "Raka Pratama",
    email: "raka.pratama@demo.invalid",
    role: "TENANT",
  },
  {
    id: PERSONA_IDS.minorTenant,
    displayName: "Alya Ramadhani",
    email: "alya.ramadhani@demo.invalid",
    role: "TENANT",
  },
  {
    id: PERSONA_IDS.guardian,
    displayName: "Dewi Ramadhani",
    email: "dewi.ramadhani@demo.invalid",
    role: "GUARDIAN",
  },
  {
    id: PERSONA_IDS.owner,
    displayName: "Bagus Wicaksono",
    email: "bagus.wicaksono@demo.invalid",
    role: "OWNER",
  },
  {
    id: PERSONA_IDS.admin,
    displayName: "Admin Demo",
    email: "admin@demo.invalid",
    role: "ADMIN",
  },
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
];

const OWNER_PROFILE_SEED = {
  userId: PERSONA_IDS.owner,
  verificationStatus: "VERIFIED" as const,
  bankAccountName: "REKENING DEMO PEMILIK",
  bankName: "Bank Demo",
};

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

    await tx
      .insert(ownerProfiles)
      .values(OWNER_PROFILE_SEED)
      .onConflictDoUpdate({
        target: ownerProfiles.userId,
        set: {
          verificationStatus: OWNER_PROFILE_SEED.verificationStatus,
          bankAccountName: OWNER_PROFILE_SEED.bankAccountName,
          bankName: OWNER_PROFILE_SEED.bankName,
        },
      });
  });

  const [userCount] = await db.select({ value: count() }).from(users);
  const clockRows = await db
    .select({ demoNow: demoClock.demoNow })
    .from(demoClock)
    .where(eq(demoClock.id, 1));

  console.log(
    `Seed complete: ${userCount?.value ?? 0} demo personas, demo_clock=${clockRows[0]?.demoNow.toISOString() ?? "missing"}`,
  );
}

seed()
  .catch((error: unknown) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
