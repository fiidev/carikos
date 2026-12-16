import { z } from "zod";

const databaseUrlSchema = z
  .string()
  .min(1)
  .refine(
    (value) => value.startsWith("postgres://") || value.startsWith("postgresql://"),
    "DATABASE_URL must be a postgres connection URL",
  );

const serverEnvSchema = z.object({
  DATABASE_URL: databaseUrlSchema,
});

export function getDatabaseUrl(): string {
  return serverEnvSchema.parse({ DATABASE_URL: process.env.DATABASE_URL }).DATABASE_URL;
}
