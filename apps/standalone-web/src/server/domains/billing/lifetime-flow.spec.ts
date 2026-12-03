import { expect, test } from "bun:test";

// Prevent paid access disappearing after guest conversion, or being reported as
// activated when the signed callback never updates an account. Static checks and
// existing dataset tests do not exercise the subscription checkout/webhook flow.
test("Guest Lifetime checkout and fulfillment survive authenticated account conversion", async () => {
  const child = Bun.spawn(
    [process.execPath, "run", "test/fixtures/lifetime-billing-flow.ts"],
    { cwd: process.cwd(), stdout: "pipe", stderr: "pipe" },
  );
  const [stdout, stderr, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  expect({ code, output: code ? stdout + stderr : "passed" }).toEqual({
    code: 0,
    output: "passed",
  });
});
