import { randomInt } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { bookingEvents, disputes, surveys } from "@/server/db/schema";
import { addMinutes } from "@/domain/time";
import { SURVEY_CODE_VALID_MINUTES } from "@/domain/config";
import { formatDateTime } from "@/lib/format";
import {
  choosePathSchema,
  respondSurveySchema,
  suitabilitySchema,
  verifySurveySchema,
} from "@/lib/validation/marketplace";
import { z } from "zod";
import { demoClock } from "@/server/clock";
import type { ActionResult } from "@/lib/errors/result";
import type { ActorRef } from "@/server/services/actor";
import {
  applyBookingTransition,
  assertTransitionReplay,
  lockBooking,
  notify,
  notifyAdmins,
} from "@/server/services/booking-core";
import { runService, serviceError, zodFieldErrors } from "@/server/services/errors";

// Demo-only attendance code: 6 digits, stored in plaintext so the demo UI can
// display it to the tenant. Never logged; production would store a hash (Q-06).
function generateAttendanceCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export type ChoosePathResult = { bookingId: string; status: string; surveyId: string | null };

export async function chooseBookingPath(
  actor: ActorRef,
  rawInput: unknown,
): Promise<ActionResult<ChoosePathResult>> {
  return runService(async () => {
    if (actor.role !== "TENANT") {
      throw serviceError("FORBIDDEN", "Hanya pencari pemilik booking yang dapat memilih jalur.");
    }
    const parsed = choosePathSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw serviceError("VALIDATION_ERROR", "Data jalur booking belum valid.", zodFieldErrors(parsed.error.issues));
    }
    const input = parsed.data;
    const now = await demoClock.now();
    return getDb().transaction(async (tx) => {
      const { booking, listing } = await lockBooking(tx, input.bookingId);
      if (booking.tenantId !== actor.id) {
        throw serviceError("FORBIDDEN", "Booking ini bukan milik Anda.");
      }
      const surveyRows = await tx.select().from(surveys).where(eq(surveys.bookingId, booking.id)).limit(1).for("update");
      const existingSurvey = surveyRows[0] ?? null;

      if (input.path === "DIRECT") {
        const replayed = await assertTransitionReplay(tx, {
          bookingId: booking.id,
          idempotencyKey: input.idempotencyKey,
          to: "WAITING_MOVE_IN",
          actorType: "TENANT",
          actorId: actor.id,
        });
        if (replayed) {
          return { bookingId: booking.id, status: booking.status, surveyId: existingSurvey?.id ?? null };
        }
        if (booking.status !== "CONFIRMED") {
          throw serviceError("INVALID_TRANSITION", "Jalur langsung hanya dapat dipilih setelah pembayaran berhasil.");
        }
        if (
          existingSurvey &&
          (existingSurvey.status === "REQUESTED" ||
            existingSurvey.status === "SCHEDULED" ||
            existingSurvey.status === "ATTENDED")
        ) {
          throw serviceError("INVALID_OPERATION", "Survei sedang berjalan; selesaikan survei atau gunakan keputusan survei.");
        }
        await applyBookingTransition(tx, {
          booking,
          to: "WAITING_MOVE_IN",
          actor: { type: "TENANT", id: actor.id },
          reason: "Pencari memilih jalur langsung tanpa survei.",
          idempotencyKey: input.idempotencyKey,
          now,
        });
        if (listing.ownerId) {
          await notify(tx, {
            userId: listing.ownerId,
            type: "DIRECT_PATH_CHOSEN",
            title: "Pencari memilih jalur langsung",
            body: `Pencari memilih jalur langsung untuk ${listing.title} dan akan check-in pada tanggal masuk.`,
            now,
          });
        }
        return { bookingId: booking.id, status: "WAITING_MOVE_IN", surveyId: existingSurvey?.id ?? null };
      }

      // SURVEY path: booking stays CONFIRMED while the survey runs.
      if (booking.status !== "CONFIRMED") {
        throw serviceError("INVALID_TRANSITION", "Survei hanya dapat dijadwalkan saat booking berstatus terkonfirmasi.");
      }
      if (!input.proposedAt) {
        throw serviceError("VALIDATION_ERROR", "Jadwal survei wajib diisi.", {
          proposedAt: ["Jadwal survei wajib diisi."],
        });
      }
      if (input.proposedAt.getTime() <= now.getTime()) {
        throw serviceError("VALIDATION_ERROR", "Jadwal survei harus di masa depan.", {
          proposedAt: ["Jadwal survei harus di masa depan."],
        });
      }
      const codeExpiresAt = addMinutes(input.proposedAt, SURVEY_CODE_VALID_MINUTES);
      if (existingSurvey) {
        if (existingSurvey.status === "REQUESTED" && existingSurvey.proposedAt.getTime() === input.proposedAt.getTime()) {
          return { bookingId: booking.id, status: booking.status, surveyId: existingSurvey.id };
        }
        if (
          existingSurvey.status === "REQUESTED" ||
          existingSurvey.status === "SCHEDULED" ||
          existingSurvey.status === "ATTENDED"
        ) {
          throw serviceError("INVALID_OPERATION", "Survei untuk booking ini sudah aktif atau terlaksana.");
        }
        await tx
          .update(surveys)
          .set({
            status: "REQUESTED",
            proposedAt: input.proposedAt,
            alternativeAt: null,
            confirmedAt: null,
            attendanceCode: generateAttendanceCode(),
            codeExpiresAt,
            attendanceVerifiedAt: null,
            tenantDecision: "PENDING",
            tenantDecidedAt: null,
            noShowBy: null,
            updatedAt: now,
          })
          .where(eq(surveys.id, existingSurvey.id));
        if (listing.ownerId) {
          await notify(tx, {
            userId: listing.ownerId,
            type: "SURVEY_REQUESTED",
            title: "Usulan jadwal survei",
            body: `Pencari mengusulkan survei untuk ${listing.title} pada ${formatDateTime(input.proposedAt)}.`,
            now,
          });
        }
        return { bookingId: booking.id, status: booking.status, surveyId: existingSurvey.id };
      }
      const inserted = await tx
        .insert(surveys)
        .values({
          bookingId: booking.id,
          status: "REQUESTED",
          proposedAt: input.proposedAt,
          attendanceCode: generateAttendanceCode(),
          codeExpiresAt,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: surveys.id });
      const surveyId = inserted[0]?.id;
      if (!surveyId) {
        throw serviceError("INVALID_OPERATION", "Survei gagal disimpan.");
      }
      if (listing.ownerId) {
        await notify(tx, {
          userId: listing.ownerId,
          type: "SURVEY_REQUESTED",
          title: "Usulan jadwal survei",
          body: `Pencari mengusulkan survei untuk ${listing.title} pada ${formatDateTime(input.proposedAt)}.`,
          now,
        });
      }
      return { bookingId: booking.id, status: booking.status, surveyId };
    });
  });
}

