# LogicK — Engineering Audit Report

> **Audit Scope:** Full-repository reconnaissance of `LogicK` (Next.js 16 App Router AI Code Generation Platform)  
> **Status:** Pre-remediation baseline audit

---

## 1. Project Overview

**LogicK** is an AI-powered Next.js application builder (in the spirit of v0.dev and bolt.new). Users authenticate via Clerk, describe an application they want to build from the landing dashboard or continue iterating inside a split-pane project workspace, and LogicK orchestrates a background AI coding agent via Inngest + Google Gemini (`gemini-2.5-flash`) inside an isolated E2B Code Interpreter sandbox. Generated files and the live sandbox preview URL are persisted as a `Fragment` in PostgreSQL via Prisma and rendered live in an embedded preview pane alongside a syntax-highlighted file explorer.

---

## 2. Actual Technology Stack

Inspected from `package.json` and configuration files (not `README.md`, which is currently default `create-next-app` boilerplate):

| Layer | Technology | Version | Notes |
| --- | --- | --- | --- |
| Framework | Next.js (App Router + Turbopack) | `^16.1.6` | Uses `src/proxy.js` (Next.js 16 proxy convention) |
| UI Runtime | React / React DOM | `19.2.4` | JavaScript codebase (`jsconfig.json`, no `tsconfig.json`) |
| Styling | Tailwind CSS v4 + `tw-animate-css` + Radix UI (shadcn/ui `new-york`) | `^4` | CSS variables in `src/app/globals.css` |
| Client State / Data | `@tanstack/react-query`, `react-hook-form`, `zod` | `^5.90.2` / `^7.63.0` / `^4.1.11` | Server Actions called directly from hooks |
| Database / ORM | PostgreSQL (Docker) + Prisma | `^6.16.3` | 5 models: `User`, `Project`, `Message`, `Fragment`, `Usage` |
| Authentication | Clerk (`@clerk/nextjs`, `@clerk/themes`) | `^6.33.1` | Also powers optional Clerk Billing `<PricingTable />` |
| Background Jobs & AI | Inngest + `@inngest/agent-kit` (Gemini) | `^3.44.0` / `^0.13.0` | Model: `gemini-2.5-flash` |
| Sandbox Runtime | `@e2b/code-interpreter` | `^2.0.0` | Template: `kunjmaheshwari2021/logick-v2` (Next.js 16 + shadcn) |
| Rate Limiting | `rate-limiter-flexible` (`RateLimiterPrisma`) | `^8.0.1` | Backed by Prisma `Usage` table |
| Code Display | `prismjs`, `streamdown`, `react-resizable-panels` | `^1.30.0` / `^1.3.0` / `3.0.6` | Syntax highlighting + markdown rendering |
| Linting | ESLint 9 + `eslint-config-next` | `^9` / `^16.1.6` | No test framework installed |

---

## 3. Architecture Overview

```text
User Prompt (Browser)
  │
  ▼
React UI (ProjectsForm / MessageForm + React Query)
  │
  ▼
Next.js Server Actions (createProject / createMessages)
  ├── Clerk Auth + DB User lookup (getCurrentUser)
  ├── Usage / Rate-Limit check (consumeCredits -> Usage table)
  ├── Prisma DB write (Project / Message)
  └── inngest.send({ name: "code-agent/run", data: { value, projectId } })
        │
        ▼
Inngest Function (src/inngest/functions.js -> codeAgentFunction)
  ├── E2B Sandbox creation (kunjmaheshwari2021/logick-v2)
  ├── Load conversation history from Prisma
  ├── @inngest/agent-kit Network + Gemini 2.5 Flash
  │     └── Tools: terminal, createOrUpdateFiles, readFiles
  ├── Sync generated files & verify preview server on port 3000
  ├── Generate fragment title & response summary
  └── Save ASSISTANT Message (RESULT or ERROR) + Fragment (sandboxUrl, title, files)
        │
        ▼
Frontend polling (useGetMessages, 2s interval while last message is User)
  └── Renders assistant markdown, FragmentCard, live iframe preview, and FileExplorer
```

---

## 4. Folder Structure Explanation

