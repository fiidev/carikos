import { describe, expect, it } from "vitest";
import { BOOKING_STATUSES, canTransition, isTerminalStatus, transition } from "./machine.ts";
import type { BookingStatus } from "@/server/db/schema";

const NOW = new Date("2026-12-16T03:00:00.000Z");
const ACTOR = { type: "TENANT" as const, id: "11111111-1111-4111-8111-111111111111" };

const ALLOWED: ReadonlyArray<[BookingStatus, BookingStatus, ReadonlyArray<string>]> = [
  ["PENDING_GUARDIAN", "PENDING_OWNER", ["GUARDIAN", "SYSTEM"]],
  ["PENDING_GUARDIAN", "CANCELLED", ["GUARDIAN", "TENANT", "SYSTEM"]],
  ["PENDING_OWNER", "PENDING_PAYMENT", ["OWNER"]],
  ["PENDING_OWNER", "REJECTED", ["OWNER"]],
  ["PENDING_OWNER", "EXPIRED", ["SYSTEM"]],
  ["PENDING_PAYMENT", "CONFIRMED", ["TENANT", "SYSTEM"]],
  ["PENDING_PAYMENT", "EXPIRED", ["SYSTEM"]],
  ["PENDING_PAYMENT", "CANCELLED", ["TENANT", "SYSTEM"]],
  ["CONFIRMED", "WAITING_MOVE_IN", ["TENANT"]],
  ["CONFIRMED", "REFUNDED", ["ADMIN", "SYSTEM"]],
  ["CONFIRMED", "DISPUTED", ["TENANT", "OWNER", "ADMIN"]],
  ["WAITING_MOVE_IN", "CHECKED_IN", ["TENANT"]],
  ["WAITING_MOVE_IN", "COMPLETED", ["SYSTEM"]],
  ["WAITING_MOVE_IN", "REFUNDED", ["ADMIN"]],
  ["WAITING_MOVE_IN", "DISPUTED", ["TENANT", "OWNER", "ADMIN"]],
  ["CHECKED_IN", "COMPLETED", ["SYSTEM"]],
  ["CHECKED_IN", "DISPUTED", ["TENANT", "OWNER", "ADMIN"]],
  ["DISPUTED", "REFUNDED", ["ADMIN"]],
  ["DISPUTED", "COMPLETED", ["ADMIN"]],
];

describe("booking transition table (docs/03-state-machine.md)", () => {
  it("allows every documented transition for each permitted actor", () => {
    for (const [from, to, actors] of ALLOWED) {
      for (const actorType of actors) {
        const result = transition(from, {
          bookingId: "b1",
          to,
          actor: { type: actorType as typeof ACTOR.type, id: "actor-id" },
          idempotencyKey: `key-${from}-${to}-${actorType}`,
          now: NOW,
        });
        expect(result.ok, `${from} -> ${to} by ${actorType}`).toBe(true);
        if (result.ok) {
          expect(result.from).toBe(from);
          expect(result.to).toBe(to);
          expect(result.event.fromStatus).toBe(from);
          expect(result.event.toStatus).toBe(to);
          expect(result.event.actorType).toBe(actorType);
          expect(result.event.actorId).toBe(actorType === "SYSTEM" ? null : "actor-id");
        }
      }
    }
  });

  it("rejects every transition not present in the table", () => {
    const allowedSet = new Set(ALLOWED.map(([from, to]) => `${from}->${to}`));
    for (const from of BOOKING_STATUSES) {
      for (const to of BOOKING_STATUSES) {
        if (allowedSet.has(`${from}->${to}`)) {
          continue;
        }
        for (const actorType of ["TENANT", "OWNER", "GUARDIAN", "ADMIN", "SYSTEM"] as const) {
          const result = transition(from, {
            bookingId: "b1",
            to,
            actor: { type: actorType, id: "actor-id" },
            idempotencyKey: `key-${from}-${to}-${actorType}`,
            now: NOW,
          });
          expect(result.ok, `${from} -> ${to} by ${actorType} should be rejected`).toBe(false);
          if (!result.ok) {
            expect(result.code).toBe("INVALID_TRANSITION");
          }
        }
      }
    }
  });

  it("rejects a disallowed actor on an otherwise valid transition", () => {
    const result = transition("PENDING_OWNER", {
      bookingId: "b1",
      to: "PENDING_PAYMENT",
      actor: ACTOR,
      idempotencyKey: "key-tenant-cannot-accept",
      now: NOW,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("INVALID_TRANSITION");
    }
    expect(canTransition("PENDING_OWNER", "PENDING_PAYMENT", "OWNER")).toBe(true);
    expect(canTransition("PENDING_OWNER", "PENDING_PAYMENT", "TENANT")).toBe(false);
  });

  it.each([["COMPLETED"], ["CANCELLED"], ["REFUNDED"], ["REJECTED"], ["EXPIRED"]] as const)(
    "treats %s as terminal",
    (status) => {
      expect(isTerminalStatus(status)).toBe(true);
      const result = transition(status, {
        bookingId: "b1",
        to: "COMPLETED",
        actor: { type: "ADMIN", id: "admin" },
        idempotencyKey: "key-terminal",
        now: NOW,
      });
      expect(result.ok).toBe(false);
    },
  );

  it("validates idempotency key and timestamp", () => {
    const shortKey = transition("PENDING_OWNER", {
      bookingId: "b1",
      to: "PENDING_PAYMENT",
      actor: { type: "OWNER", id: "owner" },
      idempotencyKey: "abc",
      now: NOW,
    });
    expect(shortKey.ok).toBe(false);
    if (!shortKey.ok) {
      expect(shortKey.code).toBe("VALIDATION_ERROR");
    }
    const badDate = transition("PENDING_OWNER", {
      bookingId: "b1",
      to: "PENDING_PAYMENT",
      actor: { type: "OWNER", id: "owner" },
      idempotencyKey: "valid-key-123",
      now: new Date("not-a-date"),
    });
    expect(badDate.ok).toBe(false);
  });

  it("is pure: does not mutate inputs and copies the clock", () => {
    const command = {
      bookingId: "b1",
      to: "PENDING_PAYMENT" as const,
      actor: { type: "OWNER" as const, id: "owner" },
      reason: "  kamar tersedia  ",
      idempotencyKey: "valid-key-123",
      now: NOW,
    };
    const result = transition("PENDING_OWNER", command);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.event.reason).toBe("kamar tersedia");
      expect(result.event.createdAt).not.toBe(NOW);
      expect(result.event.createdAt.getTime()).toBe(NOW.getTime());
    }
    expect(command.reason).toBe("  kamar tersedia  ");
  });
});
