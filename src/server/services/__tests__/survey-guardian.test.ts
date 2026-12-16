import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/server/db";
import {
  bookings,
  disputes,
  escrowEntries,
  guardianConsents,
  surveys,
} from "@/server/db/schema";
import { heldBalance } from "@/domain/money";
import {
  createBooking,
  respondToBooking,
  simulatePayment,
} from "@/server/services/bookings";
import {
  chooseBookingPath,
  decideSurveySuitability,
  reportSurveyNoShow,
  respondToSurvey,
  verifySurveyAttendance,
} from "@/server/services/surveys";
import { decideGuardianConsent } from "@/server/services/guardian";
import { runDueJobs } from "@/server/services/jobs";
import {
  GUARDIAN,
  OTHER_OWNER,
  OWNER,
  PERSONA,
  ROOM,
  TENANT,
  TEST_NOW,
  expectError,
  expectOk,
  key,
  setDemoClock,
  setupTestDatabase,
  type TestDb,
} from "@/test-utils/db";

let testDb: TestDb | null = null;

beforeAll(async () => {
  testDb = await setupTestDatabase();
});

afterAll(async () => {
  await testDb?.cleanup();
});

beforeEach(async () => {
  if (!testDb) return;
  await setDemoClock(TEST_NOW);
});

async function confirmedBooking(roomId: string, startDate: string) {
  const created = expectOk(
    await createBooking(TENANT, {
      idempotencyKey: key("create"),
      roomId,
      startDate,
      durationMonths: 1,
    }),
  );
  expectOk(
    await respondToBooking(OWNER, {
      bookingId: created.bookingId,
      decision: "ACCEPT",
      idempotencyKey: key("accept"),
    }),
  );
  expectOk(
    await simulatePayment(TENANT, {
      bookingId: created.bookingId,
      method: "VA",
      outcome: "SUCCESS",
      idempotencyKey: key("pay"),
    }),
  );
  return created.bookingId;
}

async function loadSurvey(bookingId: string) {
  const rows = await getDb().select().from(surveys).where(eq(surveys.bookingId, bookingId));
  return rows[0];
}

