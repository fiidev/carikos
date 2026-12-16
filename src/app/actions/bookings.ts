"use server";

import { redirect } from "next/navigation";
import { formString, redirectTarget, urlWithResult } from "@/lib/action-utils";
import { getActiveActor } from "@/server/session";
import {
  cancelBooking,
  checkIn,
  createBooking,
  openDispute,
  resolveDispute,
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

export async function createBookingAction(formData: FormData): Promise<void> {
  const target = redirectTarget(formData, "/search");
  const actor = await getActiveActor();
  if (!actor) {
    redirect(`/demo?next=${encodeURIComponent(target)}`);
  }
  const result = await createBooking(actor, {
    idempotencyKey: formString(formData, "idempotencyKey"),
    roomId: formString(formData, "roomId"),
    startDate: formString(formData, "startDate"),
    durationMonths: formString(formData, "durationMonths"),
    guardianName: formString(formData, "guardianName"),
    guardianContact: formString(formData, "guardianContact"),
  });
  if (result.ok) {
    redirect(urlWithResult(`/booking/${result.data.bookingId}`, result, "BOOKING_CREATED"));
  }
  redirect(urlWithResult(target, result));
}

export async function respondBookingAction(formData: FormData): Promise<void> {
  const bookingId = formString(formData, "bookingId");
  const target = redirectTarget(formData, `/owner/bookings/${bookingId}`);
  const actor = await getActiveActor();
  if (!actor) {
    redirect(`/demo?next=${encodeURIComponent(target)}`);
  }
  const decision = formString(formData, "decision");
  const result = await respondToBooking(actor, {
    bookingId,
    decision,
    reason: formString(formData, "reason"),
    idempotencyKey: formString(formData, "idempotencyKey"),
  });
  if (result.ok) {
    redirect(urlWithResult(target, result, decision === "ACCEPT" ? "BOOKING_ACCEPTED" : "BOOKING_REJECTED"));
  }
  redirect(urlWithResult(target, result));
}

export async function payBookingAction(formData: FormData): Promise<void> {
  const bookingId = formString(formData, "bookingId");
  const target = redirectTarget(formData, `/booking/${bookingId}`);
  const actor = await getActiveActor();
  if (!actor) {
    redirect(`/demo?next=${encodeURIComponent(target)}`);
  }
  const outcome = formString(formData, "outcome");
  const result = await simulatePayment(actor, {
    bookingId,
    method: formString(formData, "method"),
    outcome,
    idempotencyKey: formString(formData, "idempotencyKey"),
  });
  if (result.ok) {
    redirect(urlWithResult(target, result, outcome === "SUCCESS" ? "PAYMENT_SUCCESS" : "PAYMENT_FAILED"));
  }
  redirect(urlWithResult(target, result));
}

export async function choosePathAction(formData: FormData): Promise<void> {
  const bookingId = formString(formData, "bookingId");
  const target = redirectTarget(formData, `/booking/${bookingId}`);
  const actor = await getActiveActor();
  if (!actor) {
    redirect(`/demo?next=${encodeURIComponent(target)}`);
  }
  const path = formString(formData, "path");
  const result = await chooseBookingPath(actor, {
    bookingId,
    path,
    proposedAt: formString(formData, "proposedAt"),
    idempotencyKey: formString(formData, "idempotencyKey"),
  });
  if (result.ok) {
    redirect(urlWithResult(target, result, path === "SURVEY" ? "SURVEY_REQUESTED" : "PATH_SELECTED"));
  }
  redirect(urlWithResult(target, result));
}

export async function cancelBookingAction(formData: FormData): Promise<void> {
  const bookingId = formString(formData, "bookingId");
  const target = redirectTarget(formData, `/booking/${bookingId}`);
  const actor = await getActiveActor();
  if (!actor) {
    redirect(`/demo?next=${encodeURIComponent(target)}`);
  }
  const result = await cancelBooking(actor, {
    bookingId,
    idempotencyKey: formString(formData, "idempotencyKey"),
  });
  redirect(urlWithResult(target, result, "BOOKING_CANCELLED"));
}

export async function checkInAction(formData: FormData): Promise<void> {
  const bookingId = formString(formData, "bookingId");
  const target = redirectTarget(formData, `/booking/${bookingId}`);
  const actor = await getActiveActor();
  if (!actor) {
    redirect(`/demo?next=${encodeURIComponent(target)}`);
  }
  const result = await checkIn(actor, {
    bookingId,
    idempotencyKey: formString(formData, "idempotencyKey"),
  });
  redirect(urlWithResult(target, result, "CHECKED_IN"));
}

export async function respondSurveyAction(formData: FormData): Promise<void> {
  const bookingId = formString(formData, "bookingId");
  const target = redirectTarget(formData, `/owner/bookings/${bookingId}`);
  const actor = await getActiveActor();
  if (!actor) {
    redirect(`/demo?next=${encodeURIComponent(target)}`);
  }
  const result = await respondToSurvey(actor, {
    surveyId: formString(formData, "surveyId"),
    decision: formString(formData, "decision"),
    alternativeAt: formString(formData, "alternativeAt"),
    idempotencyKey: formString(formData, "idempotencyKey"),
  });
  redirect(urlWithResult(target, result, "SURVEY_RESPONDED"));
}

export async function verifySurveyAction(formData: FormData): Promise<void> {
  const bookingId = formString(formData, "bookingId");
  const target = redirectTarget(formData, `/owner/bookings/${bookingId}`);
  const actor = await getActiveActor();
  if (!actor) {
    redirect(`/demo?next=${encodeURIComponent(target)}`);
  }
  const result = await verifySurveyAttendance(actor, {
    surveyId: formString(formData, "surveyId"),
    code: formString(formData, "code"),
    idempotencyKey: formString(formData, "idempotencyKey"),
  });
  redirect(urlWithResult(target, result, "SURVEY_VERIFIED"));
}

export async function decideSuitabilityAction(formData: FormData): Promise<void> {
  const bookingId = formString(formData, "bookingId");
  const target = redirectTarget(formData, `/booking/${bookingId}`);
  const actor = await getActiveActor();
  if (!actor) {
    redirect(`/demo?next=${encodeURIComponent(target)}`);
  }
  const result = await decideSurveySuitability(actor, {
    bookingId,
    decision: formString(formData, "decision"),
    note: formString(formData, "note"),
    idempotencyKey: formString(formData, "idempotencyKey"),
  });
  redirect(urlWithResult(target, result, "SURVEY_DECIDED"));
}

export async function reportNoShowAction(formData: FormData): Promise<void> {
  const target = redirectTarget(formData, "/");
  const actor = await getActiveActor();
  if (!actor) {
    redirect(`/demo?next=${encodeURIComponent(target)}`);
  }
  const result = await reportSurveyNoShow(actor, {
    surveyId: formString(formData, "surveyId"),
    idempotencyKey: formString(formData, "idempotencyKey"),
  });
  redirect(urlWithResult(target, result, "NO_SHOW_REPORTED"));
}

export async function openDisputeAction(formData: FormData): Promise<void> {
  const target = redirectTarget(formData, "/");
  const actor = await getActiveActor();
  if (!actor) {
    redirect(`/demo?next=${encodeURIComponent(target)}`);
  }
  const result = await openDispute(actor, {
    bookingId: formString(formData, "bookingId"),
    idempotencyKey: formString(formData, "idempotencyKey"),
    category: formString(formData, "category"),
    description: formString(formData, "description"),
  });
  redirect(urlWithResult(target, result, "DISPUTE_OPENED"));
}

export async function resolveDisputeAction(formData: FormData): Promise<void> {
  const target = redirectTarget(formData, "/admin/disputes");
  const actor = await getActiveActor();
  if (!actor) {
    redirect(`/demo?next=${encodeURIComponent(target)}`);
  }
  const result = await resolveDispute(actor, {
    disputeId: formString(formData, "disputeId"),
    decision: formString(formData, "decision"),
    resolutionNote: formString(formData, "resolutionNote"),
    idempotencyKey: formString(formData, "idempotencyKey"),
  });
  redirect(urlWithResult(target, result, "DISPUTE_RESOLVED"));
}

export async function decideGuardianConsentAction(formData: FormData): Promise<void> {
  const target = redirectTarget(formData, "/guardian");
  const actor = await getActiveActor();
  if (!actor) {
    redirect(`/demo?next=${encodeURIComponent(target)}`);
  }
  const result = await decideGuardianConsent(actor, {
    consentId: formString(formData, "consentId"),
    decision: formString(formData, "decision"),
    idempotencyKey: formString(formData, "idempotencyKey"),
  });
  redirect(urlWithResult(target, result, "GUARDIAN_DECIDED"));
}
