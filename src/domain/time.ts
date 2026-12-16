// Time-zone helpers for the demo business timezone (Asia/Jakarta, UTC+7, no DST).
// Pure functions only: they operate on supplied Date values or date strings.

export const BUSINESS_TIME_ZONE = "Asia/Jakarta";
const JAKARTA_OFFSET = "+07:00";

export function businessDateString(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BUSINESS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Parses YYYY-MM-DD as the start of that business day in Asia/Jakarta. */
export function startOfBusinessDay(dateOnly: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOnly)) {
    throw new Error("Tanggal harus berformat YYYY-MM-DD.");
  }
  return new Date(`${dateOnly}T00:00:00${JAKARTA_OFFSET}`);
}

/** Adds whole days to a YYYY-MM-DD date string using UTC arithmetic (no DST in Jakarta). */
export function addDaysToDateString(dateOnly: string, days: number): string {
  const [year, month, day] = dateOnly.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return shifted.toISOString().slice(0, 10);
}

/** Adds calendar months to a YYYY-MM-DD date string; day overflow rolls forward (UTC arithmetic). */
export function addMonthsToDateString(dateOnly: string, months: number): string {
  const [year, month, day] = dateOnly.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1 + months, day));
  return shifted.toISOString().slice(0, 10);
}

/** Parses a datetime-local value (YYYY-MM-DDTHH:mm[:ss]) as Asia/Jakarta wall time. */
export function parseJakartaLocalDateTime(value: string): Date | null {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim());
  if (!match) {
    return null;
  }
  const parsed = new Date(`${match[1]}T${match[2]}:${match[3]}:${match[4] ?? "00"}${JAKARTA_OFFSET}`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** Formats an instant as a datetime-local input value in Asia/Jakarta. */
export function toJakartaLocalInput(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BUSINESS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

export function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

export function addHours(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * 3_600_000);
}

export function isBefore(a: Date, b: Date): boolean {
  return a.getTime() < b.getTime();
}

export function isAfter(a: Date, b: Date): boolean {
  return a.getTime() > b.getTime();
}
