import { spawn } from "node:child_process";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";

import { z } from "zod";
export const codexUsageSchema = z.object({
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

export type CodexUsage = z.infer<typeof codexUsageSchema>;
// One subscription-backed JSON call, shared by the legacy and message adapters.
export async function runCodexJson({
  directory,
  prompt,
  schema,
  model,
  reasoning,
}: {
  directory: string;
  prompt: string;
  schema: unknown;
  model: string;
  reasoning: string;
}) {
  const attemptDirectory = await mkdtemp(path.join(directory, "attempt-"));
  const schemaPath = path.join(attemptDirectory, "schema.json");
  const resultPath = path.join(attemptDirectory, "response.json");
  await writeFile(schemaPath, JSON.stringify(schema), { mode: 0o600 });
  await writeFile(resultPath, "", { mode: 0o600 });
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
      ]
        .filter((key) => process.env[key] !== undefined)
        .map((key) => [key, process.env[key]!]),
    ),
  };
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
      attemptDirectory,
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
  await writeFile(path.join(attemptDirectory, "events.jsonl"), stdout, {
    mode: 0o600,
  });
  await writeFile(path.join(attemptDirectory, "stderr.log"), stderr, {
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
        event.item && !["agent_message", "reasoning"].includes(event.item.type),
    )
  )
    throw new Error("Unexpected Codex tool activity; inspect private logs");
  const completed = events
    .slice()
    .reverse()
    .find((event) => event.type === "turn.completed");
  const usage = codexUsageSchema.safeParse(completed?.usage);
  if (!usage.success) throw new Error("Codex did not report completed usage");
  const response = await readFile(resultPath, "utf8");
  await rm(attemptDirectory, { recursive: true, force: true });
  return { response, usage: usage.data };
}
