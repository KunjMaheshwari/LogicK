# Testing Guide — LogicK

## 1. Automated Unit & Security Tests

LogicK uses Node's built-in test runner (`node:test`) with zero external test framework dependencies.

```bash
npm test
```

### Coverage
- **`tests/code-agent-security.test.mjs`**:
  - Sandbox relative path normalization and path-traversal / absolute-path / null-byte blocking (`toRelativeSandboxPath`).
  - POSIX shell quoting against command injection (`shellQuote`).
  - Forbidden terminal command blocking (`npm run dev`, `next dev`, `next build`, `rm -rf /`, etc.).
  - `src/` directory layout path adaptation (`toRuntimeProjectPath`).
  - Tool file payload normalization (`normalizeToolFiles`).
  - `<task_summary>` extraction and fragment metadata generation (`extractTaskSummary`, `generateMetaPhase`).
- **`tests/utils-and-retry.test.mjs`**:
  - Deterministic file tree conversion for `FileExplorer` (`convertFilesToTreeItems`).
  - Assistant message content extraction (`lastAssistantTextMessageContent`).
  - Gemini retry helper behavior (`geminiWithRetry`).
- **`tests/constants-and-schema.test.mjs`**:
  - Verification that client-safe `MESSAGE_ROLE` and `MESSAGE_TYPE` constants stay in sync with `@prisma/client` enums.

---

## 2. Static Analysis & Build Verification

```bash
# Lint all JavaScript/JSX files
npm run lint

# Validate Prisma schema
DATABASE_URL="postgresql://postgres:postgres@localhost:5431/postgres?schema=public" npx prisma validate

# Verify Next.js production build
npm run build
```

---

## 3. End-to-End Integration Smoke Test (Live Credentials Required)

Requires valid `.env` credentials (`DATABASE_URL`, `GEMINI_API_KEY`, `E2B_API_KEY`) and a running PostgreSQL database with migrations applied (`npx prisma migrate deploy`):

```bash
# Run via Inngest event (requires `npx inngest-cli@latest dev` + `npm run dev`)
npm run smoke:integration -- --mode=event

# Run code-agent pipeline directly against DB + Gemini + E2B
npm run smoke:integration -- --mode=direct
```

The smoke script seeds a temporary user/project, triggers generation, waits for the assistant `RESULT` message and `Fragment`, checks that `fragment.sandboxUrl` responds with HTTP `200`, and cleans up all test records afterward.
