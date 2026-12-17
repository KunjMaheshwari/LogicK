# LogicK

LogicK is an AI-powered Next.js application builder. Describe what you want to build, and LogicK orchestrates a background Gemini coding agent inside an isolated E2B cloud sandbox, persists generated files and conversation history in PostgreSQL, and renders a live preview alongside a syntax-highlighted code explorer.

## Tech Stack

- **Frontend:** Next.js 16 (App Router), React 19, Tailwind CSS v4, Radix UI / shadcn/ui, TanStack React Query
- **Backend & Database:** Next.js Server Actions, Prisma ORM, PostgreSQL
- **Authentication & Billing:** Clerk (`@clerk/nextjs`)
- **AI Orchestration & Sandbox:** Inngest, `@inngest/agent-kit` (Google Gemini `gemini-2.5-flash`), E2B Code Interpreter

## Getting Started

1. **Install dependencies**

```bash
npm install
```

2. **Configure environment variables**

Copy `.env.example` to `.env` and fill in your PostgreSQL, Clerk, Gemini, and E2B credentials:

```bash
cp .env.example .env
```

3. **Start PostgreSQL and apply migrations**

```bash
npm run db:up
npx prisma migrate deploy
```

4. **Start the development server and Inngest Dev Server**

```bash
npm run dev
# In a separate terminal:
npx inngest-cli@latest dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Available Scripts

- `npm run dev` — Start the Next.js development server
- `npm run dev:db` — Start local PostgreSQL via Docker Compose and run `next dev`
- `npm run build` — Create a production build
- `npm run start` — Start the production server
- `npm run lint` — Run ESLint
- `npm test` — Run unit and security tests
- `npm run smoke:integration` — Run the live end-to-end integration smoke test

## Documentation

- [PROJECT_AUDIT.md](./PROJECT_AUDIT.md) — Full codebase audit and findings
- [IMPLEMENTATION_REPORT.md](./IMPLEMENTATION_REPORT.md) — Summary of fixes, security/UI improvements, and deployment checklist
- [TESTING.md](./TESTING.md) — Test suite and verification guide
- [AGENTS.md](./AGENTS.md) — Architecture constraints and conventions
