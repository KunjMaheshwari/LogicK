# LogicK

**LogicK** is an AI-powered Next.js application builder. Users describe an application or iterative change, and LogicK orchestrates a durable background Gemini coding agent inside an isolated E2B cloud sandbox, persists generated code and conversation history in PostgreSQL, and renders a live preview alongside a syntax-highlighted code explorer.

---

## System Architecture

```text
Browser (Next.js 16 App Router + React Query)
   │  Prompt / Follow-up (2s polling while generation is active)
   ▼
Next.js Server Actions (createProject / createMessages)
   ├── 1. Auth & Ownership  ──► Clerk session + auto-onboarded PostgreSQL User
   ├── 2. Credit Metering   ──► Atomic PostgreSQL UPSERT on "Usage" (no lost updates)
   ├── 3. Persistence       ──► Write Project / User Message (compensating cleanup on failure)
   └── 4. Async Dispatch    ──► inngest.send("code-agent/run", { value, projectId })
                                      │
                                      ▼
Inngest Durable Function (code-agent · retries: 2 · concurrency: 1 per projectId)
   ├── Step 1: create-sandbox   ──► Provision isolated E2B microVM (Next.js 16 + shadcn)
   ├── Step 2: load-context     ──► Load recent messages + latest Fragment.files
   ├── Step 3: code-agent       ──► Hydrate prior files -> Gemini 2.5 Flash (@inngest/agent-kit)
   │                                Tools: createOrUpdateFiles, readFiles, terminal
   ├── Step 4: prepare-runtime  ──► Sync files -> HTTP healthcheck on sandbox port 3000
   ├── Step 5: generate-meta    ──► Extract <task_summary> & fragment title
   ├── Step 6: save-result      ──► Persist ASSISTANT Message + Fragment (sandboxUrl, files JSON)
   └── onFailure                ──► Persist ERROR Message once retries are exhausted
```

---

## Core System Design Decisions

- **Durable Async Execution (`src/inngest/functions.js`)**: AI generation never runs in request-response HTTP handlers. Every phase is a memoized Inngest step (`Sandbox.connect(sandboxId)` on replay) with per-project concurrency (`limit: 1`) to prevent overlapping runs and duplicate sandbox leaks.
- **Multi-Turn File Hydration (`src/inngest/code-agent-runner.js`)**: Before each follow-up turn, the latest `Fragment.files` snapshot is restored into the sandbox and agent state so iterative prompts modify existing code instead of starting from scratch.
- **Atomic Credit Metering (`src/lib/usage-store.js`)**: Credits are enforced via a single PostgreSQL `INSERT ... ON CONFLICT ("key") DO UPDATE ... WHERE ... RETURNING` query—eliminating concurrent over-spend and unique-key races—with automatic credit refunds and orphan record cleanup if event dispatch fails.
- **Defense-in-Depth Sandbox Guardrails**: Untrusted code runs inside remote E2B Firecracker microVMs without host secrets. Tool inputs enforce relative-only normalized paths (blocking traversal/null bytes), POSIX shell quoting, forbidden dev/build/destructive command blocking, and strict `https:` preview URL validation.
- **Relational Data Model (`prisma/schema.prisma`)**: `User (1) → (N) Project (1) → (N) Message (1) → (0..1) Fragment` with cascading deletes and a standalone `Usage` table for windowed rate limiting.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| Frontend | Next.js 16 (App Router, Turbopack), React 19, Tailwind CSS v4, Radix UI / shadcn, TanStack Query |
| Backend & DB | Next.js Server Actions, Prisma ORM, PostgreSQL |
| Auth & Billing | Clerk (`@clerk/nextjs`) + Clerk Middleware (`src/proxy.js`) |
| AI & Execution | Inngest, `@inngest/agent-kit`, Google Gemini (`gemini-2.5-flash`), E2B Code Interpreter |

---

## Quick Start

```bash
# 1. Install dependencies & generate Prisma Client
npm install

# 2. Configure environment variables (PostgreSQL, Clerk, Gemini, E2B)
cp .env.example .env

# 3. Start local PostgreSQL and apply migrations
npm run db:up
npx prisma migrate deploy

# 4. Run Next.js and Inngest Dev Server
npm run dev
npx inngest-cli@latest dev
```

## Key Commands

- `npm run dev` — Start Next.js dev server (`npm run dev:db` to also start Docker Postgres)
- `npm run build` / `npm run start` — Production build and server
- `npm test` — Run unit, security, and live PostgreSQL concurrency tests (`node:test`)
- `npm run lint` — Run ESLint
- `npm run smoke:integration` — Live end-to-end DB + Gemini + E2B smoke test

## Documentation

- [AGENTS.md](./AGENTS.md) — Architectural invariants and coding conventions
- [PROJECT_AUDIT.md](./PROJECT_AUDIT.md) — Initial codebase audit
- [IMPLEMENTATION_REPORT.md](./IMPLEMENTATION_REPORT.md) — Remediation summary
- [PRODUCTION_READINESS_REVIEW.md](./PRODUCTION_READINESS_REVIEW.md) — Independent principal review
- [REAL_WORLD_VALIDATION.md](./REAL_WORLD_VALIDATION.md) — Live service & QA validation results
- [TESTING.md](./TESTING.md) — Test suite guide
