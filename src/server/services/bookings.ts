import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import {
  bookings,
  bookingEvents,
  disputes,
  guardianConsents,
  listings,
  paymentIntents,
  rooms,
  tenantProfiles,
  users,
} from "@/server/db/schema";
import { HOLDING_BOOKING_STATUSES } from "@/domain/booking/machine";
import { isMinor } from "@/domain/guardian";
import { computeBookingTotals } from "@/domain/money";
import { businessDateString, addMinutes } from "@/domain/time";
import {
  OWNER_RESPONSE_HOURS,
  PAYMENT_EXPIRY_MINUTES,
  PLATFORM_FEE_IDR,
} from "@/domain/config";
import { formatDateTime } from "@/lib/format";
import {
  bookingActionSchema,
  createBookingSchema,
  disputeSchema,
  paymentSchema,
  resolveDisputeSchema,
  respondBookingSchema,
} from "@/lib/validation/marketplace";
import { demoClock } from "@/server/clock";
import type { ActionResult } from "@/lib/errors/result";
import type { ActorRef } from "@/server/services/actor";
import {
  addEscrowEntry,
  applyBookingTransition,
  assertTransitionReplay,
  hasOverlappingHoldingBooking,
  heldBalanceFor,
  lockBooking,
  notify,
  notifyAdmins,
} from "@/server/services/booking-core";
import { runService, serviceError, zodFieldErrors } from "@/server/services/errors";

export type CreateBookingResult = { bookingId: string; status: string; replayed: boolean };

