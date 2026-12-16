import { describe, expect, it } from "vitest";
import { createDemoClock, createFixedClock } from "./clock";

describe("clock abstraction", () => {
  it("returns the fixed timestamp injected by tests", async () => {
    const clock = createFixedClock("2026-01-15T02:00:00.000Z");
    await expect(clock.now()).resolves.toEqual(new Date("2026-01-15T02:00:00.000Z"));
  });

  it("gives each caller an independent Date instance", async () => {
    const clock = createFixedClock("2026-01-15T02:00:00.000Z");
    const first = await clock.now();
    first.setUTCFullYear(1999);
    const second = await clock.now();
    expect(second.toISOString()).toBe("2026-01-15T02:00:00.000Z");
  });

  it("rejects an invalid injected fixed timestamp", () => {
    expect(() => createFixedClock("not-a-date")).toThrow(/invalid date/);
  });

  it("reads demo time from the loaded demo_clock value", async () => {
    const stored = new Date("2026-03-01T07:30:00.000Z");
    const clock = createDemoClock(async () => stored);
    await expect(clock.now()).resolves.toEqual(stored);
  });

  it("fails closed when the demo_clock value is invalid", async () => {
    const clock = createDemoClock(async () => new Date(Number.NaN));
    await expect(clock.now()).rejects.toThrow(/invalid date/);
  });
});
