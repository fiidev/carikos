import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { getDatabaseUrl } from "../../lib/validation/env.ts";
import * as schema from "./schema.ts";

export type Database = NodePgDatabase<typeof schema>;

type DatabaseGlobals = typeof globalThis & {
  __kosPlatformPool?: Pool;
  __kosPlatformDb?: Database;
};

const globalForDb = globalThis as DatabaseGlobals;

export function getDb(): Database {
  if (!globalForDb.__kosPlatformDb) {
    const pool = new Pool({ connectionString: getDatabaseUrl() });
    globalForDb.__kosPlatformPool = pool;
    globalForDb.__kosPlatformDb = drizzle(pool, { schema });
  }

  return globalForDb.__kosPlatformDb;
}

export async function closeDb(): Promise<void> {
  const pool = globalForDb.__kosPlatformPool;
  globalForDb.__kosPlatformPool = undefined;
  globalForDb.__kosPlatformDb = undefined;
  if (pool) {
    await pool.end();
  }
}
