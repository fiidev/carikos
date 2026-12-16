// Central demo configuration. Values mirror docs/05-business-rules.md.
export const OWNER_RESPONSE_HOURS = 24;
export const PAYMENT_EXPIRY_MINUTES = 30;
export const GUARDIAN_CONSENT_HOURS = 24;
export const SURVEY_CONFIRMATION_HOURS = 24;
export const SURVEY_CODE_VALID_MINUTES = 30;
export const DIRECT_POST_CHECKIN_REFUND_HOURS = 24;
export const RELEASE_AFTER_CHECKIN_HOURS = 24;
export const AUTO_RELEASE_FALLBACK_DAYS = 7;

// Platform commission is not decided for production; demo default is zero.
export const PLATFORM_FEE_IDR = 0;

// Demo persona cookie lifetime (display-only session selector, not auth).
export const DEMO_PERSONA_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;