export async function createBooking(
  actor: ActorRef,
  rawInput: unknown,
): Promise<ActionResult<CreateBookingResult>> {
  return runService(async () => {
    if (actor.role !== "TENANT") {
      throw serviceError("FORBIDDEN", "Hanya pencari yang dapat membuat booking.");
    }
    const parsed = createBookingSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw serviceError("VALIDATION_ERROR", "Data booking belum valid.", zodFieldErrors(parsed.error.issues));
    }
    const input = parsed.data;
    const now = await demoClock.now();
    return getDb().transaction(async (tx) => {
      const profileRows = await tx.select().from(tenantProfiles).where(eq(tenantProfiles.userId, actor.id)).limit(1);
      const profile = profileRows[0];
      if (!profile) {
        throw serviceError("FORBIDDEN", "Profil pencari belum lengkap.");
      }

      // Replay first: a retried create must not trip the overlap check it created.
      const existing = await tx
        .select()
        .from(bookings)
        .where(eq(bookings.idempotencyKey, input.idempotencyKey))
        .limit(1);
      if (existing[0]) {
        const row = existing[0];
        if (
          row.tenantId === actor.id &&
          row.roomId === input.roomId &&
          row.startDate === input.startDate &&
          row.durationMonths === input.durationMonths
        ) {
          return { bookingId: row.id, status: row.status, replayed: true };
        }
        throw serviceError("IDEMPOTENCY_CONFLICT", "Idempotency key sudah dipakai untuk booking lain.");
      }

      const roomRows = await tx.select().from(rooms).where(eq(rooms.id, input.roomId)).limit(1).for("update");
      const room = roomRows[0];
      if (!room || !room.isActive) {
        throw serviceError("NOT_FOUND", "Kamar tidak ditemukan.");
      }
      const listingRows = await tx.select().from(listings).where(eq(listings.id, room.listingId)).limit(1);
      const listing = listingRows[0];
      if (!listing || !listing.isActive) {
        throw serviceError("NOT_FOUND", "Listing tidak ditemukan atau tidak aktif.");
      }
      if (!listing.ownerId) {
        // Imported rows are unverified public data and never bookable.
        throw serviceError("ROOM_UNAVAILABLE", "Listing ini belum dapat dipesan.");
      }
      if (room.availabilityStatus !== "AVAILABLE") {
        throw serviceError("ROOM_UNAVAILABLE", "Kamar ini sedang tidak tersedia untuk dipesan.");
      }
      const today = businessDateString(now);
      if (input.startDate < today) {
        throw serviceError("VALIDATION_ERROR", "Tanggal mulai tidak boleh sebelum hari ini.", {
          startDate: ["Tanggal mulai tidak boleh sebelum hari ini."],
        });
      }
      const overlap = await hasOverlappingHoldingBooking(tx, {
        roomId: room.id,
        startDate: input.startDate,
        durationMonths: input.durationMonths,
      });
      if (overlap) {
        throw serviceError("ROOM_UNAVAILABLE", "Kamar sudah di-hold untuk rentang tanggal tersebut.");
      }
      // ASSUMPTION (Q-03/Q-04): deposit 0 when owner left it unset (owner-created
      // rooms always carry an explicit integer); platform fee comes from config (0 in demo).
      const totals = computeBookingTotals({
        monthlyPrice: room.monthlyPrice,
        durationMonths: input.durationMonths,
        depositAmount: room.depositAmount ?? 0,
        serviceFee: PLATFORM_FEE_IDR,
      });
      if (!totals.ok) {
        throw serviceError("VALIDATION_ERROR", totals.message);
      }

      const minor = isMinor(profile.dateOfBirth, now);
      let guardianUserId: string | null = null;
      let guardianName: string | null = null;
      let guardianContact: string | null = null;
      if (minor) {
        if (!profile.guardianUserId) {
          throw serviceError("VALIDATION_ERROR", "Pencari di bawah 18 tahun membutuhkan akun wali yang terhubung.", {
            guardianName: ["Wali belum terhubung pada profil pencari."],
          });
        }
        const guardianRows = await tx
          .select({ id: users.id, displayName: users.displayName })
          .from(users)
          .where(eq(users.id, profile.guardianUserId))
          .limit(1);
        if (!guardianRows[0]) {
          throw serviceError("VALIDATION_ERROR", "Akun wali pada profil pencari tidak ditemukan.");
        }
        guardianUserId = guardianRows[0].id;
        guardianName = input.guardianName ?? guardianRows[0].displayName;
        guardianContact = input.guardianContact ?? "Kontak demo (tidak dikirim)";
      }

      const initialStatus = minor ? "PENDING_GUARDIAN" : "PENDING_OWNER";
      const inserted = await tx
        .insert(bookings)
        .values({
          tenantId: actor.id,
          roomId: room.id,
          status: initialStatus,
          startDate: input.startDate,
          durationMonths: input.durationMonths,
          rentAmount: totals.rentAmount,
          depositAmount: totals.depositAmount,
          serviceFee: totals.serviceFee,
          totalAmount: totals.totalAmount,
          ownerResponseDueAt: minor ? null : addMinutes(now, OWNER_RESPONSE_HOURS * 60),
          paymentDueAt: null,
          checkInAt: null,
          idempotencyKey: input.idempotencyKey,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: bookings.id });
      const bookingId = inserted[0]?.id;
      if (!bookingId) {
        throw serviceError("INVALID_OPERATION", "Booking gagal disimpan.");
      }
      await tx.insert(bookingEvents).values({
        bookingId,
        fromStatus: null,
        toStatus: initialStatus,
        actorType: "TENANT",
        actorId: actor.id,
        reason: minor ? "Booking dibuat; menunggu persetujuan wali." : "Booking dibuat.",
        idempotencyKey: `create:${input.idempotencyKey}`.slice(0, 120),
        createdAt: now,
      });
      if (minor && guardianUserId) {
        await tx.insert(guardianConsents).values({
          bookingId,
          guardianUserId,
          guardianName: guardianName ?? "Wali",
          guardianContact: guardianContact ?? "Kontak demo (tidak dikirim)",
          status: "PENDING",
          createdAt: now,
        });
        await notify(tx, {
          userId: guardianUserId,
          type: "GUARDIAN_CONSENT_REQUESTED",
          title: "Persetujuan wali dibutuhkan",
          body: `Permintaan booking untuk ${listing.title} menunggu persetujuan Anda sebelum dikirim ke pemilik.`,
          now,
        });
      } else {
        await notify(tx, {
          userId: listing.ownerId,
          type: "BOOKING_REQUESTED",
          title: "Permintaan booking baru",
          body: `Ada permintaan booking untuk ${listing.title} (kamar ${room.roomName}). Mohon respons sebelum ${formatDateTime(addMinutes(now, OWNER_RESPONSE_HOURS * 60))}.`,
          now,
        });
      }
      return { bookingId, status: initialStatus, replayed: false };
    });
  });
}

