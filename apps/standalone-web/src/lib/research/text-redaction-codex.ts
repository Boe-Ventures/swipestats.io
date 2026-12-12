import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import {
  applyQuotedReplacements,
  modelInput,
  REDACTION_SYSTEM_PROMPT,
  replacementsSchema,
  TEXT_REDACTION_VERSION,
  textProfileSchema,
  type Conversation,
} from "./text-redaction";
import { isErrnoException } from "@/lib/utils/guards";

const batchSchema = z.object({
  conversations: z.array(
    z.object({
      id: z.string(),
      replacements: replacementsSchema.shape.replacements,
    }),
  ),
});

export function applyCodexBatch(conversations: Conversation[], value: unknown) {
  const parsed = batchSchema.parse(value);
  const ids = new Set(parsed.conversations.map((item) => item.id));
  if (
    new Set(conversations.map((item) => item.id)).size !==
      conversations.length ||
    ids.size !== parsed.conversations.length ||
    ids.size !== conversations.length ||
    conversations.some((item) => !ids.has(item.id))
  )
    throw new Error(
      "Codex result must account for every conversation exactly once",
    );
  const resultsById = new Map(
    parsed.conversations.map((item) => [item.id, item]),
  );
  return conversations.map((conversation) => {
    const result = resultsById.get(conversation.id);
    // Unreachable: the ID checks above cover every conversation.
    if (!result) throw new Error("Codex result is missing a conversation");
    return applyQuotedReplacements(conversation, result.replacements);
  });
}

const codexUsageSchema = z.object({
  input_tokens: z.number(),
  cached_input_tokens: z.number(),
  output_tokens: z.number(),
});

/** One line of `codex exec --json` output, as far as we read it. */
const codexEventSchema = z.object({
  type: z.string(),
  item: z.object({ type: z.string() }).nullish(),
  usage: z.unknown().optional(),
});

/** The `completed.json` checkpoint written after a successful batch. */
const codexBatchResultSchema = z.object({
  fingerprint: z.string(),
  redacted: textProfileSchema.shape.conversations,
  elapsedMs: z.number(),
  usage: codexUsageSchema,
});
export type CodexBatchResult = z.infer<typeof codexBatchResultSchema>;

