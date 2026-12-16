import type { ActionResult } from "@/lib/errors/result";
import { safeInternalPath } from "@/lib/validation/marketplace";

export function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export function formTrimmed(formData: FormData, key: string): string | null {
  const value = formString(formData, key).trim();
  return value === "" ? null : value;
}

export function formList(formData: FormData, key: string): string[] {
  return formData
    .getAll(key)
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .filter((value) => value !== "");
}

export function redirectTarget(formData: FormData, fallback: string): string {
  return safeInternalPath(formData.get("redirectTo"), fallback);
}

/** Builds the post-action URL, clearing stale flash params and setting the new one. */
export function urlWithResult(url: string, result: ActionResult<unknown>, noticeCode?: string): string {
  const [withoutHash, hash] = url.split("#");
  const [path, query] = withoutHash.split("?");
  const params = new URLSearchParams(query ?? "");
  params.delete("error");
  params.delete("notice");
  if (!result.ok) {
    params.set("error", result.error.code);
  } else if (noticeCode) {
    params.set("notice", noticeCode);
  }
  const search = params.toString();
  return `${path}${search ? `?${search}` : ""}${hash ? `#${hash}` : ""}`;
}

export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}
