import { describe, expect, it } from "vitest";
import { canDebitHeld, computeBookingTotals, heldBalance, isIntegerRupiah } from "./money.ts";

describe("money (integer rupiah, docs/05-business-rules.md section 3)", () => {
  it("rejects non-integer or negative amounts", () => {
    expect(isIntegerRupiah(0)).toBe(true);
    expect(isIntegerRupiah(1_500_000)).toBe(true);
    expect(isIntegerRupiah(1.5)).toBe(false);
    expect(isIntegerRupiah(-1)).toBe(false);
    expect(isIntegerRupiah(Number.NaN)).toBe(false);
    expect(isIntegerRupiah(Number.MAX_SAFE_INTEGER + 1)).toBe(false);
  });

  it("computes booking totals explicitly for multi-month durations", () => {
    const result = computeBookingTotals({
      monthlyPrice: 1_150_000,
      durationMonths: 3,
      depositAmount: 500_000,
    });
    expect(result).toEqual({
      ok: true,
      rentAmount: 3_450_000,
      depositAmount: 500_000,
      serviceFee: 0,
      totalAmount: 3_950_000,
    });
  });

  it("rejects invalid durations, prices, and deposits", () => {
    expect(
      computeBookingTotals({ monthlyPrice: 0, durationMonths: 1, depositAmount: 0 }).ok,
    ).toBe(false);
    expect(
      computeBookingTotals({ monthlyPrice: 1_000_000, durationMonths: 0, depositAmount: 0 }).ok,
    ).toBe(false);
    expect(
      computeBookingTotals({ monthlyPrice: 1_000_000, durationMonths: 25, depositAmount: 0 }).ok,
    ).toBe(false);
    expect(
      computeBookingTotals({ monthlyPrice: 1_000_000.5, durationMonths: 1, depositAmount: 0 }).ok,
    ).toBe(false);
    expect(
      computeBookingTotals({ monthlyPrice: 1_000_000, durationMonths: 1, depositAmount: -1 }).ok,
    ).toBe(false);
  });

  it("rejects totals that overflow safe integers", () => {
    const result = computeBookingTotals({
      monthlyPrice: Number.MAX_SAFE_INTEGER - 1,
      durationMonths: 2,
      depositAmount: 0,
    });
    expect(result.ok).toBe(false);
  });

  it("computes held balance from HOLD/RELEASE/REFUND/ADJUSTMENT entries", () => {
    expect(
      heldBalance([
        { type: "HOLD", amount: 1_650_000, direction: "IN" },
        { type: "ADJUSTMENT", amount: 50_000, direction: "IN" },
        { type: "REFUND", amount: 1_650_000, direction: "OUT" },
      ]),
    ).toBe(50_000);
    expect(heldBalance([])).toBe(0);
    expect(() => heldBalance([{ type: "HOLD", amount: 10.5, direction: "IN" }])).toThrow();
  });

  it("never allows debits greater than held balance", () => {
    expect(canDebitHeld(1_650_000, 1_650_000)).toBe(true);
    expect(canDebitHeld(1_650_000, 1_650_001)).toBe(false);
    expect(canDebitHeld(0, 1)).toBe(false);
    expect(canDebitHeld(1_000_000, 0)).toBe(false);
  });
});
