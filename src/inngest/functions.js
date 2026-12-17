import { NonRetriableError } from "inngest";
import { inngest } from "./client";
import {
  CODE_AGENT_STEP_IDS,
  connectSandbox,
  createSandboxPhase,
  killSandboxSafely,
  loadProjectContextPhase,
  runAgentPhase,
  prepareRuntimePhase,
  generateMetaPhase,
  saveResultPhase,
} from "./code-agent-runner";

export const codeAgentFunction = inngest.createFunction(
  {
    id: "code-agent",
    retries: 2,
    concurrency: [
      {
        scope: "fn",
        key: "event.data.projectId",
        limit: 1,
      },
    ],
    onFailure: async ({ event, error }) => {
      const originalEvent = event?.data?.event;
      const projectId = originalEvent?.data?.projectId;
      console.error(
        "code-agent terminal failure:",
        error instanceof Error ? error.message : String(error)
      );

      if (projectId && typeof projectId === "string") {
        await saveResultPhase({
          projectId,
          isError: true,
          responseText:
            "Something went wrong while generating your application. Please try again.",
          fragmentTitle: "Untitled",
          sandboxUrl: null,
          files: {},
        });
      }
    },
  },
  { event: "code-agent/run" },
  async ({ event, step }) => {
    const projectId = event?.data?.projectId;
    const prompt = event?.data?.value;

    if (!projectId || typeof projectId !== "string") {
      throw new NonRetriableError("Missing projectId in event payload.");
    }
    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      throw new NonRetriableError("Missing prompt in event payload.");
    }

    // Create sandbox inside a durable step so Inngest replays never spawn duplicate sandboxes
    const { sandboxId } = await step.run(
      CODE_AGENT_STEP_IDS.CREATE_SANDBOX,
      async () => {
        const sandbox = await createSandboxPhase();
        return { sandboxId: sandbox.sandboxId };
      }
    );

    const { previousMessages, previousFiles } = await step.run(
      CODE_AGENT_STEP_IDS.LOAD_CONTEXT,
      async () => loadProjectContextPhase(projectId)
    );

    const runResult = await step.run(
      CODE_AGENT_STEP_IDS.CODE_AGENT,
      async () => {
        const sandbox = await connectSandbox(sandboxId);
        return runAgentPhase({
          sandbox,
          prompt,
          previousMessages,
          previousFiles,
          logger: console,
        });
      }
    );

    const runtimeResult = await step.run(
      CODE_AGENT_STEP_IDS.PREPARE_RUNTIME,
      async () => {
        const sandbox = await connectSandbox(sandboxId);
        const result = await prepareRuntimePhase({
          sandbox,
          files: runResult.files,
          shadcnUtilsPath: runResult.shadcnUtilsPath,
          logger: console,
        });
        if (result.isError) {
          await killSandboxSafely(sandboxId, console);
        }
        return result;
      }
    );

    const metaResult = await step.run(
      CODE_AGENT_STEP_IDS.GENERATE_META,
      async () =>
        generateMetaPhase(runResult.summary, runtimeResult.isError, console)
    );

    await step.run(CODE_AGENT_STEP_IDS.SAVE_RESULT, async () =>
      saveResultPhase({
        projectId,
        isError: runtimeResult.isError,
        responseText: metaResult.responseText,
        fragmentTitle: metaResult.fragmentTitle,
        sandboxUrl: runtimeResult.sandboxUrl,
        files: runtimeResult.files,
      })
    );

    return {
      ok: !runtimeResult.isError,
      url: runtimeResult.sandboxUrl,
      title: metaResult.fragmentTitle,
      files: runtimeResult.files,
      summary: runResult.summary,
    };
  }
);