- `prisma/` — Prisma schema (`schema.prisma`) and 4 SQL migrations (`testmigration`, `userschema`, `project_schema`, `added_rate_limiting`).
- `sandbox-templates/next-js/` — E2B sandbox Dockerfile (`node:20-slim`, Next.js 16.1.6, shadcn/ui pre-installed), `e2b.toml`, and `compile_page.sh`.
- `scripts/integration-smoke.mjs` — End-to-end smoke script supporting `--mode=event` and `--mode=direct`.
- `prompt.js` — Detailed system prompts (`PROMPT`, `RESPONSE_PROMPT`, `FRAGMENT_TITLE_PROMPT`) — currently **unused** by the runner.
- `src/app/` — App Router pages: `(root)/` (home, pricing, sign-in, sign-up), `projects/[projectId]/`, and `api/inngest/route.js`.
- `src/components/` — Providers (`QueryProvider`, `ThemeProvider`), `ai-elements/response.jsx`, and shadcn/ui primitives under `ui/`.
- `src/inngest/` — Inngest client, `codeAgentFunction`, and `code-agent-runner.js` (sandbox, agent tools, runtime healthchecks, persistence).
- `src/lib/` — Prisma singleton (`db.js`), usage tracker (`usage.js`), Gemini retry helper (`geminiWithRetry.js` + duplicate `.ts`), utilities (`utils.js` + duplicate `.ts`).
- `src/modules/` — Feature modules (`auth`, `home`, `messages`, `projects`, `usage`), each split into `actions/`, `hooks/`, and `components/`.
- `src/proxy.js` — Clerk route protection middleware.

---

## 5. Core Application Workflows

1. **Onboarding & Authentication**: Clerk protects non-public routes via `src/proxy.js`. `src/app/(root)/layout.jsx` invokes `onBoardUser()` to upsert the Clerk user into PostgreSQL `User`.
2. **Project Creation**: Intended flow is `ProjectsForm` -> `useCreateProject` -> `createProject(value)` -> credit deduction -> create `Project` + initial `Message` -> emit `code-agent/run` -> redirect to `/projects/[id]`. *(Currently broken because `ProjectsForm` is not rendered on `/`.)*
3. **Iterative AI Generation**: Inside `/projects/[projectId]`, `MessageForm` submits follow-up instructions via `createMessages(value, projectId)`. `useGetMessages` polls every 2 seconds while the last message's role is `User`.
4. **Live Preview & Code Inspection**: Clicking a `FragmentCard` sets `activeFragment` in `ProjectView`, switching the right-hand pane between `FragmentWeb` (iframe pointing to `fragment.sandboxUrl`) and `FileExplorer` (`TreeView` + `CodeView`).

---

## 6. Database Architecture

Defined in `prisma/schema.prisma` (PostgreSQL):

- `User` (`id`, `name`, `email @unique`, `image`, `clerkId @unique`) — 1:N `Project`.
- `Project` (`id`, `name`, `userId`) — FK to `User` (`onDelete: Cascade`), 1:N `Message`.
- `Message` (`id`, `content`, `role: MessageRole`, `type: MessageType`, `projectId`) — FK to `Project` (`onDelete: Cascade`), 1:1 optional `Fragment`.
- `Fragment` (`id`, `messageId @unique`, `sandboxUrl`, `title`, `files: Json`) — FK to `Message` (`onDelete: Cascade`).
- `Usage` (`key @id`, `points`, `expire`) — Used by `RateLimiterPrisma`.

**Observations:**
- Ownership checks in `projects/actions` and `messages/actions` properly scope queries by `userId: user.id`.
- `db.js` enables verbose `['query', 'info', 'warn', 'error']` logging unconditionally in all environments, including production.
- No composite indexes on `Project(userId, createdAt)` or `Message(projectId, createdAt)` (acceptable at small scale; schema left untouched unless required per `AGENTS.md`).

---

## 7. Authentication Architecture

- Clerk handles sign-in (`/sign-in`), sign-up (`/sign-up`), session cookies, and plan entitlements (`has({ plan: "pro" })`).
- `src/proxy.js` marks `/`, `/sign-in(.*)`, `/sign-up(.*)`, and `/api(.*)` as public routes and calls `await auth.protect()` on all other routes (including `/projects/*` and `/pricing`).
- Server actions verify authentication via `getCurrentUser()` or `auth()`.

---

## 8. AI Agent Architecture

- `src/inngest/functions.js` defines `codeAgentFunction` listening to `code-agent/run`.
- `src/inngest/code-agent-runner.js` creates an E2B sandbox (`kunjmaheshwari2021/logick-v2`), builds an `@inngest/agent-kit` network with `gemini({ model: "gemini-2.5-flash" })`, and registers three tools: `terminal`, `createOrUpdateFiles`, and `readFiles`.
- `geminiWithRetry.js` wraps network execution with 429/rate-limit retry backoff.
- On completion, `prepareRuntimePhase` ensures files are synced and the preview server responds with HTTP 200 on port 3000, then `saveResultPhase` stores the `Message` and `Fragment`.

