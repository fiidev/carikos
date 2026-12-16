"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { DEMO_PERSONA_COOKIE_MAX_AGE_SECONDS } from "@/domain/config";
import { urlWithResult } from "@/lib/action-utils";
import { fail } from "@/lib/errors/result";
import { safeInternalPath } from "@/lib/validation/marketplace";
import { selectPersonaInputSchema } from "@/lib/validation/persona";
import { DEMO_PERSONA_COOKIE } from "@/server/demo-session";
import { selectDemoPersona } from "@/server/services/demo-personas";

export async function selectPersonaAction(formData: FormData): Promise<void> {
  const nextPath = safeInternalPath(formData.get("next"), "/demo");
  const parsed = selectPersonaInputSchema.safeParse({
    personaId: formData.get("personaId"),
  });

  if (!parsed.success) {
    redirect(urlWithResult("/demo", fail("VALIDATION_ERROR", "Persona tidak valid.")));
  }

  const result = await selectDemoPersona(parsed.data);
  if (!result.ok) {
    redirect(urlWithResult("/demo", result));
  }

  const cookieStore = await cookies();
  cookieStore.set(DEMO_PERSONA_COOKIE, result.data.id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: DEMO_PERSONA_COOKIE_MAX_AGE_SECONDS,
  });

  redirect(urlWithResult(nextPath, result, "PERSONA_SELECTED"));
}

/** Clears the persona cookie and returns to the selector. */
export async function clearPersonaAction(_formData: FormData): Promise<void> {
  void _formData;
  const cookieStore = await cookies();
  cookieStore.delete(DEMO_PERSONA_COOKIE);
  redirect("/demo");
}