export async function respondToSurvey(
  actor: ActorRef,
  rawInput: unknown,
): Promise<ActionResult<{ surveyId: string; status: string }>> {
  return runService(async () => {
    if (actor.role !== "OWNER") {
      throw serviceError("FORBIDDEN", "Hanya pemilik listing yang dapat merespons jadwal survei.");
    }
    const parsed = respondSurveySchema.safeParse(rawInput);
    if (!parsed.success) {
      throw serviceError("VALIDATION_ERROR", "Data respons survei belum valid.", zodFieldErrors(parsed.error.issues));
    }
    const input = parsed.data;
    const now = await demoClock.now();
    return getDb().transaction(async (tx) => {
      const surveyRows = await tx.select().from(surveys).where(eq(surveys.id, input.surveyId)).limit(1).for("update");
      const survey = surveyRows[0];
      if (!survey) {
        throw serviceError("NOT_FOUND", "Survei tidak ditemukan.");
      }
      const { booking, listing } = await lockBooking(tx, survey.bookingId);
      if (listing.ownerId !== actor.id) {
        throw serviceError("FORBIDDEN", "Survei ini bukan milik listing Anda.");
      }
      if (booking.status !== "CONFIRMED") {
        throw serviceError("INVALID_OPERATION", "Booking tidak lagi berada pada tahap survei.");
      }
      if (input.decision === "ACCEPT" && survey.status === "SCHEDULED") {
        return { surveyId: survey.id, status: survey.status };
      }
      if (survey.status !== "REQUESTED") {
        throw serviceError("INVALID_OPERATION", "Survei ini tidak sedang menunggu respons pemilik.");
      }
      if (input.decision === "ACCEPT") {
        await tx
          .update(surveys)
          .set({
            status: "SCHEDULED",
            confirmedAt: now,
            alternativeAt: null,
            codeExpiresAt: addMinutes(survey.proposedAt, SURVEY_CODE_VALID_MINUTES),
            updatedAt: now,
          })
          .where(eq(surveys.id, survey.id));
        await notify(tx, {
          userId: booking.tenantId,
          type: "SURVEY_SCHEDULED",
          title: "Jadwal survei dikonfirmasi",
          body: `Pemilik mengonfirmasi survei ${listing.title} pada ${formatDateTime(survey.proposedAt)}. Tunjukkan kode kehadiran kepada pemilik saat bertemu.`,
          now,
        });
        return { surveyId: survey.id, status: "SCHEDULED" };
      }
      if (input.alternativeAt && input.alternativeAt.getTime() <= now.getTime()) {
        throw serviceError("VALIDATION_ERROR", "Jadwal alternatif harus di masa depan.", {
          alternativeAt: ["Jadwal alternatif harus di masa depan."],
        });
      }
      // Per docs/02-user-flows: a rejected slot requires the tenant to propose a new
      // slot; the owner's alternativeAt is only a suggestion shown to the tenant.
      await tx
        .update(surveys)
        .set({
          status: "RESCHEDULE_REQUIRED",
          alternativeAt: input.alternativeAt ?? null,
          attendanceCode: generateAttendanceCode(),
          updatedAt: now,
        })
        .where(eq(surveys.id, survey.id));
      await notify(tx, {
        userId: booking.tenantId,
        type: "SURVEY_RESCHEDULED",
        title: "Pemilik tidak dapat menghadiri jadwal survei",
        body: input.alternativeAt
          ? `Pemilik mengusulkan jadwal alternatif ${formatDateTime(input.alternativeAt)} untuk ${listing.title}. Usulkan jadwal baru untuk survei.`
          : `Pemilik tidak dapat menghadiri jadwal survei ${listing.title}. Silakan usulkan jadwal baru.`,
        now,
      });
      return { surveyId: survey.id, status: "RESCHEDULE_REQUIRED" };
    });
  });
}

