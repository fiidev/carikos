import { and, eq, lte } from "drizzle-orm";
import { getDb, type Database } from "@/server/db";
import { bookings, guardianConsents, notifications, paymentIntents, surveys } from "@/server/db/schema";
import {
  AUTO_RELEASE_FALLBACK_DAYS,
  GUARDIAN_CONSENT_HOURS,
  RELEASE_AFTER_CHECKIN_HOURS,
  SURVEY_CONFIRMATION_HOURS,
} from "@/domain/config";
import { addDaysToDateString, addMinutes, businessDateString } from "@/domain/time";
import { demoClock } from "@/server/clock";
import {
  addEscrowEntry,
  applyBookingTransition,
  hasActiveDispute,
  heldBalanceFor,
  lockBooking,
  notify,
} from "@/server/services/booking-core";

export type DueJobsSummary = {
  guardianExpired: number;
  ownerExpired: number;
  paymentExpired: number;
  surveysRescheduled: number;
  autoReleased: number;
  fallbackWarned: number;
  fallbackReleased: number;
  blockedByDispute: number;
};

function emptySummary(): DueJobsSummary {
  return {
    guardianExpired: 0,
    ownerExpired: 0,
    paymentExpired: 0,
    surveysRescheduled: 0,
    autoReleased: 0,
    fallbackWarned: 0,
    fallbackReleased: 0,
    blockedByDispute: 0,
  };
}

