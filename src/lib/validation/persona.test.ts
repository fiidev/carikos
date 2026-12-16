import { describe, expect, it } from "vitest";
import { selectPersonaInputSchema } from "./persona";

describe("selectPersonaInputSchema", () => {
  it("accepts a seeded persona UUID", () => {
    const result = selectPersonaInputSchema.safeParse({
      personaId: "11111111-1111-4111-8111-111111111111",
    });
    expect(result.success).toBe(true);
  });

  it.each([
    ["missing value", {}],
    ["non-uuid text", { personaId: "admin" }],
    ["null", { personaId: null }],
    ["number", { personaId: 42 }],
  ])("rejects %s", (_label, input) => {
    expect(selectPersonaInputSchema.safeParse(input).success).toBe(false);
  });
});
