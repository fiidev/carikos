import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client, Pool } from "pg";
import { closeDb, getDb } from "@/server/db";
import { demoClock } from "@/server/db/schema";

export const PERSONA = {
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

export const TENANT = { id: PERSONA.adultTenant, role: "TENANT" };
export const OTHER_TENANT = { id: PERSONA.noShowTenant, role: "TENANT" };
export const OWNER = { id: PERSONA.owner, role: "OWNER" };
export const OTHER_OWNER = { id: PERSONA.ownerTwo, role: "OWNER" };
export const ADMIN = { id: PERSONA.admin, role: "ADMIN" };
export const GUARDIAN = { id: PERSONA.guardian, role: "GUARDIAN" };

export const ROOM = {
  kos01RoomA01: "b0000000-0000-4000-8000-000000000001",
  kos01RoomA02: "b0000000-0000-4000-8000-000000000002",
  kos02RoomB01: "b0000000-0000-4000-8000-000000000003",
  kos03RoomC01: "b0000000-0000-4000-8000-000000000004",
  kos06RoomF01: "b0000000-0000-4000-8000-000000000008",
  kos08RoomH01: "b0000000-0000-4000-8000-000000000010",
} as const;

export const LISTING = {
  kos01: "a0000000-0000-4000-8000-000000000001",
  kos02: "a0000000-0000-4000-8000-000000000002",
  kos04: "a0000000-0000-4000-8000-000000000004",
  kos06: "a0000000-0000-4000-8000-000000000006",
  kos08: "a0000000-0000-4000-8000-000000000008",
} as const;

export const TEST_NOW = "2026-12-16T03:00:00.000Z";

export type TestDb = {
  url: string;
  cleanup: () => Promise<void>;
};

function withDatabase(url: string, database: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${database}`;
  return parsed.toString();
}

function adminDatabaseUrl(url: string): string {
  return withDatabase(url, "postgres");
}

export async function setupTestDatabase(): Promise<TestDb | null> {
  const baseUrl =
    process.env.DATABASE_URL ?? "postgresql://kos:kos@127.0.0.1:5433/kos_platform";
  const adminUrl = adminDatabaseUrl(
    process.env.TEST_DATABASE_ADMIN_URL ?? baseUrl,
  );
  const admin = new Client({ connectionString: adminUrl });
  try {
    await admin.connect();
  } catch (error) {
    console.warn(
      `[integration] PostgreSQL tidak tersedia, test integrasi dilewati: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
    return null;
  }

  const dbName = `kos_test_${randomBytes(6).toString("hex")}`;
  await admin.query(`CREATE DATABASE "${dbName}"`);
  const testUrl = withDatabase(adminUrl, dbName);

  // Migrations run against the fresh database with an isolated pool.
  const migratePool = new Pool({ connectionString: testUrl });
  try {
    const migrationDb = drizzle(migratePool);
    await migrate(migrationDb, { migrationsFolder: path.resolve(process.cwd(), "drizzle") });
  } finally {
    await migratePool.end();
  }

  // Seed + importer run as a subprocess so seed's top-level execution and its
  // closeDb() never touch this test worker's singleton connection.
  execFileSync(process.execPath, [path.resolve(process.cwd(), "seed/index.ts")], {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: testUrl },
    stdio: "pipe",
    timeout: 120_000,
  });

  await closeDb();
  process.env.DATABASE_URL = testUrl;

  return {
    url: testUrl,
    cleanup: async () => {
      await closeDb();
      await admin.query("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1", [dbName]);
      await admin.query(`DROP DATABASE IF EXISTS "${dbName}"`);
      await admin.end();
    },
  };
}

export async function setDemoClock(iso: string): Promise<void> {
  const now = new Date(iso);
  await getDb().update(demoClock).set({ demoNow: now }).where(eq(demoClock.id, 1));
}

/** Reads the latest action payload and asserts success, returning data. */
export function expectOk<T>(
  result: import("@/lib/errors/result").ActionResult<T>,
): T {
  if (!result.ok) {
    throw new Error(`Expected ok result, got ${result.error.code}: ${result.error.message}`);
  }
  return result.data;
}

export function expectError<T>(
  result: import("@/lib/errors/result").ActionResult<T>,
  code: string,
): string {
  if (result.ok) {
    throw new Error(`Expected error ${code}, got ok`);
  }
  if (result.error.code !== code) {
    throw new Error(`Expected error ${code}, got ${result.error.code}: ${result.error.message}`);
  }
  return result.error.message;
}

let keyCounter = 0;
export function key(prefix = "test"): string {
  keyCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${keyCounter.toString(36).padStart(4, "0")}-key`;
}
