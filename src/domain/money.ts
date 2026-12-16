import { PLATFORM_FEE_IDR } from "./config.ts";

export type MoneyEntry = {
  type: "HOLD" | "RELEASE" | "REFUND" | "ADJUSTMENT";
  amount: number;
  direction: "IN" | "OUT";
};

export function isIntegerRupiah(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

export function heldBalance(entries: readonly MoneyEntry[]): number {
  let balance = 0;
  for (const entry of entries) {
    if (!isIntegerRupiah(entry.amount)) {
      throw new Error("Nominal ledger harus integer rupiah non-negatif.");
    }
    balance += entry.direction === "IN" ? entry.amount : -entry.amount;
  }
  return balance;
}

export function computeBookingTotals(input: {
  monthlyPrice: number;
  durationMonths: number;
  depositAmount: number;
  serviceFee?: number;
}): { ok: true; rentAmount: number; depositAmount: number; serviceFee: number; totalAmount: number } | { ok: false; message: string } {
  const { monthlyPrice, durationMonths, depositAmount } = input;
  const serviceFee = input.serviceFee ?? PLATFORM_FEE_IDR;
  if (
    !isIntegerRupiah(monthlyPrice) ||
    monthlyPrice <= 0 ||
    !Number.isInteger(durationMonths) ||
    durationMonths < 1 ||
    durationMonths > 24 ||
    !isIntegerRupiah(depositAmount) ||
    !isIntegerRupiah(serviceFee)
  ) {
    return { ok: false, message: "Harga, durasi, atau deposit tidak valid." };
  }
  const rentAmount = monthlyPrice * durationMonths;
  const totalAmount = rentAmount + depositAmount + serviceFee;
  if (!Number.isSafeInteger(rentAmount) || !Number.isSafeInteger(totalAmount)) {
    return { ok: false, message: "Total nominal melebihi batas aman." };
  }
  return { ok: true, rentAmount, depositAmount, serviceFee, totalAmount };
}

export function canDebitHeld(held: number, amount: number): boolean {
  return isIntegerRupiah(held) && isIntegerRupiah(amount) && amount > 0 && amount <= held;
}
