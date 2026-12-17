import path from "node:path";
import {
  gemini,
  createAgent,
  createTool,
  createNetwork,
  createState,
} from "@inngest/agent-kit";
import { Sandbox } from "@e2b/code-interpreter";
import z from "zod";
import { MessageRole, MessageType } from "@prisma/client";
import { PROMPT } from "../../prompt.js";
import { lastAssistantTextMessageContent } from "./utils.js";
import db from "../lib/db.js";
import geminiWithRetry from "../lib/geminiWithRetry.js";

const SANDBOX_TEMPLATE =
  process.env.E2B_SANDBOX_TEMPLATE || "kunjmaheshwari2021/logick-v2";
const SANDBOX_PROJECT_ROOT = "/home/user";
const PREVIEW_PORT = 3000;
const NETWORK_MAX_ITER = 6;
const MAX_AGENT_ITERATIONS = 2;
const GEMINI_REQUEST_DELAY_MS = 5000;
const NETWORK_TIMEOUT_MS = Number(process.env.AGENT_TIMEOUT_MS || 120_000);
const AGENT_EXECUTION_TIMEOUT_MS = Math.min(NETWORK_TIMEOUT_MS, 110_000);
const TERMINAL_COMMAND_TIMEOUT_MS = 30_000;
const PREVIEW_READY_TIMEOUT_MS = 45_000;

const SHADCN_UTILS_CONTENT = `import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
`;

export const CODE_AGENT_STEP_IDS = {
  CREATE_SANDBOX: "create-sandbox",
  LOAD_MESSAGES: "load-messages",
  CODE_AGENT: "code-agent",
  PREPARE_RUNTIME: "prepare-runtime",
  GENERATE_META: "generate-meta",
  SAVE_RESULT: "save-result",
  SAVE_ERROR: "save-error",
};

export const shellQuote = (value) =>
  `'${String(value).replace(/'/g, "'\\''")}'`;

