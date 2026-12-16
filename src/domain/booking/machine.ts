import type { ActorType, BookingStatus } from "../../server/db/schema.ts";

export type BookingActor = {
  type: ActorType;
  id: string;
};

export type TransitionCommand = {
  bookingId: string;
  to: BookingStatus;
  actor: BookingActor;
  reason?: string;
  idempotencyKey: string;
  now: Date;
};

export type TransitionEvent = {
  bookingId: string;
  fromStatus: BookingStatus;
  toStatus: BookingStatus;
  actorType: ActorType;
  actorId: string | null;
  reason: string | null;
  idempotencyKey: string;
  createdAt: Date;
};

export type TransitionResult =
  | { ok: true; from: BookingStatus; to: BookingStatus; event: TransitionEvent }
  | { ok: false; code: "INVALID_TRANSITION" | "VALIDATION_ERROR"; message: string };

export const BOOKING_STATUSES: readonly BookingStatus[] = [
  "PENDING_GUARDIAN",
  "PENDING_OWNER",
  "PENDING_PAYMENT",
  "CONFIRMED",
  "WAITING_MOVE_IN",
  "CHECKED_IN",
  "DISPUTED",
  "COMPLETED",
  "CANCELLED",
  "REFUNDED",
  "REJECTED",
  "EXPIRED",
] as const;

export const TERMINAL_BOOKING_STATUSES: readonly BookingStatus[] = [
  "COMPLETED",
  "CANCELLED",
  "REFUNDED",
  "REJECTED",
  "EXPIRED",
] as const;

export const HOLDING_BOOKING_STATUSES: readonly BookingStatus[] = [
  "PENDING_PAYMENT",
  "CONFIRMED",
  "WAITING_MOVE_IN",
  "CHECKED_IN",
  "DISPUTED",
] as const;

// Source of truth: docs/03-state-machine.md section 4.
const TRANSITIONS: Record<BookingStatus, Partial<Record<BookingStatus, readonly ActorType[]>>> = {
  PENDING_GUARDIAN: {
    PENDING_OWNER: ["GUARDIAN", "SYSTEM"],
    CANCELLED: ["GUARDIAN", "TENANT", "SYSTEM"],
  },
  PENDING_OWNER: {
    PENDING_PAYMENT: ["OWNER"],
    REJECTED: ["OWNER"],
    EXPIRED: ["SYSTEM"],
  },
  PENDING_PAYMENT: {
    CONFIRMED: ["TENANT", "SYSTEM"],
    EXPIRED: ["SYSTEM"],
    CANCELLED: ["TENANT", "SYSTEM"],
  },
  CONFIRMED: {
    WAITING_MOVE_IN: ["TENANT"],
    REFUNDED: ["ADMIN", "SYSTEM"],
    DISPUTED: ["TENANT", "OWNER", "ADMIN"],
  },
  WAITING_MOVE_IN: {
    CHECKED_IN: ["TENANT"],
    COMPLETED: ["SYSTEM"],
    REFUNDED: ["ADMIN"],
    DISPUTED: ["TENANT", "OWNER", "ADMIN"],
  },
  CHECKED_IN: {
    COMPLETED: ["SYSTEM"],
    DISPUTED: ["TENANT", "OWNER", "ADMIN"],
  },
  DISPUTED: {
    REFUNDED: ["ADMIN"],
    COMPLETED: ["ADMIN"],
  },
  COMPLETED: {},
  CANCELLED: {},
  REFUNDED: {},
  REJECTED: {},
  EXPIRED: {},
};

export function isTerminalStatus(status: BookingStatus): boolean {
  return TERMINAL_BOOKING_STATUSES.includes(status);
}

export function isHoldingStatus(status: BookingStatus): boolean {
  return HOLDING_BOOKING_STATUSES.includes(status);
}

export function allowedActorsFor(
  from: BookingStatus,
  to: BookingStatus,
): readonly ActorType[] | null {
  return TRANSITIONS[from][to] ?? null;
}

export function canTransition(
  from: BookingStatus,
  to: BookingStatus,
  actorType?: ActorType,
): boolean {
  const actors = TRANSITIONS[from][to];
  if (!actors) {
    return false;
  }
  return actorType ? actors.includes(actorType) : true;
}

/**
 * Pure transition check. Services persist the returned event and ledger side effects
 * inside one database transaction; this function never touches the database or clock.
 */
export function transition(
  currentStatus: BookingStatus,
  command: TransitionCommand,
): TransitionResult {
  if (!command.idempotencyKey || command.idempotencyKey.length < 8) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: "Idempotency key tidak valid.",
    };
  }
  if (!(command.now instanceof Date) || Number.isNaN(command.now.getTime())) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: "Waktu transisi tidak valid.",
    };
  }
  if (isTerminalStatus(currentStatus)) {
    return {
      ok: false,
      code: "INVALID_TRANSITION",
      message: `Booking berstatus terminal ${currentStatus} tidak dapat berpindah status.`,
    };
  }
  const allowedActors = TRANSITIONS[currentStatus][command.to];
  if (!allowedActors) {
    return {
      ok: false,
      code: "INVALID_TRANSITION",
      message: `Transisi ${currentStatus} -> ${command.to} tidak diizinkan.`,
    };
  }
  if (!allowedActors.includes(command.actor.type)) {
    return {
      ok: false,
      code: "INVALID_TRANSITION",
      message: `Aktor ${command.actor.type} tidak diizinkan untuk transisi ${currentStatus} -> ${command.to}.`,
    };
  }
  const reason = command.reason?.trim() ? command.reason.trim() : null;
  return {
    ok: true,
    from: currentStatus,
    to: command.to,
    event: {
      bookingId: command.bookingId,
      fromStatus: currentStatus,
      toStatus: command.to,
      actorType: command.actor.type,
      actorId: command.actor.type === "SYSTEM" ? null : command.actor.id,
      reason,
      idempotencyKey: command.idempotencyKey,
      createdAt: new Date(command.now.getTime()),
    },
  };
}
