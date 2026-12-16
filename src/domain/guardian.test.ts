import { describe, expect, it } from "vitest";
import { businessDateString, calculateAge, isMinor } from "./guardian.ts";

describe("guardian age rules (docs/05-business-rules.md section 8)", () => {
  it("computes whole years and handles birthdays", () => {
    const onDate = new Date("2026-12-16T05:00:00.000Z");
    expect(calculateAge("2010-04-12", onDate)).toBe(16);
    expect(calculateAge("2008-12-16", onDate)).toBe(18);
    expect(calculateAge("2008-12-17", onDate)).toBe(17);
    expect(calculateAge("2003-08-12", onDate)).toBe(23);
  });

  it("uses the Asia/Jakarta business date for the boundary", () => {
    // 2026-12-16 18:30 UTC is already 2026-12-17 01:30 in Jakarta (UTC+7).
    const lateUtc = new Date("2026-12-16T18:30:00.000Z");
    expect(businessDateString(lateUtc)).toBe("2026-12-17");
    expect(calculateAge("2008-12-17", lateUtc)).toBe(18);
    expect(calculateAge("2008-12-17", new Date("2026-12-16T16:00:00.000Z"))).toBe(17);
  });

  it("flags minors below 18", () => {
    const onDate = new Date("2026-12-16T05:00:00.000Z");
    expect(isMinor("2010-04-12", onDate)).toBe(true);
    expect(isMinor("2008-12-17", onDate)).toBe(true);
    expect(isMinor("2008-12-16", onDate)).toBe(false);
    expect(isMinor("2003-08-12", onDate)).toBe(false);
  });

  it("rejects malformed dates of birth", () => {
    expect(() => calculateAge("12-04-2010", new Date("2026-12-16T05:00:00.000Z"))).toThrow();
  });
});
