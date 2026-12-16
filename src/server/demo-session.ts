import { cookies } from "next/headers";
import { personaIdSchema } from "@/lib/validation/persona";

export const DEMO_PERSONA_COOKIE = "kos_demo_persona";

// Cookie is client-controlled, so the value is always re-validated and
// resolved against the users table before it is trusted.
export async function readDemoPersonaId(): Promise<string | null> {
  const store = await cookies();
  const parsed = personaIdSchema.safeParse(store.get(DEMO_PERSONA_COOKIE)?.value);
  return parsed.success ? parsed.data : null;
}