export async function verifySurveyAttendance(
  actor: ActorRef,
  rawInput: unknown,
): Promise<ActionResult<{ surveyId: string; status: string }>> {
  return runService(async () => {
    if (actor.role !== "OWNER") {
      throw serviceError("FORBIDDEN", "Hanya pemilik listing yang dapat memverifikasi kehadiran.");
    }
    const parsed = verifySurveySchema.safeParse(rawInput);
    if (!parsed.success) {
      throw serviceError("VALIDATION_ERROR", "Data verifikasi belum valid.", zodFieldErrors(parsed.error.issues));
    }
    const input = parsed.data;
    const now = await demoClock.now();
    return getDb().transaction(async (tx) => {
      const surveyRows = await tx.select().from(surveys).where(eq(surveys.id, input.surveyId)).limit(1).for("update");
      const survey = surveyRows[0];
      if (!survey) {
        throw serviceError("NOT_FOUND", "Survei tidak ditemukan.");
      }
      const { booking, listing } = await lockBooking(tx, survey.bookingId);
      if (listing.ownerId !== actor.id) {
        throw serviceError("FORBIDDEN", "Survei ini bukan milik listing Anda.");
      }
      if (booking.status !== "CONFIRMED") {
        throw serviceError("INVALID_OPERATION", "Booking tidak lagi berada pada tahap survei.");
      }
      if (survey.status !== "SCHEDULED") {
        throw serviceError("INVALID_OPERATION", "Survei ini tidak sedang menunggu verifikasi kehadiran.");
      }
      if (now.getTime() < survey.proposedAt.getTime()) {
        throw serviceError("TOO_EARLY", "Verifikasi kehadiran baru dapat dilakukan saat jadwal survei dimulai.");
      }
      if (now.getTime() > survey.codeExpiresAt.getTime()) {
        throw serviceError("DEADLINE_PASSED", "Jendela kode kehadiran sudah kedaluwarsa.");
      }
      if (input.code !== survey.attendanceCode) {
        throw serviceError("VALIDATION_ERROR", "Kode kehadiran tidak cocok.", {
          code: ["Kode kehadiran tidak cocok."],
        });
      }
      // Marking ATTENDED makes the one-time code unusable for any later request.
      await tx
        .update(surveys)
        .set({ status: "ATTENDED", attendanceVerifiedAt: now, updatedAt: now })
        .where(eq(surveys.id, survey.id));
      await notify(tx, {
        userId: booking.tenantId,
        type: "SURVEY_ATTENDED",
        title: "Kehadiran survei terverifikasi",
        body: `Kehadiran survei ${listing.title} tercatat. Kehadiran tidak berarti kos cocok; pencari masih perlu menyatakan keputusan.`,
        now,
      });
      return { surveyId: survey.id, status: "ATTENDED" };
    });
  });
}

