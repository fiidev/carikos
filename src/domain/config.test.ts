import { describe, expect, it } from "vitest";
import {
  AUTO_RELEASE_FALLBACK_DAYS,
  DIRECT_POST_CHECKIN_REFUND_HOURS,
  GUARDIAN_CONSENT_HOURS,
  OWNER_RESPONSE_HOURS,
  PAYMENT_EXPIRY_MINUTES,
  PLATFORM_FEE_IDR,
  RELEASE_AFTER_CHECKIN_HOURS,
  SURVEY_CODE_VALID_MINUTES,
  SURVEY_CONFIRMATION_HOURS,
} from "./config";

describe("demo configuration defaults (docs/05-business-rules.md)", () => {
  it.each([
    ["OWNER_RESPONSE_HOURS", OWNER_RESPONSE_HOURS, 24],
    ["PAYMENT_EXPIRY_MINUTES", PAYMENT_EXPIRY_MINUTES, 30],
    ["GUARDIAN_CONSENT_HOURS", GUARDIAN_CONSENT_HOURS, 24],
    ["SURVEY_CONFIRMATION_HOURS", SURVEY_CONFIRMATION_HOURS, 24],
    ["SURVEY_CODE_VALID_MINUTES", SURVEY_CODE_VALID_MINUTES, 30],
    ["DIRECT_POST_CHECKIN_REFUND_HOURS", DIRECT_POST_CHECKIN_REFUND_HOURS, 24],
    ["RELEASE_AFTER_CHECKIN_HOURS", RELEASE_AFTER_CHECKIN_HOURS, 24],
    ["AUTO_RELEASE_FALLBACK_DAYS", AUTO_RELEASE_FALLBACK_DAYS, 7],
    ["PLATFORM_FEE_IDR", PLATFORM_FEE_IDR, 0],
  ])("%s is the documented demo default", (_name, actual, expected) => {
    expect(actual).toBe(expected);
  });

  it("keeps every money configuration value an integer", () => {
    expect(Number.isInteger(PLATFORM_FEE_IDR)).toBe(true);
  });
});
