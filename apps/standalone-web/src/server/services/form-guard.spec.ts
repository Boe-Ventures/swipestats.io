import { expect, test } from "bun:test";

const run = (args: string[], env: Record<string, string | undefined> = {}) =>
  Bun.spawn([process.execPath, ...args], {
    stdout: "inherit",
    stderr: "pipe",
    env: { ...process.env, ...env },
  });

// Types cannot see a public form that skips the bot check, a limit that leaks
// under parallel calls, or an IP address stored in the clear.
test("Public forms refuse bots and repeated tries", async () => {
  const child = run(["test/fixtures/form-guard.ts"]);
  const errors = await new Response(child.stderr).text();
  expect(await child.exited, errors).toBe(0);
}, 60_000);

test("Production stays closed without a Turnstile secret", async () => {
  const child = run(["test/fixtures/form-guard.ts", "missing-secret"]);
  const errors = await new Response(child.stderr).text();
  expect(await child.exited, errors).toBe(0);
}, 60_000);

// Preview addresses are public: a test key there would let every bot through.
test.each(["test-key-local", "test-key-public"])(
  "Test keys only count for local work (%s)",
  async (mode) => {
    const child = run(["test/fixtures/form-guard.ts", mode]);
    const errors = await new Response(child.stderr).text();
    expect(await child.exited, errors).toBe(0);
  },
  60_000,
);

// A release with missing or test keys must stop at the build, which loads env.
test("Production does not build without real Turnstile keys", async () => {
  const build = async (key: string, secret: string) => {
    const child = run(["-e", 'await import("./src/env.ts")'], {
      SKIP_ENV_VALIDATION: undefined,
      VERCEL_ENV: "production",
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: key,
      TURNSTILE_SECRET_KEY: secret,
    });
    const errors = await new Response(child.stderr).text();
    await child.exited;
    return {
      siteKey: errors.includes('"NEXT_PUBLIC_TURNSTILE_SITE_KEY must be'),
      secret: errors.includes('"TURNSTILE_SECRET_KEY must be'),
    };
  };
  expect(await build("", "")).toEqual({ siteKey: true, secret: true });
  expect(
    await build(
      "1x00000000000000000000AA",
      "1x0000000000000000000000000000000AA",
    ),
  ).toEqual({ siteKey: true, secret: true });
  expect(await build("0x4fictional", "0x4fictional")).toEqual({
    siteKey: false,
    secret: false,
  });
}, 60_000);