async function jobsTransaction(tx: Parameters<Parameters<Database["transaction"]>[0]>[0], now: Date): Promise<DueJobsSummary> {
  const summary = emptySummary();
  const systemActor = { type: "SYSTEM" as const, id: null };

  // 1. Guardian consent expiry -> booking CANCELLED, nothing held.
  const guardianCutoff = addMinutes(now, -GUARDIAN_CONSENT_HOURS * 60);
  const staleGuardian = await tx
    .select({ bookingId: bookings.id, consentId: guardianConsents.id, guardianUserId: guardianConsents.guardianUserId })
    .from(bookings)
    .innerJoin(guardianConsents, eq(guardianConsents.bookingId, bookings.id))
    .where(
      and(
        eq(bookings.status, "PENDING_GUARDIAN"),
        eq(guardianConsents.status, "PENDING"),
        lte(guardianConsents.createdAt, guardianCutoff),
      ),
    );
  for (const row of staleGuardian) {
    const { booking, listing } = await lockBooking(tx, row.bookingId);
    if (booking.status !== "PENDING_GUARDIAN") continue;
    await tx
      .update(guardianConsents)
      .set({ status: "EXPIRED", decidedAt: now })
      .where(eq(guardianConsents.id, row.consentId));
    await applyBookingTransition(tx, {
      booking,
      to: "CANCELLED",
      actor: systemActor,
      reason: "Persetujuan wali kedaluwarsa.",
      idempotencyKey: `job:guardian-expiry:${booking.id}`,
      now,
    });
    await notify(tx, {
      userId: booking.tenantId,
      type: "BOOKING_EXPIRED",
      title: "Persetujuan wali kedaluwarsa",
      body: `Permintaan booking untuk ${listing.title} dibatalkan karena persetujuan wali tidak diterima tepat waktu.`,
      now,
    });
    if (row.guardianUserId) {
      await notify(tx, {
        userId: row.guardianUserId,
        type: "GUARDIAN_CONSENT_EXPIRED",
        title: "Persetujuan wali kedaluwarsa",
        body: `Permintaan persetujuan untuk ${listing.title} sudah kedaluwarsa.`,
        now,
      });
    }
    summary.guardianExpired += 1;
  }

  // 2. Owner response SLA -> EXPIRED.
  const staleOwner = await tx
    .select({ id: bookings.id })
    .from(bookings)
    .where(and(eq(bookings.status, "PENDING_OWNER"), lte(bookings.ownerResponseDueAt, now)));
  for (const row of staleOwner) {
    const { booking, listing } = await lockBooking(tx, row.id);
    if (booking.status !== "PENDING_OWNER") continue;
    await applyBookingTransition(tx, {
      booking,
      to: "EXPIRED",
      actor: systemActor,
      reason: "SLA respons pemilik terlewat.",
      idempotencyKey: `job:owner-expiry:${booking.id}`,
      now,
    });
    await notify(tx, {
      userId: booking.tenantId,
      type: "BOOKING_EXPIRED",
      title: "Permintaan booking kedaluwarsa",
      body: `Pemilik tidak merespons permintaan untuk ${listing.title} dalam batas waktu.`,
      now,
    });
    if (listing.ownerId) {
      await notify(tx, {
        userId: listing.ownerId,
        type: "BOOKING_EXPIRED",
        title: "Permintaan booking kedaluwarsa",
        body: `Permintaan booking untuk ${listing.title} kedaluwarsa karena melewati SLA respons.`,
        now,
      });
    }
    summary.ownerExpired += 1;
  }

  // 3. Payment expiry -> pending intents EXPIRED, booking EXPIRED, room hold released.
  const stalePayment = await tx
    .select({ id: bookings.id })
    .from(bookings)
    .where(and(eq(bookings.status, "PENDING_PAYMENT"), lte(bookings.paymentDueAt, now)));
  for (const row of stalePayment) {
    const { booking, listing } = await lockBooking(tx, row.id);
    if (booking.status !== "PENDING_PAYMENT") continue;
    await tx
      .update(paymentIntents)
      .set({ status: "EXPIRED" })
      .where(and(eq(paymentIntents.bookingId, booking.id), eq(paymentIntents.status, "PENDING")));
    await applyBookingTransition(tx, {
      booking,
      to: "EXPIRED",
      actor: systemActor,
      reason: "Batas waktu pembayaran terlewat.",
      idempotencyKey: `job:payment-expiry:${booking.id}`,
      now,
    });
    await notify(tx, {
      userId: booking.tenantId,
      type: "BOOKING_EXPIRED",
      title: "Pembayaran kedaluwarsa",
      body: `Batas waktu pembayaran untuk ${listing.title} terlewat; hold kamar dilepas.`,
      now,
    });
    if (listing.ownerId) {
      await notify(tx, {
        userId: listing.ownerId,
        type: "BOOKING_EXPIRED",
        title: "Pembayaran kedaluwarsa",
        body: `Pembayaran untuk booking ${listing.title} tidak diselesaikan; hold kamar dilepas.`,
        now,
      });
    }
    summary.paymentExpired += 1;
  }

  // 4. Survey confirmation SLA -> RESCHEDULE_REQUIRED (booking remains CONFIRMED).
  // ASSUMPTION: docs set SURVEY_CONFIRMATION_HOURS but not the post-timeout state;
  // requiring a new proposed slot is the least-destructive draft behavior.
  const surveyCutoff = addMinutes(now, -SURVEY_CONFIRMATION_HOURS * 60);
  const staleSurveys = await tx
    .select({ id: surveys.id, bookingId: surveys.bookingId })
    .from(surveys)
    .where(and(eq(surveys.status, "REQUESTED"), lte(surveys.createdAt, surveyCutoff)));
  for (const row of staleSurveys) {
    const { booking, listing } = await lockBooking(tx, row.bookingId);
    const updated = await tx
      .update(surveys)
      .set({ status: "RESCHEDULE_REQUIRED", updatedAt: now })
      .where(and(eq(surveys.id, row.id), eq(surveys.status, "REQUESTED")))
      .returning({ id: surveys.id });
    if (!updated[0]) continue;
    await notify(tx, {
      userId: booking.tenantId,
      type: "SURVEY_RESCHEDULED",
      title: "Pemilik belum merespons jadwal survei",
      body: `Jadwal survei untuk ${listing.title} perlu diusulkan ulang karena pemilik tidak merespons dalam batas waktu.`,
      now,
    });
    summary.surveysRescheduled += 1;
  }

  // 5. Auto-release 24h after check-in, never with an active dispute.
  const releaseCutoff = addMinutes(now, -RELEASE_AFTER_CHECKIN_HOURS * 60);
  const releasable = await tx
    .select({ id: bookings.id })
    .from(bookings)
    .where(and(eq(bookings.status, "CHECKED_IN"), lte(bookings.checkInAt, releaseCutoff)));
  for (const row of releasable) {
    const { booking, listing } = await lockBooking(tx, row.id);
    if (booking.status !== "CHECKED_IN") continue;
    if (await hasActiveDispute(tx, booking.id)) {
      summary.blockedByDispute += 1;
      continue;
    }
    const balance = await heldBalanceFor(tx, booking.id);
    if (balance <= 0) continue;
    await applyBookingTransition(tx, {
      booking,
      to: "COMPLETED",
      actor: systemActor,
      reason: `Release otomatis ${RELEASE_AFTER_CHECKIN_HOURS} jam setelah check-in tanpa sengketa.`,
      idempotencyKey: `job:auto-release:${booking.id}`,
      now,
    });
    await addEscrowEntry(tx, {
      bookingId: booking.id,
      type: "RELEASE",
      amount: balance,
      direction: "OUT",
      reference: `release:${booking.id}`,
      reason: "Release otomatis setelah masa perlindungan check-in berakhir.",
      now,
    });
    const body = `Dana simulasi untuk ${listing.title} dilepas ke pemilik setelah masa perlindungan check-in berakhir.`;
    await notify(tx, { userId: booking.tenantId, type: "BOOKING_COMPLETED", title: "Booking selesai", body, now });
    if (listing.ownerId) {
      await notify(tx, { userId: listing.ownerId, type: "BOOKING_COMPLETED", title: "Booking selesai", body, now });
    }
    summary.autoReleased += 1;
  }

  // 6. Fallback H+7 from start_date for WAITING_MOVE_IN without check-in.
  // The in-app warning must exist from an earlier run before auto-completion.
  const fallbackCutoff = addDaysToDateString(businessDateString(now), -AUTO_RELEASE_FALLBACK_DAYS);
  const fallbackCandidates = await tx
    .select({ id: bookings.id })
    .from(bookings)
    .where(and(eq(bookings.status, "WAITING_MOVE_IN"), lte(bookings.startDate, fallbackCutoff)));
  for (const row of fallbackCandidates) {
    const { booking, listing } = await lockBooking(tx, row.id);
    if (booking.status !== "WAITING_MOVE_IN") continue;
    if (await hasActiveDispute(tx, booking.id)) {
      summary.blockedByDispute += 1;
      continue;
    }
    const warningType = `AUTO_RELEASE_WARNING:${booking.id}`;
    const warningRows = await tx
      .select({ id: notifications.id })
      .from(notifications)
      .where(and(eq(notifications.userId, booking.tenantId), eq(notifications.type, warningType)))
      .limit(1);
    if (!warningRows[0]) {
      await notify(tx, {
        userId: booking.tenantId,
        type: warningType,
        title: "Peringatan sebelum penyelesaian otomatis",
        body: `Kamu belum check-in pada ${listing.title}. Booking akan diselesaikan otomatis dan dana dilepas ke pemilik jika tidak ada sengketa atau check-in.`,
        now,
      });
      if (listing.ownerId) {
        await notify(tx, {
          userId: listing.ownerId,
          type: warningType,
          title: "Peringatan penyelesaian otomatis",
          body: `Pencari belum check-in pada ${listing.title}. Booking dapat diselesaikan otomatis pada proses berikutnya jika tidak ada sengketa.`,
          now,
        });
      }
      summary.fallbackWarned += 1;
      continue;
    }
    const balance = await heldBalanceFor(tx, booking.id);
    if (balance <= 0) continue;
    await applyBookingTransition(tx, {
      booking,
      to: "COMPLETED",
      actor: systemActor,
      reason: `Fallback H+${AUTO_RELEASE_FALLBACK_DAYS} tanpa check-in dan tanpa sengketa aktif.`,
      idempotencyKey: `job:fallback-release:${booking.id}`,
      now,
    });
    await addEscrowEntry(tx, {
      bookingId: booking.id,
      type: "RELEASE",
      amount: balance,
      direction: "OUT",
      reference: `release:${booking.id}`,
      reason: `Release fallback H+${AUTO_RELEASE_FALLBACK_DAYS} tanpa check-in (peringatan sudah ditampilkan).`,
      now,
    });
    const body = `Booking ${listing.title} diselesaikan otomatis tanpa check-in; dana simulasi dilepas ke pemilik.`;
    await notify(tx, { userId: booking.tenantId, type: "BOOKING_COMPLETED", title: "Booking diselesaikan otomatis", body, now });
    if (listing.ownerId) {
      await notify(tx, { userId: listing.ownerId, type: "BOOKING_COMPLETED", title: "Booking diselesaikan otomatis", body, now });
    }
    summary.fallbackReleased += 1;
  }

  return summary;
}

export async function runDueJobs(nowOverride?: Date): Promise<DueJobsSummary> {
  const now = nowOverride ?? (await demoClock.now());
  return getDb().transaction(async (tx) => jobsTransaction(tx, now));
}