export async function respondToBooking(
  actor: ActorRef,
  rawInput: unknown,
): Promise<ActionResult<{ bookingId: string; status: string }>> {
  return runService(async () => {
    if (actor.role !== "OWNER") {
      throw serviceError("FORBIDDEN", "Hanya pemilik listing yang dapat merespons booking.");
    }
    const parsed = respondBookingSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw serviceError("VALIDATION_ERROR", "Data respons belum valid.", zodFieldErrors(parsed.error.issues));
    }
    const input = parsed.data;
    const now = await demoClock.now();
    return getDb().transaction(async (tx) => {
      const { booking, room, listing } = await lockBooking(tx, input.bookingId);
      if (listing.ownerId !== actor.id) {
        throw serviceError("FORBIDDEN", "Booking ini bukan milik listing Anda.");
      }
      const to = input.decision === "ACCEPT" ? "PENDING_PAYMENT" : "REJECTED";
      const replayed = await assertTransitionReplay(tx, {
        bookingId: booking.id,
        idempotencyKey: input.idempotencyKey,
        to,
        actorType: "OWNER",
        actorId: actor.id,
      });
      if (replayed) {
        return { bookingId: booking.id, status: booking.status };
      }
      if (booking.status !== "PENDING_OWNER") {
        throw serviceError("INVALID_TRANSITION", "Booking tidak sedang menunggu respons pemilik.");
      }
      if (booking.ownerResponseDueAt && now.getTime() > booking.ownerResponseDueAt.getTime()) {
        throw serviceError("DEADLINE_PASSED", "Batas waktu respons pemilik sudah lewat.");
      }
      if (input.decision === "REJECT") {
        await applyBookingTransition(tx, {
          booking,
          to: "REJECTED",
          actor: { type: "OWNER", id: actor.id },
          reason: input.reason ?? "Ditolak pemilik.",
          idempotencyKey: input.idempotencyKey,
          now,
        });
        await notify(tx, {
          userId: booking.tenantId,
          type: "BOOKING_REJECTED",
          title: "Permintaan booking ditolak",
          body: `Pemilik menolak permintaan untuk ${listing.title}.${input.reason ? ` Alasan: ${input.reason}` : ""}`,
          now,
        });
        return { bookingId: booking.id, status: "REJECTED" };
      }

      // ASSUMPTION (Q-07): per the current draft, accepting holds the room until payment expiry.
      const lockedRooms = await tx.select().from(rooms).where(eq(rooms.id, room.id)).limit(1).for("update");
      const lockedRoom = lockedRooms[0];
      if (!lockedRoom || !lockedRoom.isActive || lockedRoom.availabilityStatus !== "AVAILABLE" || !listing.isActive) {
        throw serviceError("ROOM_UNAVAILABLE", "Kamar sudah tidak tersedia.");
      }
      const overlap = await hasOverlappingHoldingBooking(tx, {
        roomId: lockedRoom.id,
        startDate: booking.startDate,
        durationMonths: booking.durationMonths,
        excludeBookingId: booking.id,
      });
      if (overlap) {
        throw serviceError("ROOM_UNAVAILABLE", "Kamar sudah di-hold untuk rentang tanggal tersebut.");
      }
      const paymentDueAt = addMinutes(now, PAYMENT_EXPIRY_MINUTES);
      await applyBookingTransition(tx, {
        booking,
        to: "PENDING_PAYMENT",
        actor: { type: "OWNER", id: actor.id },
        reason: input.reason ?? "Diterima pemilik.",
        idempotencyKey: input.idempotencyKey,
        now,
        patch: { paymentDueAt },
      });
      await notify(tx, {
        userId: booking.tenantId,
        type: "BOOKING_ACCEPTED",
        title: "Permintaan booking diterima",
        body: `Pemilik menerima permintaan untuk ${listing.title}. Selesaikan pembayaran simulasi sebelum ${formatDateTime(paymentDueAt)}.`,
        now,
      });
      return { bookingId: booking.id, status: "PENDING_PAYMENT" };
    });
  });
}

