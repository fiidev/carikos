import { ADULT_AGE_YEARS } from "./config.ts";

const JAKARTA_TIME_ZONE = "Asia/Jakarta";

/** Returns YYYY-MM-DD for the instant in the business timezone (Asia/Jakarta). */
export function businessDateString(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: JAKARTA_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Whole years between a date of birth (YYYY-MM-DD) and the business date of `onDate`. */
export function calculateAge(dateOfBirth: string, onDate: Date): number {
  const birthMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateOfBirth);
  if (!birthMatch) {
    throw new Error("Tanggal lahir tidak valid.");
  }
  const birthYear = Number(birthMatch[1]);
  const birthMonth = Number(birthMatch[2]);
  const birthDay = Number(birthMatch[3]);
  const today = businessDateString(onDate);
  const [todayYear, todayMonth, todayDay] = today.split("-").map(Number);
  let age = todayYear - birthYear;
  if (todayMonth < birthMonth || (todayMonth === birthMonth && todayDay < birthDay)) {
    age -= 1;
  }
  return age;
}

export function isMinor(dateOfBirth: string, onDate: Date, adultAge = ADULT_AGE_YEARS): boolean {
  return calculateAge(dateOfBirth, onDate) < adultAge;
}
