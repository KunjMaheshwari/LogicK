import { inngest } from "./client";
import {
  CODE_AGENT_STEP_IDS,
  connectSandbox,
  createSandboxPhase,
  loadMessagesPhase,
  runAgentPhase,
  prepareRuntimePhase,
  generateMetaPhase,
  saveResultPhase,
} from "./code-agent-runner";

export const codeAgentFunction = inngest.createFunction(
  {
    id: "code-agent",
    retries: 2,
  },
  { event: "code-agent/run" },
  async ({ event, step }) => {
    const projectId = event?.data?.projectId;
    const prompt = event?.data?.value;

    let didSaveResult = false;

    try {
      if (!projectId || typeof projectId !== "string") {
        throw new Error("Missing projectId in event payload.");
      }
      if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
        throw new Error("Missing prompt in event payload.");
      }

      // Create sandbox inside a durable step so Inngest replays never spawn duplicate sandboxes
      const { sandboxId } = await step.run(
        CODE_AGENT_STEP_IDS.CREATE_SANDBOX,
        async () => {
          const sandbox = await createSandboxPhase();
          return { sandboxId: sandbox.sandboxId };
        }
      );

      const previousMessages = await step.run(
        CODE_AGENT_STEP_IDS.LOAD_MESSAGES,
        async () => loadMessagesPhase(projectId)
      );

      const runResult = await step.run(
        CODE_AGENT_STEP_IDS.CODE_AGENT,
        async () => {
          const sandbox = await connectSandbox(sandboxId);
          return runAgentPhase({
            sandbox,
            prompt,
            previousMessages,
            logger: console,
          });
        }
      );

      const runtimeResult = await step.run(
        CODE_AGENT_STEP_IDS.PREPARE_RUNTIME,
        async () => {
          const sandbox = await connectSandbox(sandboxId);
          return prepareRuntimePhase({
            sandbox,
            files: runResult.files,
            shadcnUtilsPath: runResult.shadcnUtilsPath,
            logger: console,
          });
        }
      );

      const metaResult = await step.run(
        CODE_AGENT_STEP_IDS.GENERATE_META,
        async () =>
          generateMetaPhase(
            runResult.summary,
            runtimeResult.isError,
            console
          )
      );

      await step.run(CODE_AGENT_STEP_IDS.SAVE_RESULT, async () => {
        didSaveResult = true;
        return saveResultPhase({
          projectId,
          isError: runtimeResult.isError,
          responseText: metaResult.responseText,
          fragmentTitle: metaResult.fragmentTitle,
          sandboxUrl: runtimeResult.sandboxUrl,
          files: runtimeResult.files,
        });
      });

      return {
        ok: !runtimeResult.isError,
        url: runtimeResult.sandboxUrl,
        title: metaResult.fragmentTitle,
        files: runtimeResult.files,
        summary: runResult.summary,
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      console.error("code-agent failure:", errorMessage);

      if (!didSaveResult && projectId) {
        await step.run(CODE_AGENT_STEP_IDS.SAVE_ERROR, async () => {
          didSaveResult = true;
          return saveResultPhase({
            projectId,
            isError: true,
            responseText:
              "Something went wrong while generating your application. Please try again.",
            fragmentTitle: "Untitled",
            sandboxUrl: null,
            files: {},
          });
        });
      }

      return {
        ok: false,
        error: errorMessage,
        url: null,
        title: "Untitled",
        files: {},
        summary: "",
      };
    }
  }
);