export async function decideSurveySuitability(
  actor: ActorRef,
  rawInput: unknown,
): Promise<ActionResult<{ bookingId: string; status: string }>> {
  return runService(async () => {
    if (actor.role !== "TENANT") {
      throw serviceError("FORBIDDEN", "Hanya pencari pemilik booking yang dapat memutuskan kecocokan.");
    }
    const parsed = suitabilitySchema.safeParse(rawInput);
    if (!parsed.success) {
      throw serviceError("VALIDATION_ERROR", "Data keputusan belum valid.", zodFieldErrors(parsed.error.issues));
    }
    const input = parsed.data;
    const now = await demoClock.now();
    return getDb().transaction(async (tx) => {
      const { booking, listing } = await lockBooking(tx, input.bookingId);
      if (booking.tenantId !== actor.id) {
        throw serviceError("FORBIDDEN", "Booking ini bukan milik Anda.");
      }
      const to = input.decision === "SUITABLE" ? "WAITING_MOVE_IN" : "DISPUTED";
      const replayed = await assertTransitionReplay(tx, {
        bookingId: booking.id,
        idempotencyKey: input.idempotencyKey,
        to,
        actorType: "TENANT",
        actorId: actor.id,
      });
      if (replayed) {
        return { bookingId: booking.id, status: booking.status };
      }
      const surveyRows = await tx.select().from(surveys).where(eq(surveys.bookingId, booking.id)).limit(1).for("update");
      const survey = surveyRows[0];
      if (!survey || survey.status !== "ATTENDED") {
        throw serviceError("INVALID_OPERATION", "Keputusan hanya dapat dibuat setelah kehadiran survei terverifikasi.");
      }
      if (booking.status !== "CONFIRMED") {
        throw serviceError("INVALID_TRANSITION", "Booking tidak lagi berada pada tahap keputusan survei.");
      }
      if (input.decision === "SUITABLE") {
        await tx
          .update(surveys)
          .set({ tenantDecision: "SUITABLE", tenantDecidedAt: now, updatedAt: now })
          .where(eq(surveys.id, survey.id));
        await applyBookingTransition(tx, {
          booking,
          to: "WAITING_MOVE_IN",
          actor: { type: "TENANT", id: actor.id },
          reason: input.note ?? "Pencari menyatakan cocok setelah survei.",
          idempotencyKey: input.idempotencyKey,
          now,
        });
        if (listing.ownerId) {
          await notify(tx, {
            userId: listing.ownerId,
            type: "SURVEY_SUITABLE",
            title: "Pencari menyatakan kos cocok",
            body: `Pencari menyatakan ${listing.title} cocok setelah survei. Booking menunggu tanggal masuk.`,
            now,
          });
        }
        return { bookingId: booking.id, status: "WAITING_MOVE_IN" };
      }

      // NOT_SUITABLE: funds stay held; an admin decides refund vs release via dispute.
      const existingDispute = await tx
        .select()
        .from(disputes)
        .where(eq(disputes.bookingId, booking.id))
        .limit(1);
      await tx
        .update(surveys)
        .set({ tenantDecision: "NOT_SUITABLE", tenantDecidedAt: now, updatedAt: now })
        .where(eq(surveys.id, survey.id));
      await applyBookingTransition(tx, {
        booking,
        to: "DISPUTED",
        actor: { type: "TENANT", id: actor.id },
        reason: `Tidak cocok setelah survei: ${input.note ?? "tanpa catatan tambahan"}`,
        idempotencyKey: input.idempotencyKey,
        now,
      });
      if (!existingDispute[0]) {
        await tx.insert(disputes).values({
          bookingId: booking.id,
          openedBy: actor.id,
          category: "LISTING_MISMATCH",
          description: input.note
            ? `Pencari menyatakan tidak cocok setelah survei: ${input.note}`
            : "Pencari menyatakan tidak cocok setelah survei terverifikasi.",
          status: "OPEN",
          createdAt: now,
        });
      }
      if (listing.ownerId) {
        await notify(tx, {
          userId: listing.ownerId,
          type: "SURVEY_NOT_SUITABLE",
          title: "Pencari menyatakan tidak cocok",
          body: `Pencari menyatakan ${listing.title} tidak cocok setelah survei. Dana tetap ditahan sampai admin memutuskan.`,
          now,
        });
      }
      await notifyAdmins(tx, {
        type: "DISPUTE_OPENED",
        title: "Sengketa baru: tidak cocok setelah survei",
        body: `Booking untuk ${listing.title} menunggu keputusan refund atau release.`,
        now,
      });
      return { bookingId: booking.id, status: "DISPUTED" };
    });
  });
}

