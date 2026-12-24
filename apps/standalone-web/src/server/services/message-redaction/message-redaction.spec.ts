import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";

test("chats are redacted after an upload and failures stay out of research", () => {
  // Own process: its database, storage and model mocks must not leak.
  const result = spawnSync(
    process.execPath,
    ["test/fixtures/message-redaction.ts"],
    { encoding: "utf8" },
  );
  expect(result.stderr + result.stdout).toContain("message redaction ok");
  expect(result.status).toBe(0);
}, 60_000);
