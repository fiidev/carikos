import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { guardianConsents } from "@/server/db/schema";
import { addMinutes } from "@/domain/time";
import { GUARDIAN_CONSENT_HOURS, OWNER_RESPONSE_HOURS } from "@/domain/config";
import { formatDateTime } from "@/lib/format";
import { guardianDecisionSchema } from "@/lib/validation/marketplace";
import { demoClock } from "@/server/clock";
import type { ActionResult } from "@/lib/errors/result";
import type { ActorRef } from "@/server/services/actor";
import {
  applyBookingTransition,
  assertTransitionReplay,
  lockBooking,
  notify,
} from "@/server/services/booking-core";
import { runService, serviceError, zodFieldErrors } from "@/server/services/errors";

export async function decideGuardianConsent(
  actor: ActorRef,
  rawInput: unknown,
): Promise<ActionResult<{ consentId: string; bookingId: string; bookingStatus: string }>> {
  return runService(async () => {
    if (actor.role !== "GUARDIAN") {
      throw serviceError("FORBIDDEN", "Hanya wali yang dapat memutuskan persetujuan.");
    }
    const parsed = guardianDecisionSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw serviceError("VALIDATION_ERROR", "Data keputusan wali belum valid.", zodFieldErrors(parsed.error.issues));
    }
    const input = parsed.data;
    const now = await demoClock.now();
    return getDb().transaction(async (tx) => {
      const consentRows = await tx
        .select()
        .from(guardianConsents)
        .where(eq(guardianConsents.id, input.consentId))
        .limit(1)
        .for("update");
      const consent = consentRows[0];
      if (!consent) {
        throw serviceError("NOT_FOUND", "Permintaan persetujuan wali tidak ditemukan.");
      }
      const { booking, listing } = await lockBooking(tx, consent.bookingId);
      if (consent.guardianUserId !== actor.id) {
        throw serviceError("FORBIDDEN", "Persetujuan ini bukan untuk akun wali Anda.");
      }
      const to = input.decision === "APPROVE" ? "PENDING_OWNER" : "CANCELLED";
      const replayed = await assertTransitionReplay(tx, {
        bookingId: booking.id,
        idempotencyKey: input.idempotencyKey,
        to,
        actorType: "GUARDIAN",
        actorId: actor.id,
      });
      if (replayed) {
        return { consentId: consent.id, bookingId: booking.id, bookingStatus: booking.status };
      }
      if (consent.status !== "PENDING") {
        throw serviceError("INVALID_OPERATION", "Persetujuan wali ini sudah diputuskan atau kedaluwarsa.");
      }
      if (booking.status !== "PENDING_GUARDIAN") {
        throw serviceError("INVALID_TRANSITION", "Booking tidak sedang menunggu persetujuan wali.");
      }
      const expiresAt = addMinutes(consent.createdAt, GUARDIAN_CONSENT_HOURS * 60);
      if (now.getTime() > expiresAt.getTime()) {
        throw serviceError("DEADLINE_PASSED", "Batas waktu persetujuan wali sudah lewat.");
      }
      if (input.decision === "APPROVE") {
        const ownerResponseDueAt = addMinutes(now, OWNER_RESPONSE_HOURS * 60);
        await tx
          .update(guardianConsents)
          .set({ status: "APPROVED", decidedAt: now })
          .where(eq(guardianConsents.id, consent.id));
        await applyBookingTransition(tx, {
          booking,
          to: "PENDING_OWNER",
          actor: { type: "GUARDIAN", id: actor.id },
          reason: "Wali menyetujui permintaan booking.",
          idempotencyKey: input.idempotencyKey,
          now,
          patch: { ownerResponseDueAt },
        });
        await notify(tx, {
          userId: booking.tenantId,
          type: "GUARDIAN_APPROVED",
          title: "Wali menyetujui permintaan",
          body: `Wali menyetujui booking ${listing.title}. Permintaan diteruskan ke pemilik.`,
          now,
        });
        if (listing.ownerId) {
          await notify(tx, {
            userId: listing.ownerId,
            type: "BOOKING_REQUESTED",
            title: "Permintaan booking baru",
            body: `Permintaan booking untuk ${listing.title} telah disetujui wali. Mohon respons sebelum ${formatDateTime(ownerResponseDueAt)}.`,
            now,
          });
        }
        return { consentId: consent.id, bookingId: booking.id, bookingStatus: "PENDING_OWNER" };
      }
      await tx
        .update(guardianConsents)
        .set({ status: "REJECTED", decidedAt: now })
        .where(eq(guardianConsents.id, consent.id));
      await applyBookingTransition(tx, {
        booking,
        to: "CANCELLED",
        actor: { type: "GUARDIAN", id: actor.id },
        reason: "Wali menolak permintaan booking.",
        idempotencyKey: input.idempotencyKey,
        now,
      });
      await notify(tx, {
        userId: booking.tenantId,
        type: "GUARDIAN_REJECTED",
        title: "Wali menolak permintaan",
        body: `Wali menolak permintaan booking ${listing.title}. Booking dibatalkan tanpa pembayaran.`,
        now,
      });
      return { consentId: consent.id, bookingId: booking.id, bookingStatus: "CANCELLED" };
    });
  });
}
