import { z } from "zod";

export const personaIdSchema = z.uuid();

export const selectPersonaInputSchema = z.object({
  personaId: personaIdSchema,
});

export type SelectPersonaInput = z.infer<typeof selectPersonaInputSchema>;
