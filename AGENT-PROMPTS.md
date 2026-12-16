# Prompt untuk Coding Agent

Gunakan prompt sesuai tool. Jangan meminta agent membangun seluruh aplikasi sekaligus. Minta agent membaca dokumen, memilih satu slice, lalu mengerjakannya sampai quality gate.

## 1. Prompt awal — Antigravity

```text
You are the senior engineer responsible for implementing this repository's demo product.

First, inspect the repository structure and read these files in order:
1. AGENTS.md
2. GEMINI.md
3. README.md
4. docs/01-prd.md
5. docs/03-state-machine.md
6. docs/05-business-rules.md
7. docs/10-build-plan.md
8. docs/OPEN-QUESTIONS.md

Do not write code yet.

Your first response must contain:
- A concise summary of the product and the demo boundary.
- The current repository state (existing code, missing code, and actual package/tooling versions).
- The single next build slice recommended by docs/10-build-plan.md.
- The exact documents needed for that slice.
- Any contradictions or blocking questions you found.
- A short implementation plan and test plan.

Important constraints:
- Do not invent product decisions, business rules, real listings, addresses, or coordinates.
- Do not call the demo ledger a real escrow service.
- Do not implement real payments, KYC, auth, WhatsApp, or email.
- Do not let an LLM decide listing eligibility or invent listing facts.
- Do not change docs unless explicitly asked.
- Work on one slice only. Wait for approval before implementing if the next step changes architecture or resolves an open product decision.
```

## 2. Prompt awal — OpenCode

```text
Act as a pragmatic senior full-stack engineer. The repository contains the product specification for a student kos marketplace demo.

Before implementation, read:
- AGENTS.md
- README.md
- docs/01-prd.md
- docs/03-state-machine.md
- docs/05-business-rules.md
- docs/07-tech-stack.md
- docs/10-build-plan.md
- docs/OPEN-QUESTIONS.md

Inspect the actual repository and package versions. Do not assume the codebase is empty and do not overwrite existing work.

Do not start coding immediately. Report:
1. What already exists and what is missing.
2. The next single slice from the build plan.
3. Relevant domain rules and invariants.
4. Any unresolved decision that blocks the slice.
5. A minimal implementation plan with tests.

Strict rules:
- Booking status changes only through transition() in the booking state machine.
- Use clock.now() for domain/service time.
- Store money as integer rupiah.
- Keep business logic out of UI and route handlers.
- LLM parses natural language only; deterministic code evaluates matches.
- Use Zod at server boundaries.
- No real payment, payout, KYC, or messaging integrations.
- No new dependencies unless docs/07-tech-stack.md allows them or approval is requested.
- Do not invent data or silently resolve open questions.
- Do not edit docs without permission.

After the report, wait for approval to implement the proposed slice.
```

## 3. Prompt implementasi satu slice

```text
Implement only this approved slice: [SLICE NAME / NUMBER].

Before editing, re-read the slice's referenced documents in docs/10-build-plan.md and confirm the relevant rules in docs/03-state-machine.md and docs/05-business-rules.md.

Requirements:
- Inspect existing patterns before creating new abstractions.
- Write or update domain tests first.
- Keep domain logic pure and UI thin.
- Validate all server inputs with Zod.
- Use database transactions for related booking events and ledger entries.
- Preserve existing naming and architecture unless there is a concrete reason to change them.
- Do not implement unrelated features or refactor unrelated files.
- If a required decision is unresolved, stop and report it rather than guessing.

At completion, run and report the real output of:
- pnpm typecheck
- pnpm lint
- pnpm test

Also report files changed, behavior implemented, tests added, known limitations, and the exact next slice. Do not claim a command passed if it was not run.
```

## 4. Prompt review / audit

```text
Review the current implementation against the project documentation. Do not modify files yet.

Check specifically:
- Booking transitions match docs/03-state-machine.md.
- Business rules and default timers match docs/05-business-rules.md.
- ERD and migrations match docs/04-erd.md.
- Search parsing and deterministic matching match docs/06-search-spec.md.
- API boundaries match docs/08-api-contract.md.
- No real payment/KYC/messaging integration exists.
- No invented listing facts or coordinates exist.
- Idempotency, concurrency, and dispute release-blocking are tested.

Return findings ordered by severity, with file paths and line references. Distinguish confirmed bugs from missing tests and documentation ambiguities. Do not perform broad rewrites.
```

## 5. Cara pakai yang disarankan

1. Tempatkan folder `docs/` dan file instruksi di root repository.
2. Jalankan prompt awal di agent pilihanmu.
3. Periksa apakah agent memahami scope dan tidak mengarang keputusan.
4. Setujui satu slice dari build plan.
5. Jalankan prompt implementasi slice.
6. Setelah selesai, jalankan prompt review sebelum lanjut ke slice berikutnya.

Jangan memberikan prompt “build the entire platform” sekaligus. Itu cenderung menghasilkan banyak UI dan file, tetapi lifecycle booking, ledger, dan edge case belum tentu benar.