---

## 9. External Integrations

1. **PostgreSQL** (`DATABASE_URL`) — Primary data store.
2. **Clerk** (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`) — Auth & optional Billing.
3. **Inngest** (`INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY` in production; Inngest Dev Server locally) — Durable background execution.
4. **Google Gemini API** (`GEMINI_API_KEY`) — Code generation via `@inngest/agent-kit`.
5. **E2B Code Interpreter** (`E2B_API_KEY`) — Cloud sandbox hosting the generated Next.js app.

---

## 10. Existing Functionality (Working / Partially Working)

- Prisma schema and migrations are structurally valid and match `AGENTS.md`.
- Clerk provider, sign-in, sign-up, and pricing routes exist.
- Project workspace (`ProjectView`, `MessageContainer`, `FragmentWeb`, `FileExplorer`, `TreeView`, `CodeView`) is implemented.
- Server actions (`createProject`, `getProjects`, `getProjectById`, `createMessages`, `getMessages`, `status`, `onBoardUser`, `getCurrentUser`) enforce user ownership.
- E2B + Inngest + Gemini runner exists with smoke test script (`scripts/integration-smoke.mjs`).

---

## 11. Categorized Findings (Broken Functionality, Security, Performance, UI/UX, Tests)

### Critical

1. **Home page is disconnected from project creation and project listing** (`src/app/(root)/page.jsx`)
   - `ProjectsForm` (`src/modules/home/components/project-form.jsx`) and `ProjectList` (`src/modules/home/components/project-list.jsx`) are not mounted on `/`. Users only see a static hero and a "Get Started" link to `/pricing`, making the core product unusable from the entry page.
2. **Inverted credit/rate-limit quotas** (`src/lib/usage.js:5-6`)
   - `FREE_POINTS = 5000` while `PRO_POINTS = 100`. Free users get 50× more credits than paying Pro subscribers.
3. **Inngest step replay hazard & sandbox leakage** (`src/inngest/functions.js:20-71`)
   - `createSandboxPhase()` is called *outside* `step.run(...)`. Because Inngest replays the function body after every completed step, a brand-new E2B sandbox is created on every step replay, losing state and leaking sandboxes.
   - `eventStepKey = event?.id || Date.now().toString()` is non-deterministic if `event.id` is missing.
   - `prepareRuntimePhase` and `generateMetaPhase` are executed outside `step.run(...)`.
4. **Shell command injection in sandbox directory creation** (`src/inngest/code-agent-runner.js:212-216`)
   - `mkdir -p "${parentDir}"` directly interpolates an untrusted/model-generated path into a double-quoted shell command. Characters like `$(...)`, backticks, or `"` allow command injection inside the sandbox.
5. **Path traversal bypass in `toRelativeSandboxPath`** (`src/inngest/code-agent-runner.js:63-78`)
   - Only checks `normalized.startsWith("..")`, which fails to block nested traversals such as `app/../../etc/passwd` or Windows-style backslashes (`..\\..`).
6. **Out-of-the-box Docker / `.env.example` database mismatch** (`docker-compose.yml:8` vs `.env.example:2`)
   - `docker-compose.yml` creates `POSTGRES_DB=postgres`, whereas `.env.example` points `DATABASE_URL` to `/aiintegratedchatbot`, causing immediate connection failure for new setups.
   - `package.json` `dev` script runs `docker compose up -d && next dev`, which fails if Docker is not running even when using a managed PostgreSQL database.

### High

7. **Broken `useCurrentTheme` hook** (`src/hooks/use-current-theme.js:10`)
   - Returns undeclared `systemTheme` (not destructured from `useTheme()`), throwing `ReferenceError` whenever theme is `"system"`.
8. **User onboarding race & duplicate empty email hazard** (`src/modules/auth/actions/index.js`)
   - If an authenticated Clerk user navigates directly to `/projects/[projectId]` or invokes a server action before `(root)/layout.jsx` runs `onBoardUser()`, `getCurrentUser()` returns `null` (`Unauthorized`).
   - `email: emailAddresses[0]?.emailAddress || ""` risks colliding on `@unique` `User.email` when a Clerk user has no primary email.
9. **Missing server-side input validation & uncompensated credit consumption** (`src/modules/projects/actions/index.js`, `src/modules/messages/actions/index.js`)
   - Server actions do not enforce Zod validation or max prompt length (client caps at 1000 chars, server accepts arbitrarily large strings).
   - Credits are consumed before DB write and `inngest.send()`, without refunding/handling failure cleanly.
10. **AI Agent prompt regression & hardcoded response text** (`src/inngest/code-agent-runner.js` vs `prompt.js`)
    - `code-agent-runner.js` ignores the rich `PROMPT` in `prompt.js`, sets `NETWORK_MAX_ITER = 1` (preventing multi-step tool calls like `readFiles` -> `createOrUpdateFiles`), hardcodes `SHADCN_UTILS_PATH = "src/lib/utils.ts"` even for non-`src` projects, and `generateMetaPhase` discards the agent's summary in favor of a generic boilerplate string.
    - `code-agent-runner.js` imports `waitForPort` from `@e2b/code-interpreter` (must be verified against v2.0.0 exports).
11. **Public `/pricing` route blocked by middleware** (`src/proxy.js:3-8`)
    - `/pricing` is not listed in `isPublicRoute`, forcing unauthenticated visitors clicking "Pricing" / "Get Started" through Clerk sign-in.
12. **Client components importing `@prisma/client` enums** (`src/modules/messages/hooks/message.js`, `src/modules/projects/components/message-container.jsx`, `src/modules/projects/components/message-card.jsx`)
    - Importing `@prisma/client` in client bundles adds unnecessary coupling/bundle risk when plain string constants match the Prisma enum values.
13. **Duplicate `.js`/`.ts` files & dead code**
    - `src/lib/utils.js` + `src/lib/utils.ts`, `src/lib/geminiWithRetry.js` + `src/lib/geminiWithRetry.ts`.
    - Unused `src/modules/home/actions/index.js` (`onInvoke` dispatching non-existent `agent/hello` event).
    - Stray `.tmp/screenshot.png` in repository.

### Medium

14. **UI/UX bugs & theme inconsistencies**
    - `src/app/(root)/layout.jsx:15`: CSS typo `dark:bg-[radial-gardient` (`gardient` + embedded newline) breaks dark-mode background pattern.
    - `src/modules/projects/components/project-list.jsx`: Hardcoded dark zinc classes (`bg-zinc-900/30`, `text-zinc-100`) break light mode; `<Link>` wraps `<CarouselItem>` instead of sitting inside it; calls `useGetProjects()` even when signed out, causing console/network `Unauthorized` errors.
    - `src/modules/projects/components/file-explorer.jsx`: Invalid class `text-muted-foreground+`, invalid nested `<BreadcrumbItem>` (`<li>` inside `<li>`), and `selectedFile` does not reset when switching to a different fragment.
    - `src/modules/projects/components/project-view.jsx`: Horizontal split pane is unusable on mobile; unused `useAuth` import while "Upgrade" button always shows even for Pro users; `FragmentWeb` iframe uses fixed `h-[calc(100vh-12rem)]` instead of `flex-1`.
    - `src/modules/projects/components/message-form.jsx`: Submit button not disabled when prompt is empty; no inline validation feedback; duplicates `useStatus()` call.
    - `src/app/globals.css`: Declares `--font-sans: Outfit, sans-serif` without loading `Outfit` via `next/font`.
    - `src/modules/projects/components/code-view/index.jsx`: Runs global `Prism.highlightAll()` instead of targeting the element ref and misses `css`, `json`, and `markdown` grammars.
    - Branding leftovers: Logo `alt="Vibe"` in 4 components; `package.json` name `"chatbot-application"`.
15. **Performance & backend hygiene**
    - `src/lib/db.js` logs every SQL query in production.
    - `src/modules/usage/actions/index.js` calls `await auth()` up to 4 times per `status()` request.
    - No Next.js `error.jsx` / `not-found.jsx` boundaries or `/api/health` endpoint.
    - No security headers configured in `next.config.mjs`.

### Low

16. **Missing automated tests**: No unit, integration, or component test suite configured in `package.json`.
17. **Documentation**: `README.md` is default `create-next-app` output; `.env.example` omits `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY`, and `E2B_SANDBOX_TEMPLATE`.
18. **Missing `"use client"` directives** on several interactive components that currently rely on parent client boundaries.

---

## 12. Production-Readiness Assessment

**Current Rating: Not Production-Ready (Prototype / Broken Entry Flow)**

- **Blockers to Production:** Disconnected landing page, Inngest replay sandbox leak, shell/path security issues in sandbox tools, inverted Pro/Free usage limits, missing server-side validation, unguarded onboarding race, light-mode/mobile UI defects, and zero automated test coverage.
- **Path to Production:** All architectural primitives (Next.js 16 App Router, Prisma/PostgreSQL, Clerk, Inngest, Gemini, E2B) are already in place and clean. Fixing the root causes in-place without rewriting the architecture will bring LogicK to a reliable, secure, production-ready state.
