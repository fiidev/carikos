import { fail, ok, type ActionResult } from "@/lib/errors/result";

export type ServiceErrorCode =
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "INVALID_TRANSITION"
  | "ROOM_UNAVAILABLE"
  | "DEADLINE_PASSED"
  | "TOO_EARLY"
  | "PAYMENT_NOT_READY"
  | "INSUFFICIENT_HELD_BALANCE"
  | "DISPUTE_ACTIVE"
  | "IDEMPOTENCY_CONFLICT"
  | "INVALID_OPERATION";

export class ServiceError extends Error {
  readonly code: ServiceErrorCode;
  readonly fieldErrors?: Record<string, string[]>;

  constructor(code: ServiceErrorCode, message: string, fieldErrors?: Record<string, string[]>) {
    super(message);
    this.name = "ServiceError";
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export function serviceError(
  code: ServiceErrorCode,
  message: string,
  fieldErrors?: Record<string, string[]>,
): ServiceError {
  return new ServiceError(code, message, fieldErrors);
}

/**
 * Wraps a transactional service body. ServiceError becomes the standard
 * ActionResult error shape; unexpected errors are rethrown by callers.
 */
export async function runService<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return ok(await fn());
  } catch (error) {
    if (error instanceof ServiceError) {
      return fail(error.code, error.message, error.fieldErrors);
    }
    throw error;
  }
}

export function zodFieldErrors(issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const issue of issues) {
    const key = issue.path.map(String).join(".") || "_form";
    result[key] = result[key] ?? [];
    result[key].push(issue.message);
  }
  return result;
}