describe("survey lifecycle (PostgreSQL)", () => {
  it("reject -> reschedule -> accept -> verify in window -> suitable", async () => {
    if (!testDb) return;
    const bookingId = await confirmedBooking(ROOM.kos01RoomA01, "2027-01-10");

    const requested = expectOk(
      await chooseBookingPath(TENANT, {
        bookingId,
        path: "SURVEY",
        proposedAt: "2026-12-17T10:00",
        idempotencyKey: key("survey-request"),
      }),
    );
    expect(requested.status).toBe("CONFIRMED");
    expect(requested.surveyId).toBeTruthy();
    const surveyId = requested.surveyId as string;
    let survey = await loadSurvey(bookingId);
    expect(survey.status).toBe("REQUESTED");
    expect(survey.attendanceCode).toMatch(/^\d{6}$/);

    // Other owner cannot respond to this survey.
    expectError(
      await respondToSurvey(OTHER_OWNER, {
        surveyId,
        decision: "ACCEPT",
        idempotencyKey: key("other-owner-survey"),
      }),
      "FORBIDDEN",
    );

    // Owner rejects with an alternative suggestion: tenant must re-propose.
    const rejected = expectOk(
      await respondToSurvey(OWNER, {
        surveyId,
        decision: "REJECT",
        alternativeAt: "2026-12-18T10:00",
        idempotencyKey: key("survey-reject"),
      }),
    );
    expect(rejected.status).toBe("RESCHEDULE_REQUIRED");
    survey = await loadSurvey(bookingId);
    expect(survey.status).toBe("RESCHEDULE_REQUIRED");
    expect(survey.alternativeAt?.toISOString()).toBe("2026-12-18T03:00:00.000Z");
    expect(survey.proposedAt.toISOString()).toBe("2026-12-17T03:00:00.000Z");
    const [bookingAfterReject] = await getDb().select().from(bookings).where(eq(bookings.id, bookingId));
    expect(bookingAfterReject.status).toBe("CONFIRMED");

    // DIRECT path is blocked while a survey needs a new slot? It is allowed only
    // when no active survey; RESCHEDULE_REQUIRED counts as inactive, so tenant may re-propose.
    const reProposed = expectOk(
      await chooseBookingPath(TENANT, {
        bookingId,
        path: "SURVEY",
        proposedAt: "2026-12-19T10:00",
        idempotencyKey: key("survey-repropose"),
      }),
    );
    expect(reProposed.surveyId).toBe(surveyId);
    survey = await loadSurvey(bookingId);
    expect(survey.status).toBe("REQUESTED");
    expect(survey.proposedAt.toISOString()).toBe("2026-12-19T03:00:00.000Z");
    expect(survey.alternativeAt).toBeNull();

    const accepted = expectOk(
      await respondToSurvey(OWNER, {
        surveyId,
        decision: "ACCEPT",
        idempotencyKey: key("survey-accept"),
      }),
    );
    expect(accepted.status).toBe("SCHEDULED");
    survey = await loadSurvey(bookingId);
    const code = survey.attendanceCode;

    // Too early to verify.
    expectError(
      await verifySurveyAttendance(OWNER, {
        surveyId,
        code,
        idempotencyKey: key("verify-early"),
      }),
      "TOO_EARLY",
    );

    // Move to 10:05 WIB on survey day.
    await setDemoClock("2026-12-19T03:05:00.000Z");
    expectError(
      await verifySurveyAttendance(OWNER, {
        surveyId,
        code: code === "000000" ? "111111" : "000000",
        idempotencyKey: key("verify-wrong"),
      }),
      "VALIDATION_ERROR",
    );
    const verified = expectOk(
      await verifySurveyAttendance(OWNER, {
        surveyId,
        code,
        idempotencyKey: key("verify-ok"),
      }),
    );
    expect(verified.status).toBe("ATTENDED");
    // One-time code: second verification fails.
    expectError(
      await verifySurveyAttendance(OWNER, {
        surveyId,
        code,
        idempotencyKey: key("verify-twice"),
      }),
      "INVALID_OPERATION",
    );

    const suitable = expectOk(
      await decideSurveySuitability(TENANT, {
        bookingId,
        decision: "SUITABLE",
        note: "Kamar sesuai dengan deskripsi.",
        idempotencyKey: key("suitable"),
      }),
    );
    expect(suitable.status).toBe("WAITING_MOVE_IN");
    survey = await loadSurvey(bookingId);
    expect(survey.tenantDecision).toBe("SUITABLE");
    expect(survey.status).toBe("ATTENDED");

    // Confirming again is an invalid transition.
    expectError(
      await decideSurveySuitability(TENANT, {
        bookingId,
        decision: "NOT_SUITABLE",
        note: "Berubah pikiran setelah menyatakan cocok.",
        idempotencyKey: key("suitable-again"),
      }),
      "INVALID_TRANSITION",
    );
  });

  it("NOT_SUITABLE after attended survey opens a dispute and keeps funds held", async () => {
    if (!testDb) return;
    const bookingId = await confirmedBooking(ROOM.kos01RoomA02, "2027-03-10");
    const requested = expectOk(
      await chooseBookingPath(TENANT, {
        bookingId,
        path: "SURVEY",
        proposedAt: "2026-12-20T09:00",
        idempotencyKey: key("survey-req-2"),
      }),
    );
    const surveyId = requested.surveyId as string;
    expectOk(
      await respondToSurvey(OWNER, {
        surveyId,
        decision: "ACCEPT",
        idempotencyKey: key("survey-acc-2"),
      }),
    );
    const survey = await loadSurvey(bookingId);
    await setDemoClock("2026-12-20T02:10:00.000Z");
    expectOk(
      await verifySurveyAttendance(OWNER, {
        surveyId,
        code: survey.attendanceCode,
        idempotencyKey: key("verify-2"),
      }),
    );
    const decision = expectOk(
      await decideSurveySuitability(TENANT, {
        bookingId,
        decision: "NOT_SUITABLE",
        note: "Kamar mandi dalam ternyata rusak dan tidak sesuai iklan.",
        idempotencyKey: key("not-suitable"),
      }),
    );
    expect(decision.status).toBe("DISPUTED");
    const disputeRows = await getDb().select().from(disputes).where(eq(disputes.bookingId, bookingId));
    expect(disputeRows).toHaveLength(1);
    expect(disputeRows[0].status).toBe("OPEN");
    expect(disputeRows[0].category).toBe("LISTING_MISMATCH");
    const ledger = await getDb().select().from(escrowEntries).where(eq(escrowEntries.bookingId, bookingId));
    expect(heldBalance(ledger)).toBe(1_200_000);
  });

  it("reports owner no-show only after the code window, then allows a fresh slot with a new code", async () => {
    if (!testDb) return;
    const bookingId = await confirmedBooking(ROOM.kos03RoomC01, "2027-05-10");
    const requested = expectOk(
      await chooseBookingPath(TENANT, {
        bookingId,
        path: "SURVEY",
        proposedAt: "2026-12-21T10:00",
        idempotencyKey: key("survey-req-3"),
      }),
    );
    const surveyId = requested.surveyId as string;
    expectOk(
      await respondToSurvey(OWNER, {
        surveyId,
        decision: "ACCEPT",
        idempotencyKey: key("survey-acc-3"),
      }),
    );
    const firstCode = (await loadSurvey(bookingId)).attendanceCode;

    // 10:30 WIB is the end of the window; one second after is allowed.
    await setDemoClock("2026-12-21T03:30:00.000Z");
    expectError(
      await reportSurveyNoShow(TENANT, { surveyId, idempotencyKey: key("noshow-early") }),
      "TOO_EARLY",
    );
    await setDemoClock("2026-12-21T03:30:01.000Z");
    const reportKey = key("noshow");
    const reported = expectOk(await reportSurveyNoShow(TENANT, { surveyId, idempotencyKey: reportKey }));
    expect(reported.status).toBe("OWNER_NO_SHOW");
    const replay = expectOk(await reportSurveyNoShow(TENANT, { surveyId, idempotencyKey: reportKey }));
    expect(replay.status).toBe("OWNER_NO_SHOW");

    // Tenant may propose a fresh slot; the code is regenerated.
    expectOk(
      await chooseBookingPath(TENANT, {
        bookingId,
        path: "SURVEY",
        proposedAt: "2026-12-22T10:00",
        idempotencyKey: key("survey-repropose-3"),
      }),
    );
    const rescheduled = await loadSurvey(bookingId);
    expect(rescheduled.status).toBe("REQUESTED");
    expect(rescheduled.proposedAt.toISOString()).toBe("2026-12-22T03:00:00.000Z");
    expect(rescheduled.attendanceCode).not.toBe(firstCode);
  });

  it("survey confirmation SLA moves REQUESTED -> RESCHEDULE_REQUIRED via due job", async () => {
    if (!testDb) return;
    const bookingId = await confirmedBooking(ROOM.kos01RoomA01, "2027-07-10");
    const requested = expectOk(
      await chooseBookingPath(TENANT, {
        bookingId,
        path: "SURVEY",
        proposedAt: "2026-12-23T10:00",
        idempotencyKey: key("survey-req-4"),
      }),
    );
    expect(requested.surveyId).toBeTruthy();
    const summary = await runDueJobs(new Date("2026-12-17T04:00:00.000Z"));
    expect(summary.surveysRescheduled).toBeGreaterThanOrEqual(1);
    const survey = await loadSurvey(bookingId);
    expect(survey.status).toBe("RESCHEDULE_REQUIRED");
    const [booking] = await getDb().select().from(bookings).where(eq(bookings.id, bookingId));
    expect(booking.status).toBe("CONFIRMED");
  });
});

