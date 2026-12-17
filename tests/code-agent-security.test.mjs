import test from "node:test";
import assert from "node:assert/strict";
import {
  extractTaskSummary,
  generateMetaPhase,
  isForbiddenTerminalCommand,
  normalizeToolFiles,
  shellQuote,
  toRelativeSandboxPath,
  toRuntimeProjectPath,
  validateSandboxUrl,
} from "../src/inngest/code-agent-runner.js";

test("toRelativeSandboxPath normalizes valid relative paths", () => {
  assert.equal(toRelativeSandboxPath("app/page.tsx"), "app/page.tsx");
  assert.equal(toRelativeSandboxPath("./components/button.tsx"), "components/button.tsx");
  assert.equal(toRelativeSandboxPath("/home/user/src/app/page.tsx"), "src/app/page.tsx");
  assert.equal(toRelativeSandboxPath("@/components/ui/card.tsx"), "components/ui/card.tsx");
});

test("toRelativeSandboxPath blocks path traversal and absolute paths", () => {
  const maliciousPaths = [
    "/etc/passwd",
    "../secret.env",
    "app/../../etc/passwd",
    "components\\..\\..\\secret",
    "C:\\Windows\\System32\\cmd.exe",
    "app/page.tsx\0.txt",
    "",
    "   ",
    ".",
    "..",
  ];

  for (const badPath of maliciousPaths) {
    assert.throws(
      () => toRelativeSandboxPath(badPath),
      /Invalid file path/,
      `Expected path to be rejected: ${JSON.stringify(badPath)}`
    );
  }
});

test("shellQuote safely escapes shell metacharacters", () => {
  assert.equal(shellQuote("src/app/dashboard"), "'src/app/dashboard'");
  assert.equal(shellQuote("a'b"), "'a'\\''b'");
  assert.equal(shellQuote("$(whoami)`id`"), "'$(whoami)`id`'");
});

test("isForbiddenTerminalCommand blocks dev/build servers and destructive commands", () => {
  assert.equal(isForbiddenTerminalCommand("npm run dev"), true);
  assert.equal(isForbiddenTerminalCommand("npx next dev -p 3000"), true);
  assert.equal(isForbiddenTerminalCommand("next start"), true);
  assert.equal(isForbiddenTerminalCommand("npm run build"), true);
  assert.equal(isForbiddenTerminalCommand("yarn dev"), true);
  assert.equal(isForbiddenTerminalCommand("pnpm run build"), true);
  assert.equal(isForbiddenTerminalCommand("bun dev"), true);
  assert.equal(isForbiddenTerminalCommand("rm -rf /"), true);

  assert.equal(isForbiddenTerminalCommand("npm install lucide-react --yes"), false);
  assert.equal(isForbiddenTerminalCommand("ls -la src/app"), false);
});

test("validateSandboxUrl enforces safe https URLs and rejects dangerous schemes", () => {
  assert.equal(
    validateSandboxUrl("https://3000-abc.e2b.app/"),
    "https://3000-abc.e2b.app/"
  );
  assert.equal(
    validateSandboxUrl("http://3000-abc.e2b.app"),
    "https://3000-abc.e2b.app/"
  );
  assert.equal(validateSandboxUrl("javascript:alert(1)"), null);
  assert.equal(validateSandboxUrl("data:text/html,<h1>x</h1>"), null);
  assert.equal(validateSandboxUrl("file:///etc/passwd"), null);
  assert.equal(validateSandboxUrl("not a url"), null);
  assert.equal(validateSandboxUrl(""), null);
});

test("toRuntimeProjectPath adapts paths to src-dir layout", () => {
  assert.equal(toRuntimeProjectPath("app/page.tsx", true), "src/app/page.tsx");
  assert.equal(toRuntimeProjectPath("src/app/page.tsx", true), "src/app/page.tsx");
  assert.equal(toRuntimeProjectPath("package.json", true), "package.json");
  assert.equal(toRuntimeProjectPath("app/page.tsx", false), "app/page.tsx");
});

test("normalizeToolFiles supports array and object map formats", () => {
  assert.deepEqual(
    normalizeToolFiles([{ path: "app/page.tsx", content: "export default () => null" }]),
    [{ path: "app/page.tsx", content: "export default () => null" }]
  );
  assert.deepEqual(
    normalizeToolFiles({ "app/page.tsx": "hello" }),
    [{ path: "app/page.tsx", content: "hello" }]
  );
  assert.throws(() => normalizeToolFiles(null), /Invalid files payload/);
});

test("extractTaskSummary and generateMetaPhase preserve agent summary and title", async () => {
  const raw = "<task_summary>\nBuilt a clean Kanban board with drag and drop.\n</task_summary>";
  assert.equal(extractTaskSummary(raw), "Built a clean Kanban board with drag and drop.");

  const meta = await generateMetaPhase(raw, false);
  assert.equal(meta.fragmentTitle, "Built A Clean");
  assert.equal(meta.responseText, "Built a clean Kanban board with drag and drop.");

  const errMeta = await generateMetaPhase(raw, true);
  assert.equal(errMeta.fragmentTitle, "Untitled");
  assert.match(errMeta.responseText, /Something went wrong/i);
});