export type PaymentResult = { bookingId: string; paymentStatus: string; bookingStatus: string; replayed: boolean };

export async function simulatePayment(
  actor: ActorRef,
  rawInput: unknown,
): Promise<ActionResult<PaymentResult>> {
  return runService(async () => {
    if (actor.role !== "TENANT") {
      throw serviceError("FORBIDDEN", "Hanya pencari pemilik booking yang dapat membayar.");
    }
    const parsed = paymentSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw serviceError("VALIDATION_ERROR", "Data pembayaran belum valid.", zodFieldErrors(parsed.error.issues));
    }
    const input = parsed.data;
    const now = await demoClock.now();
    const expectedIntentStatus = input.outcome === "SUCCESS" ? "SUCCEEDED" : "FAILED";
    return getDb().transaction(async (tx) => {
      const { booking, listing } = await lockBooking(tx, input.bookingId);
      if (booking.tenantId !== actor.id) {
        throw serviceError("FORBIDDEN", "Booking ini bukan milik Anda.");
      }
      const existingIntent = await tx
        .select()
        .from(paymentIntents)
        .where(eq(paymentIntents.idempotencyKey, input.idempotencyKey))
        .limit(1);
      if (existingIntent[0]) {
        const intent = existingIntent[0];
        if (
          intent.bookingId === booking.id &&
          intent.method === input.method &&
          intent.status === expectedIntentStatus
        ) {
          return {
            bookingId: booking.id,
            paymentStatus: intent.status,
            bookingStatus: booking.status,
            replayed: true,
          };
        }
        throw serviceError("IDEMPOTENCY_CONFLICT", "Idempotency key sudah dipakai untuk pembayaran lain.");
      }
      if (booking.status !== "PENDING_PAYMENT") {
        throw serviceError("PAYMENT_NOT_READY", "Booking ini tidak sedang menunggu pembayaran.");
      }
      if (booking.paymentDueAt && now.getTime() > booking.paymentDueAt.getTime()) {
        throw serviceError("DEADLINE_PASSED", "Batas waktu pembayaran sudah lewat.");
      }
      const expiresAt = booking.paymentDueAt ?? addMinutes(now, PAYMENT_EXPIRY_MINUTES);
      const inserted = await tx
        .insert(paymentIntents)
        .values({
          bookingId: booking.id,
          method: input.method,
          status: expectedIntentStatus,
          amount: booking.totalAmount,
          idempotencyKey: input.idempotencyKey,
          expiresAt,
          createdAt: now,
          paidAt: input.outcome === "SUCCESS" ? now : null,
        })
        .returning({ id: paymentIntents.id });
      if (!inserted[0]) {
        throw serviceError("INVALID_OPERATION", "Payment intent gagal disimpan.");
      }
      if (input.outcome === "FAIL") {
        // ASSUMPTION: a failed attempt records a FAILED intent only; the booking stays
        // PENDING_PAYMENT so the tenant may retry with a new key until payment expiry.
        await notify(tx, {
          userId: booking.tenantId,
          type: "PAYMENT_FAILED",
          title: "Pembayaran simulasi gagal",
          body: `Pembayaran untuk ${listing.title} gagal. Silakan coba lagi sebelum ${formatDateTime(expiresAt)}.`,
          now,
        });
        return { bookingId: booking.id, paymentStatus: "FAILED", bookingStatus: booking.status, replayed: false };
      }
      await applyBookingTransition(tx, {
        booking,
        to: "CONFIRMED",
        actor: { type: "TENANT", id: actor.id },
        reason: "Pembayaran simulasi berhasil.",
        idempotencyKey: `confirm:${input.idempotencyKey}`.slice(0, 120),
        now,
        patch: { paymentDueAt: null },
      });
      await addEscrowEntry(tx, {
        bookingId: booking.id,
        type: "HOLD",
        amount: booking.totalAmount,
        direction: "IN",
        reference: `hold:${booking.id}`,
        reason: "Dana simulasi ditahan setelah pembayaran berhasil.",
        now,
      });
      await notify(tx, {
        userId: booking.tenantId,
        type: "PAYMENT_SUCCEEDED",
        title: "Pembayaran simulasi berhasil",
        body: `Dana untuk ${listing.title} tercatat ditahan (HOLD). Pilih jalur survei atau langsung menuju tanggal masuk.`,
        now,
      });
      if (listing.ownerId) {
        await notify(tx, {
          userId: listing.ownerId,
          type: "BOOKING_CONFIRMED",
          title: "Booking terkonfirmasi",
          body: `Pembayaran untuk ${listing.title} berhasil dan dana ditahan.`,
          now,
        });
      }
      return { bookingId: booking.id, paymentStatus: "SUCCEEDED", bookingStatus: "CONFIRMED", replayed: false };
    });
  });
}

