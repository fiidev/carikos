#!/usr/bin/env node
/**
 * Repeatable Malang dataset importer.
 *
 *   node scripts/import-malang.ts
 *   node scripts/import-malang.ts --file ../data/kos-malang.json
 *
 * Reads the scraped dataset outside the app, validates every record, and upserts
 * imported (unverified, non-bookable) Malang listings with provenance preserved.
 * Safe to rerun: existing imported rows are updated in place, never duplicated.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { closeDb, getDb } from "../src/server/db/index.ts";
import { importMalangDataset } from "../seed/import-malang.ts";

if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

function parseArgs(argv: string[]): { file?: string } {
  const args: { file?: string } = {};
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === "--file" && argv[index + 1]) {
      args.file = path.resolve(process.cwd(), argv[index + 1]);
      index += 1;
    }
  }
  return args;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const summary = await importMalangDataset({
    db: getDb(),
    datasetPath: args.file,
    now: new Date(),
    log: (message) => console.log(message),
  });
  if (summary.errors.length > 0) {
    console.log(`Catatan impor (${summary.errors.length}):`);
    for (const error of summary.errors.slice(0, 10)) {
      console.log(`- ${error}`);
    }
  }
  if (!summary.datasetFound) {
    console.log("Tidak ada dataset untuk diimpor. Jalankan tools/scrape_kos_malang.py terlebih dahulu.");
  }
}

main()
  .catch((error: unknown) => {
    console.error("Impor gagal:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
