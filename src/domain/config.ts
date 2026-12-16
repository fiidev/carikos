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

// Search ranking (docs/06-search-spec.md section 7).
export const SEARCH_SOFT_WEIGHTS = {
  NO_CURFEW: 30,
  OWNER_NOT_ON_SITE: 30,
  SPACIOUS_ROOM: 20,
  GUEST_FRIENDLY: 10,
  NEAR_PLACE: 10,
  QUIET_AREA: 10,
} as const;

// ASSUMPTION: no size threshold is fixed in the docs; 9 m2 is a transparent demo default.
export const SPACIOUS_ROOM_MIN_M2 = 9;

export const SEARCH_MAX_QUERY_LENGTH = 500;
export const SEARCH_DEFAULT_PAGE_SIZE = 12;
export const SEARCH_MAX_PAGE_SIZE = 24;

// Demo clock panel bounds: one call may advance at most 30 days.
export const DEMO_CLOCK_MAX_ADVANCE_MINUTES = 60 * 24 * 30;

// Demo minimum age for guardian consent (docs/05-business-rules.md section 8).
export const ADULT_AGE_YEARS = 18;