export async function cancelBooking(
  actor: ActorRef,
  rawInput: unknown,
): Promise<ActionResult<{ bookingId: string; status: string }>> {
  return runService(async () => {
    if (actor.role !== "TENANT") {
      throw serviceError("FORBIDDEN", "Hanya pencari pemilik booking yang dapat membatalkan.");
    }
    const parsed = bookingActionSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw serviceError("VALIDATION_ERROR", "Data pembatalan belum valid.", zodFieldErrors(parsed.error.issues));
    }
    const input = parsed.data;
    const now = await demoClock.now();
    return getDb().transaction(async (tx) => {
      const { booking, room, listing } = await lockBooking(tx, input.bookingId);
      if (booking.tenantId !== actor.id) {
        throw serviceError("FORBIDDEN", "Booking ini bukan milik Anda.");
      }
      const replayed = await assertTransitionReplay(tx, {
        bookingId: booking.id,
        idempotencyKey: input.idempotencyKey,
        to: "CANCELLED",
        actorType: "TENANT",
        actorId: actor.id,
      });
      if (replayed) {
        return { bookingId: booking.id, status: booking.status };
      }
      if (booking.status !== "PENDING_GUARDIAN" && booking.status !== "PENDING_PAYMENT") {
        throw serviceError(
          "INVALID_TRANSITION",
          "Booking hanya dapat dibatalkan sebelum dikirim ke pemilik atau sebelum pembayaran.",
        );
      }
      await applyBookingTransition(tx, {
        booking,
        to: "CANCELLED",
        actor: { type: "TENANT", id: actor.id },
        reason: "Dibatalkan pencari sebelum pembayaran.",
        idempotencyKey: input.idempotencyKey,
        now,
      });
      if (listing.ownerId) {
        await notify(tx, {
          userId: listing.ownerId,
          type: "BOOKING_CANCELLED",
          title: "Booking dibatalkan pencari",
          body: `Permintaan booking untuk ${listing.title} (kamar ${room.roomName}) dibatalkan sebelum pembayaran.`,
          now,
        });
      }
      return { bookingId: booking.id, status: "CANCELLED" };
    });
  });
}

export async function checkIn(
  actor: ActorRef,
  rawInput: unknown,
): Promise<ActionResult<{ bookingId: string; status: string }>> {
  return runService(async () => {
    if (actor.role !== "TENANT") {
      throw serviceError("FORBIDDEN", "Hanya pencari pemilik booking yang dapat check-in.");
    }
    const parsed = bookingActionSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw serviceError("VALIDATION_ERROR", "Data check-in belum valid.", zodFieldErrors(parsed.error.issues));
    }
    const input = parsed.data;
    const now = await demoClock.now();
    return getDb().transaction(async (tx) => {
      const { booking, listing } = await lockBooking(tx, input.bookingId);
      if (booking.tenantId !== actor.id) {
        throw serviceError("FORBIDDEN", "Booking ini bukan milik Anda.");
      }
      const replayed = await assertTransitionReplay(tx, {
        bookingId: booking.id,
        idempotencyKey: input.idempotencyKey,
        to: "CHECKED_IN",
        actorType: "TENANT",
        actorId: actor.id,
      });
      if (replayed) {
        return { bookingId: booking.id, status: booking.status };
      }
      if (booking.status !== "WAITING_MOVE_IN") {
        throw serviceError("INVALID_TRANSITION", "Check-in hanya tersedia setelah booking berada di status menunggu tanggal masuk.");
      }
      const today = businessDateString(now);
      if (today < booking.startDate) {
        throw serviceError("TOO_EARLY", `Check-in baru dapat dilakukan mulai tanggal masuk ${booking.startDate}.`);
      }
      await applyBookingTransition(tx, {
        booking,
        to: "CHECKED_IN",
        actor: { type: "TENANT", id: actor.id },
        reason: "Pencari check-in.",
        idempotencyKey: input.idempotencyKey,
        now,
        patch: { checkInAt: now },
      });
      if (listing.ownerId) {
        await notify(tx, {
          userId: listing.ownerId,
          type: "CHECKED_IN",
          title: "Pencari check-in",
          body: `Pencari telah check-in pada ${listing.title}.`,
          now,
        });
      }
      return { bookingId: booking.id, status: "CHECKED_IN" };
    });
  });
}