export function createCodexTextRedactor(options: {
  outputDirectory: string;
  model?: string;
  reasoning?: "low" | "medium" | "high";
}) {
  const model = options.model ?? "gpt-6.1-terra";
  const reasoning = options.reasoning ?? "medium";
  const configuration = {
    adapterVersion: 1,
    version: TEXT_REDACTION_VERSION,
    policy: REDACTION_SYSTEM_PROMPT,
    schema: z.toJSONSchema(batchSchema),
    model,
    reasoning,
  };
  async function redactBatch(conversations: Conversation[]) {
    if (JSON.stringify(modelInput(conversations)).length > 60000)
      throw new Error(
        "Codex batch exceeds 60000 characters; keep conversations intact",
      );
    const fingerprint = createHash("sha256")
      .update(JSON.stringify({ configuration, conversations }))
      .digest("hex");
    const directory = path.resolve(options.outputDirectory, fingerprint);
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const checkpoint = path.join(directory, "completed.json");
    try {
      const cached = codexBatchResultSchema.parse(
        JSON.parse(await readFile(checkpoint, "utf8")),
      );
      if (cached.fingerprint !== fingerprint)
        throw new Error("Codex checkpoint mismatch");
      return { ...cached, cached: true };
    } catch (error) {
      if (!isErrnoException(error) || error.code !== "ENOENT") throw error;
    }
    const schemaPath = path.join(directory, "schema.json");
    const resultPath = path.join(directory, "response.json");
    await writeFile(schemaPath, JSON.stringify(configuration.schema), {
      mode: 0o600,
    });
    await writeFile(resultPath, "", { mode: 0o600 });
    const prompt = `${REDACTION_SYSTEM_PROMPT}\nReturn one result for EVERY supplied conversation, including an empty replacements list when appropriate. Never mix context between conversations. Do not use tools, inspect files or execute commands. Only classify the supplied data and return schema-conforming JSON.\nCONVERSATION DATA:\n${JSON.stringify(modelInput(conversations))}`;
    // Keep subscription authentication, but never pass application/API credentials.
    const env = {
      NODE_ENV: process.env.NODE_ENV ?? "development",
      ...Object.fromEntries(
        [
          "PATH",
          "HOME",
          "TMPDIR",
          "CODEX_HOME",
          "LANG",
          "SSL_CERT_FILE",
          "SSL_CERT_DIR",
          "NIX_SSL_CERT_FILE",
          "HTTPS_PROXY",
          "HTTP_PROXY",
          "ALL_PROXY",
          "NO_PROXY",
          "https_proxy",
          "http_proxy",
          "all_proxy",
          "no_proxy",
          "WS_PROXY",
          "WSS_PROXY",
          "ws_proxy",
          "wss_proxy",
          "CODEX_NETWORK_PROXY_ACTIVE",
          "CODEX_SANDBOX_NETWORK_DISABLED",
        ].flatMap((key): [string, string][] => {
          const value = process.env[key];
          return value === undefined ? [] : [[key, value]];
        }),
      ),
    };
    const started = Date.now();
    const child = spawn(
      "codex",
      [
        "exec",
        "--ephemeral",
        "--ignore-user-config",
        "--skip-git-repo-check",
        "--sandbox",
        "read-only",
        "--disable",
        "shell_tool",
        "--color",
        "never",
        "--json",
        "--model",
        model,
        "--config",
        `model_reasoning_effort="${reasoning}"`,
        "--config",
        'forced_login_method="chatgpt"',
        "--config",
        'model_provider="openai"',
        "--config",
        'approval_policy="never"',
        "--output-schema",
        schemaPath,
        "--output-last-message",
        resultPath,
        "--cd",
        directory,
        "-",
      ],
      { env, stdio: ["pipe", "pipe", "pipe"] },
    );
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    child.stdout.on("data", (data: Buffer) => {
      stdout += data.toString();
    });
    child.stderr.on("data", (data: Buffer) => {
      stderr += data.toString();
    });
    child.stdin.on("error", () => undefined);
    child.stdin.end(prompt);
    const timeout = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, 180000);
    let code: number | null;
    try {
      code = await new Promise<number | null>((resolve, reject) => {
        child.on("error", reject);
        child.on("close", resolve);
      });
    } finally {
      clearTimeout(timeout);
    }
    await writeFile(path.join(directory, "events.jsonl"), stdout, {
      mode: 0o600,
    });
    await writeFile(path.join(directory, "stderr.log"), stderr, {
      mode: 0o600,
    });
    if (timedOut || code !== 0)
      throw new Error(
        `Codex ${timedOut ? "timed out" : `exited ${code}`}; inspect private logs. No API fallback.`,
      );
    const events = stdout
      .split("\n")
      .filter(Boolean)
      .map((line) => codexEventSchema.parse(JSON.parse(line)));
    if (
      events.some(
        (event) =>
          event.item &&
          !["agent_message", "reasoning"].includes(event.item.type),
      )
    )
      throw new Error("Unexpected Codex tool activity; inspect private logs");
    const completed = events
      .slice()
      .reverse()
      .find((event) => event.type === "turn.completed");
    const usage = codexUsageSchema.safeParse(completed?.usage);
    if (!usage.success) throw new Error("Codex did not report completed usage");
    const redacted = applyCodexBatch(
      conversations,
      JSON.parse(await readFile(resultPath, "utf8")),
    );
    const result: CodexBatchResult = {
      fingerprint,
      redacted,
      elapsedMs: Date.now() - started,
      usage: usage.data,
    };
    await writeFile(`${checkpoint}.partial`, JSON.stringify(result), {
      mode: 0o600,
    });
    await rename(`${checkpoint}.partial`, checkpoint);
    return { ...result, cached: false };
  }
  return {
    configuration,
    redactBatch,
    async redact(conversation: Conversation) {
      const [redacted] = (await redactBatch([conversation])).redacted;
      // applyCodexBatch returns exactly one result per input conversation.
      if (!redacted) throw new Error("Codex returned no redaction");
      return redacted;
    },
  };
}
