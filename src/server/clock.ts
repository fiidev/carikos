import { eq } from "drizzle-orm";
import { getDb } from "./db/index.ts";
import { demoClock as demoClockTable } from "./db/schema.ts";

export interface Clock {
  now(): Promise<Date>;
}

const DEMO_CLOCK_ROW_ID = 1;

function copyValidDate(value: Date, source: string): Date {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new Error(`${source} returned an invalid date`);
  }
  return new Date(value.getTime());
}

export function createFixedClock(iso: string): Clock {
  const fixed = copyValidDate(new Date(iso), "createFixedClock");
  return {
    now: async () => new Date(fixed.getTime()),
  };
}

// Bootstrap clock: only for initial seed values. Runtime code uses demoClock.
export function createSystemClock(): Clock {
  return {
    now: async () => new Date(),
  };
}

export function createDemoClock(loadNow: () => Promise<Date>): Clock {
  return {
    now: async () => copyValidDate(await loadNow(), "demo_clock.demo_now"),
  };
}

async function loadDemoNow(): Promise<Date> {
  const db = getDb();
  const rows = await db
    .select({ demoNow: demoClockTable.demoNow })
    .from(demoClockTable)
    .where(eq(demoClockTable.id, DEMO_CLOCK_ROW_ID))
    .limit(1);

  const row = rows[0];
  if (!row) {
    throw new Error("demo_clock is not seeded. Run pnpm db:seed.");
  }
  return row.demoNow;
}

export const demoClock: Clock = createDemoClock(loadDemoNow);