export async function openDispute(
  actor: ActorRef,
  rawInput: unknown,
): Promise<ActionResult<{ disputeId: string; bookingId: string }>> {
  return runService(async () => {
    const parsed = disputeSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw serviceError("VALIDATION_ERROR", "Data sengketa belum valid.", zodFieldErrors(parsed.error.issues));
    }
    const input = parsed.data;
    const now = await demoClock.now();
    return getDb().transaction(async (tx) => {
      const { booking, listing } = await lockBooking(tx, input.bookingId);
      const isTenant = actor.role === "TENANT" && booking.tenantId === actor.id;
      const isOwner = actor.role === "OWNER" && listing.ownerId === actor.id;
      if (!isTenant && !isOwner) {
        throw serviceError("FORBIDDEN", "Hanya pencari atau pemilik booking ini yang dapat membuka sengketa.");
      }
      const actorType = isTenant ? "TENANT" : "OWNER";
      const replayed = await assertTransitionReplay(tx, {
        bookingId: booking.id,
        idempotencyKey: input.idempotencyKey,
        to: "DISPUTED",
        actorType,
        actorId: actor.id,
      });
      const existing = await tx
        .select()
        .from(disputes)
        .where(eq(disputes.bookingId, booking.id))
        .limit(1);
      if (replayed && existing[0]) {
        return { disputeId: existing[0].id, bookingId: booking.id };
      }
      if (existing[0]) {
        throw serviceError("INVALID_OPERATION", "Sengketa untuk booking ini sudah ada.");
      }
      if (booking.status !== "CONFIRMED" && booking.status !== "WAITING_MOVE_IN" && booking.status !== "CHECKED_IN") {
        throw serviceError("INVALID_TRANSITION", "Sengketa tidak dapat dibuka pada status booking ini.");
      }
      const holdNote =
        booking.status === "CHECKED_IN" && booking.checkInAt
          ? ` (check-in ${formatDateTime(booking.checkInAt)})`
          : "";
      await applyBookingTransition(tx, {
        booking,
        to: "DISPUTED",
        actor: { type: actorType, id: actor.id },
        reason: `${input.category}: ${input.description.slice(0, 300)}`,
        idempotencyKey: input.idempotencyKey,
        now,
      });
      const inserted = await tx
        .insert(disputes)
        .values({
          bookingId: booking.id,
          openedBy: actor.id,
          category: input.category,
          description: `${input.description}${holdNote}`,
          status: "OPEN",
          createdAt: now,
        })
        .returning({ id: disputes.id });
      const disputeId = inserted[0]?.id;
      if (!disputeId) {
        throw serviceError("INVALID_OPERATION", "Sengketa gagal disimpan.");
      }
      const counterpartyId = isTenant ? listing.ownerId : booking.tenantId;
      if (counterpartyId) {
        await notify(tx, {
          userId: counterpartyId,
          type: "DISPUTE_OPENED",
          title: "Sengketa dibuka",
          body: `Sengketa untuk ${listing.title} telah dibuka dan dana tetap ditahan sampai admin memutuskan.`,
          now,
        });
      }
      await notifyAdmins(tx, {
        type: "DISPUTE_OPENED",
        title: "Sengketa baru menunggu keputusan",
        body: `Sengketa kategori ${input.category} untuk ${listing.title} menunggu review admin.`,
        now,
      });
      return { disputeId, bookingId: booking.id };
    });
  });
}

