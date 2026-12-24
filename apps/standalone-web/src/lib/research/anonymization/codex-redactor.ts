import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import path from "node:path";

import type { ReviewHints } from "./hints";
import { createRedactor } from "./messages";
import { runCodexJson } from "./models/codex";
import { TEXT_PIPELINE } from "./policy";

/** The operator's redactor. Rejected answers stay in the private directory. */
export function createMessageRedactor(
  outputDirectory: string,
  run: typeof runCodexJson = runCodexJson,
  hints?: ReviewHints,
) {
  const directory = path.resolve(outputDirectory);
  return createRedactor(
    async (request) => {
      await mkdir(directory, { recursive: true, mode: 0o700 });
      return run({
        ...request,
        directory,
        model: TEXT_PIPELINE.redactor,
        reasoning: TEXT_PIPELINE.reasoning,
      });
    },
    hints,
    async (feedback, response) => {
      const failed = await mkdtemp(path.join(directory, "invalid-"));
      await writeFile(
        path.join(failed, "response.json"),
        JSON.stringify({ feedback, response }),
        { mode: 0o600 },
      );
    },
  );
}