const reportNoShowSchema = z.object({
  surveyId: z.uuid(),
  idempotencyKey: z.string().trim().min(12).max(100),
});

export async function reportSurveyNoShow(
  actor: ActorRef,
  rawInput: unknown,
): Promise<ActionResult<{ surveyId: string; status: string }>> {
  return runService(async () => {
    const parsed = reportNoShowSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw serviceError("VALIDATION_ERROR", "Data laporan belum valid.", zodFieldErrors(parsed.error.issues));
    }
    const input = parsed.data;
    const now = await demoClock.now();
    return getDb().transaction(async (tx) => {
      const surveyRows = await tx.select().from(surveys).where(eq(surveys.id, input.surveyId)).limit(1).for("update");
      const survey = surveyRows[0];
      if (!survey) {
        throw serviceError("NOT_FOUND", "Survei tidak ditemukan.");
      }
      const { booking, listing } = await lockBooking(tx, survey.bookingId);
      const isOwner = actor.role === "OWNER" && listing.ownerId === actor.id;
      const isTenant = actor.role === "TENANT" && booking.tenantId === actor.id;
      if (!isOwner && !isTenant) {
        throw serviceError("FORBIDDEN", "Hanya pihak pada booking ini yang dapat melaporkan ketidakhadiran.");
      }
      const replayed = await tx
        .select({ id: bookingEvents.id })
        .from(bookingEvents)
        .where(eq(bookingEvents.idempotencyKey, input.idempotencyKey))
        .limit(1);
      if (replayed[0]) {
        return { surveyId: survey.id, status: survey.status };
      }
      if (survey.status !== "SCHEDULED") {
        throw serviceError("INVALID_OPERATION", "Ketidakhadiran hanya dapat dilaporkan untuk survei berstatus terjadwal.");
      }
      if (now.getTime() <= survey.codeExpiresAt.getTime()) {
        throw serviceError("TOO_EARLY", "Ketidakhadiran baru dapat dilaporkan setelah jendela kode kehadiran berakhir.");
      }
      const newStatus = isOwner ? "TENANT_NO_SHOW" : "OWNER_NO_SHOW";
      await tx
        .update(surveys)
        .set({ status: newStatus, noShowBy: isOwner ? "TENANT" : "OWNER", updatedAt: now })
        .where(eq(surveys.id, survey.id));
      // A lightweight idempotency marker for a non-booking-status mutation.
      await tx.insert(bookingEvents).values({
        bookingId: booking.id,
        fromStatus: booking.status,
        toStatus: booking.status,
        actorType: isOwner ? "OWNER" : "TENANT",
        actorId: actor.id,
        reason: `Laporan ketidakhadiran survei (${newStatus}).`,
        idempotencyKey: input.idempotencyKey,
        createdAt: now,
      });
      const counterpartyId = isOwner ? booking.tenantId : listing.ownerId;
      if (counterpartyId) {
        await notify(tx, {
          userId: counterpartyId,
          type: "SURVEY_NO_SHOW",
          title: "Laporan ketidakhadiran survei",
          body: isOwner
            ? `Pemilik melaporkan pencari tidak hadir pada survei ${listing.title}.`
            : `Pencari melaporkan pemilik tidak hadir pada survei ${listing.title}.`,
          now,
        });
      }
      return { surveyId: survey.id, status: newStatus };
    });
  });
}
