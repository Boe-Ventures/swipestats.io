import { test, expect } from "bun:test";

// Static types cannot catch authorization drift between discovery, real tool
// execution and the database, or cross-account attachment reuse on a retry.
test("Profile Compare tools respect grants, ownership and independent drafts", async () => {
  const child = Bun.spawn(
    [process.execPath, "test/fixtures/profile-tools.ts"],
    {
      stdout: "inherit",
      stderr: "inherit",
      env: {
        ...process.env,
        NEXT_PUBLIC_BASE_URL: "http://localhost:3000",
        BETTER_AUTH_SECRET:
          "fictional-profile-test-secret-at-least-32-characters",
      },
    },
  );
  expect(await child.exited).toBe(0);
}, 30000);
