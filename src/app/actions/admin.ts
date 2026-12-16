"use server";

import { redirect } from "next/navigation";
import { formString, redirectTarget, urlWithResult } from "@/lib/action-utils";
import { ok } from "@/lib/errors/result";
import { demoClock } from "@/server/clock";
import { markAllNotificationsRead } from "@/server/repositories/bookings";
import { getActiveActor } from "@/server/session";
import { advanceDemoClock } from "@/server/services/clock";
import { runDueJobs } from "@/server/services/jobs";
import { fail } from "@/lib/errors/result";

export async function advanceClockAction(formData: FormData): Promise<void> {
  const target = redirectTarget(formData, "/admin");
  const actor = await getActiveActor();
  if (!actor) {
    redirect(`/demo?next=${encodeURIComponent(target)}`);
  }
  const result = await advanceDemoClock(actor, {
    minutes: formString(formData, "minutes"),
    idempotencyKey: formString(formData, "idempotencyKey"),
  });
  if (result.ok) {
    redirect(
      urlWithResult(target, result, result.data.changed ? "CLOCK_ADVANCED" : "CLOCK_REPLAYED"),
    );
  }
  redirect(urlWithResult(target, result));
}

export async function runJobsAction(formData: FormData): Promise<void> {
  const target = redirectTarget(formData, "/admin");
  const actor = await getActiveActor();
  if (!actor) {
    redirect(`/demo?next=${encodeURIComponent(target)}`);
  }
  if (actor.role !== "ADMIN") {
    redirect(urlWithResult(target, fail("FORBIDDEN", "Hanya admin yang dapat menjalankan job.")));
  }
  const summary = await runDueJobs();
  const total =
    summary.guardianExpired +
    summary.ownerExpired +
    summary.paymentExpired +
    summary.surveysRescheduled +
    summary.autoReleased +
    summary.fallbackWarned +
    summary.fallbackReleased;
  redirect(urlWithResult(target, ok(summary), total > 0 ? "JOBS_RUN" : "JOBS_NONE"));
}

export async function markNotificationsReadAction(formData: FormData): Promise<void> {
  const target = redirectTarget(formData, "/profile");
  const actor = await getActiveActor();
  if (!actor) {
    redirect(`/demo?next=${encodeURIComponent(target)}`);
  }
  const now = await demoClock.now();
  await markAllNotificationsRead(actor.id, now);
  redirect(urlWithResult(target, ok({ read: true }), "NOTIFICATIONS_READ"));
}