export async function resolveDispute(
  actor: ActorRef,
  rawInput: unknown,
): Promise<ActionResult<{ disputeId: string; bookingId: string; bookingStatus: string }>> {
  return runService(async () => {
    if (actor.role !== "ADMIN") {
      throw serviceError("FORBIDDEN", "Hanya admin yang dapat memutuskan sengketa.");
    }
    const parsed = resolveDisputeSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw serviceError("VALIDATION_ERROR", "Data keputusan belum valid.", zodFieldErrors(parsed.error.issues));
    }
    const input = parsed.data;
    const now = await demoClock.now();
    const to = input.decision === "REFUND" ? "REFUNDED" : "COMPLETED";
    return getDb().transaction(async (tx) => {
      const disputeRows = await tx.select().from(disputes).where(eq(disputes.id, input.disputeId)).limit(1).for("update");
      const dispute = disputeRows[0];
      if (!dispute) {
        throw serviceError("NOT_FOUND", "Sengketa tidak ditemukan.");
      }
      const { booking, listing } = await lockBooking(tx, dispute.bookingId);
      const replayed = await assertTransitionReplay(tx, {
        bookingId: booking.id,
        idempotencyKey: input.idempotencyKey,
        to,
        actorType: "ADMIN",
        actorId: actor.id,
      });
      if (replayed) {
        return { disputeId: dispute.id, bookingId: booking.id, bookingStatus: booking.status };
      }
      if (dispute.status !== "OPEN" && dispute.status !== "UNDER_REVIEW") {
        throw serviceError("INVALID_OPERATION", "Sengketa ini sudah diputuskan.");
      }
      if (booking.status !== "DISPUTED") {
        throw serviceError("INVALID_TRANSITION", "Booking tidak sedang dalam status sengketa.");
      }
      const balance = await heldBalanceFor(tx, booking.id);
      if (balance <= 0) {
        throw serviceError("INSUFFICIENT_HELD_BALANCE", "Tidak ada saldo dana ditahan untuk diselesaikan.");
      }
      await applyBookingTransition(tx, {
        booking,
        to,
        actor: { type: "ADMIN", id: actor.id },
        reason: input.resolutionNote,
        idempotencyKey: input.idempotencyKey,
        now,
      });
      await addEscrowEntry(tx, {
        bookingId: booking.id,
        type: input.decision === "REFUND" ? "REFUND" : "RELEASE",
        amount: balance,
        direction: "OUT",
        reference: input.decision === "REFUND" ? `refund:${booking.id}` : `release:${booking.id}`,
        reason: input.resolutionNote,
        now,
      });
      await tx
        .update(disputes)
        .set({
          status: input.decision === "REFUND" ? "RESOLVED_REFUND" : "RESOLVED_RELEASE",
          resolutionNote: input.resolutionNote,
          resolvedBy: actor.id,
          resolvedAt: now,
        })
        .where(eq(disputes.id, dispute.id));
      const summaryBody =
        input.decision === "REFUND"
          ? `Admin memutuskan refund penuh untuk ${listing.title}. Dana simulasi dikembalikan ke pencari.`
          : `Admin memutuskan pelepasan dana untuk ${listing.title}. Dana simulasi dilepas ke pemilik.`;
      await notify(tx, {
        userId: booking.tenantId,
        type: "DISPUTE_RESOLVED",
        title: "Sengketa diputuskan",
        body: summaryBody,
        now,
      });
      if (listing.ownerId) {
        await notify(tx, {
          userId: listing.ownerId,
          type: "DISPUTE_RESOLVED",
          title: "Sengketa diputuskan",
          body: summaryBody,
          now,
        });
      }
      return { disputeId: dispute.id, bookingId: booking.id, bookingStatus: to };
    });
  });
}

// Re-exported so callers can reuse the holding status list without reaching into domain.
export { HOLDING_BOOKING_STATUSES };
