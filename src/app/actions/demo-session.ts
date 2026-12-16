"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { DEMO_PERSONA_COOKIE_MAX_AGE_SECONDS } from "@/domain/config";
import { selectPersonaInputSchema } from "@/lib/validation/persona";
import { DEMO_PERSONA_COOKIE } from "@/server/demo-session";
import { selectDemoPersona } from "@/server/services/demo-personas";

export async function selectPersonaAction(formData: FormData): Promise<void> {
  const parsed = selectPersonaInputSchema.safeParse({
    personaId: formData.get("personaId"),
  });

  if (!parsed.success) {
    redirect("/demo?error=invalid");
  }

  const result = await selectDemoPersona(parsed.data);
  if (!result.ok) {
    redirect("/demo?error=not_found");
  }

  const cookieStore = await cookies();
  cookieStore.set(DEMO_PERSONA_COOKIE, result.data.id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: DEMO_PERSONA_COOKIE_MAX_AGE_SECONDS,
  });

  redirect("/demo");
}
