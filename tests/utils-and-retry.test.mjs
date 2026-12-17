import test from "node:test";
import assert from "node:assert/strict";
import { convertFilesToTreeItems } from "../src/lib/utils.js";
import { lastAssistantTextMessageContent } from "../src/inngest/utils.js";
import geminiWithRetry from "../src/lib/geminiWithRetry.js";

test("convertFilesToTreeItems builds sorted nested file tree", () => {
  const tree = convertFilesToTreeItems({
    "src/app/page.tsx": "page",
    "src/components/button.tsx": "btn",
    "package.json": "{}",
  });

  assert.deepEqual(tree, [
    "package.json",
    [
      "src",
      ["app", "page.tsx"],
      ["components", "button.tsx"],
    ],
  ]);
});

test("lastAssistantTextMessageContent extracts string and block assistant messages", () => {
  assert.equal(lastAssistantTextMessageContent({ output: [] }), "");

  assert.equal(
    lastAssistantTextMessageContent({
      output: [
        { role: "user", content: "hello" },
        { role: "assistant", content: "first reply" },
        { role: "assistant", content: "final reply" },
      ],
    }),
    "final reply"
  );

  assert.equal(
    lastAssistantTextMessageContent({
      output: [
        {
          role: "assistant",
          content: [{ text: "part 1 " }, { text: "part 2" }],
        },
      ],
    }),
    "part 1 part 2"
  );
});

test("geminiWithRetry returns immediately on success and does not retry non-429 errors", async () => {
  const silentLogger = { log() {}, warn() {} };
  let calls = 0;

  const okResult = await geminiWithRetry(
    async () => {
      calls += 1;
      return "ok";
    },
    { retries: 2, logger: silentLogger }
  );
  assert.equal(okResult, "ok");
  assert.equal(calls, 1);

  let failCalls = 0;
  await assert.rejects(
    () =>
      geminiWithRetry(
        async () => {
          failCalls += 1;
          throw new Error("Invalid API key");
        },
        { retries: 2, logger: silentLogger }
      ),
    /Invalid API key/
  );
  assert.equal(failCalls, 1);
});