export const toRelativeSandboxPath = (filePath) => {
  if (typeof filePath !== "string") {
    throw new Error(`Invalid file path type: ${typeof filePath}`);
  }

  const trimmed = filePath.trim();
  if (!trimmed || trimmed.includes("\0")) {
    throw new Error(`Invalid file path "${filePath}". Use relative paths only.`);
  }

  if (/^[A-Za-z]:[\\/]/.test(trimmed)) {
    throw new Error(`Invalid file path "${filePath}". Use relative paths only.`);
  }

  const slashNormalized = trimmed
    .replace(/\\/g, "/")
    .replace(/^\/home\/user\//, "")
    .replace(/^@\//, "");

  if (slashNormalized.startsWith("/")) {
    throw new Error(`Invalid file path "${filePath}". Use relative paths only.`);
  }

  const normalized = path.posix.normalize(slashNormalized).replace(/^\.\//, "");
  const segments = normalized.split("/");

  if (
    !normalized ||
    normalized === "." ||
    normalized === ".." ||
    normalized.startsWith("/") ||
    segments.some((segment) => segment === "..")
  ) {
    throw new Error(`Invalid file path "${filePath}". Path traversal is not allowed.`);
  }

  return normalized;
};

export const isForbiddenTerminalCommand = (command) => {
  if (typeof command !== "string") return true;
  return (
    /\b(npm\s+run\s+dev|next\s+dev|next\s+start|npm\s+run\s+start|next\s+build|npm\s+run\s+build|shutdown|reboot)\b/i.test(
      command
    ) || /\brm\s+-[a-z]*r[a-z]*f[a-z]*\s+\/(?:\s|$)/i.test(command)
  );
};

export const toRuntimeProjectPath = (relativePath, usesSrcDir) => {
  if (!usesSrcDir || relativePath.startsWith("src/")) return relativePath;

  if (/^(app|components|lib|hooks|types|utils)\//.test(relativePath)) {
    return `src/${relativePath}`;
  }

  return relativePath;
};

export const normalizeToolFiles = (filesInput) => {
  if (Array.isArray(filesInput)) return filesInput;

  if (filesInput && typeof filesInput === "object") {
    return Object.entries(filesInput).map(([filePath, content]) => ({
      path: filePath,
      content,
    }));
  }

  throw new Error("Invalid files payload. Expected an array or object map.");
};

export const extractTaskSummary = (summaryText) => {
  const raw = String(summaryText || "").trim();
  if (!raw) return "";

  const match = raw.match(/<task_summary>([\s\S]*?)<\/task_summary>/i);
  if (match && match[1]) {
    return match[1].trim();
  }

  return raw.replace(/<\/?task_summary>/gi, "").trim();
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const detectSrcDirLayout = async (sandbox) => {
  try {
    await sandbox.files.read("src/app/page.tsx");
    return true;
  } catch {
    return false;
  }
};

const runSandboxCommandWithTimeout = async (
  sandbox,
  command,
  timeoutMs,
  { cwd = SANDBOX_PROJECT_ROOT } = {}
) => {
  const buffers = { stdout: "", stderr: "" };
  let timer = null;

  const commandPromise = sandbox.commands.run(command, {
    cwd,
    onStdout: (data) => {
      buffers.stdout += data;
    },
    onStderr: (data) => {
      buffers.stderr += data;
    },
  });

  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(
        new Error(
          `Command timed out after ${timeoutMs}ms: ${command}`
        )
      );
    }, timeoutMs);
  });

  try {
    const result = await Promise.race([commandPromise, timeoutPromise]);
    return {
      ok: true,
      exitCode: result?.exitCode ?? 0,
      stdout: result?.stdout ?? buffers.stdout,
      stderr: result?.stderr ?? buffers.stderr,
    };
  } catch (error) {
    return {
      ok: false,
      exitCode: -1,
      stdout: buffers.stdout,
      stderr: buffers.stderr,
      error: error instanceof Error ? error.message : String(error),
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
};

const readPackageJson = async (sandbox) => {
  try {
    await sandbox.files.read("package.json");
    return true;
  } catch {
    return false;
  }
};

const safeWriteSandboxFile = async (sandbox, filePath, content, logger = console) => {
  const safePath = toRelativeSandboxPath(filePath);
  try {
    await sandbox.files.write(safePath, content);
    return true;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    const needsParentDir = /does not exist|ENOENT/i.test(errorMessage);

    if (needsParentDir) {
      const parentDir = path.posix.dirname(safePath);
      if (parentDir && parentDir !== ".") {
        await runSandboxCommandWithTimeout(
          sandbox,
          `mkdir -p -- ${shellQuote(parentDir)}`,
          10_000
        );
        try {
          await sandbox.files.write(safePath, content);
          return true;
        } catch (retryError) {
          logger.warn("File write failed after creating parent directory", {
            path: safePath,
            error:
              retryError instanceof Error ? retryError.message : String(retryError),
          });
          return false;
        }
      }
    }

    logger.warn("File write failed in sandbox", {
      path: safePath,
      error: errorMessage,
    });
    return false;
  }
};

const syncGeneratedFilesToSandbox = async (sandbox, files, logger = console) => {
  const entries = Object.entries(files || {});
  for (const [filePath, content] of entries) {
    if (typeof content !== "string") continue;
    await safeWriteSandboxFile(sandbox, filePath, content, logger);
  }
};

const safeReadSandboxFile = async (sandbox, filePath, logger = console) => {
  try {
    const safePath = toRelativeSandboxPath(filePath);
    return await sandbox.files.read(safePath);
  } catch (error) {
    logger.warn("File read failed in sandbox", {
      path: filePath,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
};

const waitForPreviewHttpReady = async (url, timeoutMs = PREVIEW_READY_TIMEOUT_MS) => {
  const started = Date.now();
  let lastStatus = "unknown";

  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url, { method: "GET", redirect: "follow" });
      lastStatus = String(response.status);
      if (response.status >= 200 && response.status < 400) {
        return true;
      }
    } catch (error) {
      lastStatus = error instanceof Error ? error.message : String(error);
    }

    await sleep(2000);
  }

  throw new Error(
    `Preview URL health check failed for ${url}. Last status: ${lastStatus}`
  );
};

export const AGENT_TIMEOUT_MS = NETWORK_TIMEOUT_MS;

export async function createSandboxPhase() {
  if (!process.env.E2B_API_KEY) {
    throw new Error("Missing E2B_API_KEY environment variable.");
  }
  return Sandbox.create(SANDBOX_TEMPLATE);
}

export async function connectSandbox(sandboxId) {
  if (!sandboxId) {
    throw new Error("Missing sandboxId for sandbox reconnection.");
  }
  return Sandbox.connect(sandboxId);
}

export async function loadMessagesPhase(projectId) {
  const messages = await db.message.findMany({
    where: { projectId },
    orderBy: { createdAt: "asc" },
    take: 30,
  });

  return messages.map((message) => ({
    type: "text",
    role: message.role === MessageRole.ASSISTANT ? "assistant" : "user",
    content: message.content,
  }));
}

export async function createAgentRunContext({
  sandbox,
  previousMessages,
  logger = console,
}) {
  const fileReadCache = new Map();
  let agentIteration = 0;
  const usesSrcDir = await detectSrcDirLayout(sandbox);
  const shadcnUtilsPath = usesSrcDir ? "src/lib/utils.ts" : "lib/utils.ts";

  const state = createState(
    {
      summary: "",
      files: {},
    },
    {
      messages: previousMessages,
    }
  );

  const systemPrompt = `${PROMPT}

Project Layout Note:
- This sandbox ${usesSrcDir ? "uses a `src/` directory (write pages to `src/app/page.tsx` and utilities to `src/lib/utils.ts`)" : "uses root `app/` (write pages to `app/page.tsx` and utilities to `lib/utils.ts`)"}.
`;

  const codeAgent = createAgent({
    name: "code-agent",
    description: "An expert Next.js & React coding agent",
    system: systemPrompt,
    model: gemini({ model: "gemini-2.5-flash" }),
    tools: [
      createTool({
        name: "terminal",
        description:
          "Use the terminal to run commands (e.g. installing npm packages). Never start dev servers.",
        parameters: z
          .object({
            command: z.string().optional(),
            cmd: z.string().optional(),
          })
          .refine((value) => Boolean(value.command || value.cmd), {
            message: "Provide command or cmd",
          }),
        handler: async ({ command, cmd }) => {
          const resolvedCommand = command ?? cmd;
          if (!resolvedCommand || typeof resolvedCommand !== "string") {
            return {
              ok: false,
              error: "Invalid terminal command payload",
            };
          }
          if (isForbiddenTerminalCommand(resolvedCommand)) {
            return {
              ok: false,
              command: resolvedCommand,
              error:
                "Command blocked. The Next.js dev server is already running with hot reload.",
            };
          }
          const result = await runSandboxCommandWithTimeout(
            sandbox,
            resolvedCommand,
            TERMINAL_COMMAND_TIMEOUT_MS
          );

          if (!result.ok) {
            return {
              ok: false,
              command: resolvedCommand,
              error: result.error,
              stdout: result.stdout,
              stderr: result.stderr,
            };
          }

          logger.info("[tool:terminal] success", {
            command: resolvedCommand,
            exitCode: result.exitCode,
          });
          return {
            ok: true,
            command: resolvedCommand,
            exitCode: result.exitCode,
            stdout: result.stdout,
            stderr: result.stderr,
          };
        },
      }),
      createTool({
        name: "createOrUpdateFiles",
        description:
          "Create or update files in the sandbox using relative paths only.",
        parameters: z.object({
          files: z.union([
            z.array(
              z.object({
                path: z.string().min(1),
                content: z.string(),
              })
            ),
            z.record(z.string(), z.string()),
          ]),
        }),
        handler: async ({ files }, { network }) => {
          try {
            const normalizedFiles = normalizeToolFiles(files);
            const updatedFiles = { ...(network?.state?.data?.files ?? {}) };
            const dedupedFiles = new Map();

            for (const file of normalizedFiles) {
              const relativePath = toRuntimeProjectPath(
                toRelativeSandboxPath(file.path),
                usesSrcDir
              );
              dedupedFiles.set(relativePath, file.content);
            }

            let changedFilesCount = 0;

            for (const [relativePath, content] of dedupedFiles.entries()) {
              const cachedContent = fileReadCache.get(relativePath);
              const knownContent = updatedFiles[relativePath] ?? cachedContent;

              if (knownContent === content) {
                continue;
              }

              const didWrite = await safeWriteSandboxFile(
                sandbox,
                relativePath,
                content,
                logger
              );
              if (!didWrite) {
                continue;
              }
              updatedFiles[relativePath] = content;
              fileReadCache.set(relativePath, content);
              changedFilesCount += 1;
            }

            if (!updatedFiles[shadcnUtilsPath]) {
              const wroteUtils = await safeWriteSandboxFile(
                sandbox,
                shadcnUtilsPath,
                SHADCN_UTILS_CONTENT,
                logger
              );
              if (wroteUtils) {
                updatedFiles[shadcnUtilsPath] = SHADCN_UTILS_CONTENT;
                fileReadCache.set(shadcnUtilsPath, SHADCN_UTILS_CONTENT);
                changedFilesCount += 1;
              }
            }

            if (network) {
              network.state.data.files = updatedFiles;
            }

            const response = {
              ok: true,
              changedFilesCount,
              files: Object.keys(updatedFiles),
            };
            logger.info("[tool:createOrUpdateFiles] success", {
              changedFilesCount,
              totalFiles: response.files.length,
            });
            return response;
          } catch (error) {
            return {
              ok: false,
              error: error instanceof Error ? error.message : String(error),
            };
          }
        },
      }),
      createTool({
        name: "readFiles",
        description: "Read existing files in the sandbox using relative paths.",
        parameters: z.object({
          files: z.array(z.string()).optional(),
          paths: z.array(z.string()).optional(),
        }),
        handler: async ({ files, paths }) => {
          try {
            const requestedPaths = files ?? paths ?? [];
            if (!requestedPaths.length) {
              return { ok: false, error: "No file paths provided" };
            }

            const contents = [];
            for (const file of requestedPaths) {
              const relativePath = toRuntimeProjectPath(
                toRelativeSandboxPath(file),
                usesSrcDir
              );
              let content = fileReadCache.get(relativePath);

              if (typeof content !== "string") {
                content = await safeReadSandboxFile(sandbox, relativePath, logger);
                if (typeof content !== "string") {
                  continue;
                }
                fileReadCache.set(relativePath, content);
              }

              contents.push({ path: relativePath, content });
            }

            logger.info("[tool:readFiles] success", {
              requestedCount: requestedPaths.length,
              returnedCount: contents.length,
            });
            return {
              ok: true,
              files: contents,
            };
          } catch (error) {
            return {
              ok: false,
              error: error instanceof Error ? error.message : String(error),
            };
          }
        },
      }),
    ],
    lifecycle: {
      onResponse: async ({ result, network }) => {
        agentIteration += 1;
        logger.info(`[code-agent] iteration=${agentIteration}`);

        const lastAssistantMessageText = lastAssistantTextMessageContent(result);
        if (
          lastAssistantMessageText &&
          network &&
          lastAssistantMessageText.includes("<task_summary>")
        ) {
          network.state.data.summary = lastAssistantMessageText;
        }

        return result;
      },
    },
  });

  const network = createNetwork({
    name: "coding-agent-network",
    agents: [codeAgent],
    maxIter: NETWORK_MAX_ITER,
    router: async ({ network: activeNetwork }) => {
      if (activeNetwork.state.data.summary) return;
      return codeAgent;
    },
  });

  return {
    network,
    state,
    usesSrcDir,
    shadcnUtilsPath,
    finalize: async (result) => {
      const generatedFiles = { ...(result?.state?.data?.files || {}) };

      if (
        Object.keys(generatedFiles).length > 0 &&
        !generatedFiles[shadcnUtilsPath]
      ) {
        const wroteUtils = await safeWriteSandboxFile(
          sandbox,
          shadcnUtilsPath,
          SHADCN_UTILS_CONTENT,
          logger
        );
        if (wroteUtils) {
          generatedFiles[shadcnUtilsPath] = SHADCN_UTILS_CONTENT;
        }
      }

      return {
        summary:
          result?.state?.data?.summary ||
          lastAssistantTextMessageContent(result) ||
          "",
        files: generatedFiles,
        shadcnUtilsPath,
      };
    },
  };
}

export async function runAgentPhase({
  sandbox,
  prompt,
  previousMessages,
  logger = console,
}) {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("Missing GEMINI_API_KEY environment variable.");
  }

  const context = await createAgentRunContext({
    sandbox,
    previousMessages,
    logger,
  });

  for (let iteration = 0; iteration < MAX_AGENT_ITERATIONS; iteration += 1) {
    let timer = null;

    try {
      const result = await geminiWithRetry(
        () =>
          Promise.race([
            context.network.run(prompt, { state: context.state }),
            new Promise((_, reject) => {
              timer = setTimeout(() => {
                reject(
                  new Error(
                    `Agent timed out after ${AGENT_EXECUTION_TIMEOUT_MS}ms`
                  )
                );
              }, AGENT_EXECUTION_TIMEOUT_MS);
            }),
          ]),
        {
          retries: 2,
          iteration: iteration + 1,
          logger,
          label: "code-agent",
        }
      );

      const finalized = await context.finalize(result);
      const hasGeneratedAppFiles = Object.keys(finalized.files || {}).some(
        (filePath) => filePath !== context.shadcnUtilsPath
      );

      if (hasGeneratedAppFiles || iteration === MAX_AGENT_ITERATIONS - 1) {
        return finalized;
      }

      await sleep(GEMINI_REQUEST_DELAY_MS);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  throw new Error("Agent execution failed after iteration limit.");
}

export async function prepareRuntimePhase({
  sandbox,
  files,
  shadcnUtilsPath = "src/lib/utils.ts",
  logger = console,
}) {
  const hasAppFiles = Object.keys(files || {}).some(
    (filePath) => filePath !== shadcnUtilsPath
  );

  if (!hasAppFiles) {
    return {
      isError: true,
      sandboxUrl: null,
      files: files || {},
    };
  }

  const packageJsonExists = await readPackageJson(sandbox);
  if (!packageJsonExists) {
    throw new Error(
      "Missing package.json in sandbox root. Sandbox template appears misconfigured."
    );
  }

  await syncGeneratedFilesToSandbox(sandbox, files, logger);

  const host = sandbox.getHost(PREVIEW_PORT);
  const sandboxUrl = `https://${host}`;

  // Wait for the pre-running Next.js dev server inside the E2B template to hot-reload and serve HTTP 200
  await waitForPreviewHttpReady(sandboxUrl, PREVIEW_READY_TIMEOUT_MS);

  return {
    isError: false,
    sandboxUrl,
    files,
  };
}

export async function generateMetaPhase(summaryText, isError, logger = console) {
  if (isError) {
    return {
      fragmentTitle: "Untitled",
      responseText: "Something went wrong while generating your application. Please try again.",
    };
  }

  try {
    const cleanSummary = extractTaskSummary(summaryText);
    const firstLine =
      cleanSummary.split("\n").find((line) => line.trim()) || "";
    const words = firstLine
      .replace(/<[^>]+>/g, " ")
      .replace(/[^\w\s-]/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 3);

    const fragmentTitle = words.length
      ? words
          .map((word) => word[0].toUpperCase() + word.slice(1).toLowerCase())
          .join(" ")
      : "Generated App";

    const responseText = cleanSummary
      ? cleanSummary
      : "Implemented the requested application updates and prepared a live preview.";

    return {
      fragmentTitle,
      responseText,
    };
  } catch (error) {
    logger.error("Failed to generate metadata from summary", error);
    return {
      fragmentTitle: "Generated App",
      responseText: "Your application update is ready to preview.",
    };
  }
}

export async function saveResultPhase({
  projectId,
  isError,
  responseText,
  fragmentTitle,
  sandboxUrl,
  files,
}) {
  if (isError) {
    return db.message.create({
      data: {
        projectId,
        content:
          responseText ||
          "Something went wrong while generating your application. Please try again.",
        role: MessageRole.ASSISTANT,
        type: MessageType.ERROR,
      },
    });
  }

  return db.message.create({
    data: {
      projectId,
      content: responseText,
      role: MessageRole.ASSISTANT,
      type: MessageType.RESULT,
      fragments: {
        create: {
          sandboxUrl,
          title: fragmentTitle,
          files,
        },
      },
    },
  });
}

export async function executeCodeAgentRun({
  projectId,
  prompt,
  logger = console,
}) {
  try {
    const sandbox = await createSandboxPhase();
    const previousMessages = await loadMessagesPhase(projectId);
    const runResult = await runAgentPhase({
      sandbox,
      prompt,
      previousMessages,
      logger,
    });
    const runtimeResult = await prepareRuntimePhase({
      sandbox,
      files: runResult.files,
      shadcnUtilsPath: runResult.shadcnUtilsPath,
      logger,
    });
    const metaResult = await generateMetaPhase(
      runResult.summary,
      runtimeResult.isError,
      logger
    );

    await saveResultPhase({
      projectId,
      isError: runtimeResult.isError,
      responseText: metaResult.responseText,
      fragmentTitle: metaResult.fragmentTitle,
      sandboxUrl: runtimeResult.sandboxUrl,
      files: runtimeResult.files,
    });

    return {
      ok: !runtimeResult.isError,
      url: runtimeResult.sandboxUrl,
      title: metaResult.fragmentTitle,
      files: runtimeResult.files,
      summary: runResult.summary,
    };
  } catch (error) {
    logger.error("code-agent failure", error);

    if (projectId) {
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

    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
      url: null,
      title: "Untitled",
      files: {},
      summary: "",
    };
  }
}
