import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";

test("photos are reviewed after an upload and never published early", () => {
  // Own process: its database, storage and model mocks must not leak.
  const result = spawnSync(
    process.execPath,
    ["test/fixtures/photo-review.ts"],
    { encoding: "utf8" },
  );
  expect(result.stderr + result.stdout).toContain("photo review ok");
  expect(result.status).toBe(0);
}, 60_000);
