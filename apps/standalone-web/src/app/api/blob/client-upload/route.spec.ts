import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";

test("the Blob client and the upload route agree on the request", () => {
  // Own process: its session, database and network mocks must not leak.
  const result = spawnSync(
    process.execPath,
    ["test/fixtures/client-upload-route.ts"],
    { encoding: "utf8" },
  );
  expect(result.stderr + result.stdout).toContain("client upload ok");
  expect(result.status).toBe(0);
}, 60_000);
