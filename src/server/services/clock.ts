import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { demoClock as demoClockTable, demoClockChanges } from "@/server/db/schema";
import { DEMO_CLOCK_MAX_ADVANCE_MINUTES } from "@/domain/config";
import { addMinutes } from "@/domain/time";
import { advanceClockSchema } from "@/lib/validation/marketplace";
import type { ActionResult } from "@/lib/errors/result";
import type { ActorRef } from "@/server/services/actor";
import { runService, serviceError, zodFieldErrors } from "@/server/services/errors";
import { runDueJobs, type DueJobsSummary } from "@/server/services/jobs";

export type AdvanceClockResult = {
  demoNow: Date;
  changed: boolean;
  jobs: DueJobsSummary | null;
};

export async function advanceDemoClock(
  actor: ActorRef,
  rawInput: unknown,
): Promise<ActionResult<AdvanceClockResult>> {
  return runService(async () => {
    if (actor.role !== "ADMIN") {
      throw serviceError("FORBIDDEN", "Hanya admin demo yang dapat memajukan jam demo.");
    }
    const parsed = advanceClockSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw serviceError("VALIDATION_ERROR", "Data kemajuan jam belum valid.", zodFieldErrors(parsed.error.issues));
    }
    const input = parsed.data;
    const outcome = await getDb().transaction(async (tx) => {
      const clockRows = await tx.select().from(demoClockTable).where(eq(demoClockTable.id, 1)).limit(1).for("update");
      const clockRow = clockRows[0];
      if (!clockRow) {
        throw serviceError("NOT_FOUND", "Jam demo belum di-seed.");
      }
      const inserted = await tx
        .insert(demoClockChanges)
        .values({
          idempotencyKey: input.idempotencyKey,
          minutes: input.minutes,
          // Placeholder overwritten below; required not-null column.
          resultingNow: clockRow.demoNow,
          createdAt: clockRow.demoNow,
        })
        .onConflictDoNothing()
        .returning({ idempotencyKey: demoClockChanges.idempotencyKey });
      if (!inserted[0]) {
        const existing = await tx
          .select()
          .from(demoClockChanges)
          .where(eq(demoClockChanges.idempotencyKey, input.idempotencyKey))
          .limit(1);
        const row = existing[0];
        if (!row || row.minutes !== input.minutes) {
          throw serviceError("IDEMPOTENCY_CONFLICT", "Idempotency key sudah dipakai untuk perubahan jam lain.");
        }
        return { demoNow: row.resultingNow, changed: false as const };
      }
      const newNow = addMinutes(clockRow.demoNow, input.minutes);
      await tx.update(demoClockTable).set({ demoNow: newNow }).where(eq(demoClockTable.id, 1));
      await tx
        .update(demoClockChanges)
        .set({ resultingNow: newNow, createdAt: clockRow.demoNow })
        .where(eq(demoClockChanges.idempotencyKey, input.idempotencyKey));
      return { demoNow: newNow, changed: true as const };
    });
    if (!outcome.changed) {
      return { demoNow: outcome.demoNow, changed: false, jobs: null };
    }
    const jobs = await runDueJobs(outcome.demoNow);
    return { demoNow: outcome.demoNow, changed: true, jobs };
  });
}

export { DEMO_CLOCK_MAX_ADVANCE_MINUTES };