describe("guardian consent flow (PostgreSQL)", () => {
  const minor = { id: PERSONA.minorTenant, role: "TENANT" };
  const strangerGuardian = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", role: "GUARDIAN" };

  async function minorBooking(roomId: string, startDate: string) {
    const created = expectOk(
      await createBooking(minor, {
        idempotencyKey: key("minor-create"),
        roomId,
        startDate,
        durationMonths: 1,
        guardianName: "Wali Demo",
        guardianContact: "08xx demo",
      }),
    );
    expect(created.status).toBe("PENDING_GUARDIAN");
    const consents = await getDb()
      .select()
      .from(guardianConsents)
      .where(eq(guardianConsents.bookingId, created.bookingId));
    expect(consents).toHaveLength(1);
    expect(consents[0].status).toBe("PENDING");
    expect(consents[0].guardianUserId).toBe(GUARDIAN.id);
    return { bookingId: created.bookingId, consentId: consents[0].id };
  }

  it("approves a minor booking into PENDING_OWNER and rejects another into CANCELLED", async () => {
    if (!testDb) return;
    const first = await minorBooking(ROOM.kos01RoomA02, "2027-02-01");
    // Owner cannot act while waiting for guardian.
    expectError(
      await respondToBooking(OWNER, {
        bookingId: first.bookingId,
        decision: "ACCEPT",
        idempotencyKey: key("owner-too-early"),
      }),
      "INVALID_TRANSITION",
    );
    // A different guardian cannot decide.
    expectError(
      await decideGuardianConsent(strangerGuardian, {
        consentId: first.consentId,
        decision: "APPROVE",
        idempotencyKey: key("stranger-guardian"),
      }),
      "FORBIDDEN",
    );
    // Non-guardian role is rejected before ownership lookup.
    expectError(
      await decideGuardianConsent(TENANT, {
        consentId: first.consentId,
        decision: "APPROVE",
        idempotencyKey: key("tenant-as-guardian"),
      }),
      "FORBIDDEN",
    );

    const approveKey = key("guardian-approve");
    const approved = expectOk(
      await decideGuardianConsent(GUARDIAN, {
        consentId: first.consentId,
        decision: "APPROVE",
        idempotencyKey: approveKey,
      }),
    );
    expect(approved.bookingStatus).toBe("PENDING_OWNER");
    const replay = expectOk(
      await decideGuardianConsent(GUARDIAN, {
        consentId: first.consentId,
        decision: "APPROVE",
        idempotencyKey: approveKey,
      }),
    );
    expect(replay.bookingStatus).toBe("PENDING_OWNER");
    expectError(
      await decideGuardianConsent(GUARDIAN, {
        consentId: first.consentId,
        decision: "REJECT",
        idempotencyKey: key("guardian-second"),
      }),
      "INVALID_OPERATION",
    );
    const [bookingRow] = await getDb().select().from(bookings).where(eq(bookings.id, first.bookingId));
    expect(bookingRow.ownerResponseDueAt?.toISOString()).toBe("2026-12-17T03:00:00.000Z");

    const second = await minorBooking(ROOM.kos01RoomA02, "2027-02-01");
    const rejected = expectOk(
      await decideGuardianConsent(GUARDIAN, {
        consentId: second.consentId,
        decision: "REJECT",
        idempotencyKey: key("guardian-reject"),
      }),
    );
    expect(rejected.bookingStatus).toBe("CANCELLED");
    const consentRow = await getDb()
      .select()
      .from(guardianConsents)
      .where(eq(guardianConsents.id, second.consentId));
    expect(consentRow[0].status).toBe("REJECTED");
  });

  it("expires stale guardian consents via due job and blocks late decisions", async () => {
    if (!testDb) return;
    const stale = await minorBooking(ROOM.kos01RoomA01, "2027-04-01");
    const summary = await runDueJobs(new Date("2026-12-17T03:00:01.000Z"));
    expect(summary.guardianExpired).toBeGreaterThanOrEqual(1);
    const [staleBooking] = await getDb().select().from(bookings).where(eq(bookings.id, stale.bookingId));
    expect(staleBooking.status).toBe("CANCELLED");
    const consent = await getDb()
      .select()
      .from(guardianConsents)
      .where(eq(guardianConsents.id, stale.consentId));
    expect(consent[0].status).toBe("EXPIRED");

    const late = await minorBooking(ROOM.kos03RoomC01, "2027-04-01");
    await setDemoClock("2026-12-18T03:00:00.000Z");
    expectError(
      await decideGuardianConsent(GUARDIAN, {
        consentId: late.consentId,
        decision: "APPROVE",
        idempotencyKey: key("guardian-late"),
      }),
      "DEADLINE_PASSED",
    );
  });
});
