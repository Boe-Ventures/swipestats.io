import { expect, spyOn, test } from "bun:test";

// Exercise the SDK serializer to protect the operational payload/PII boundary.
const { reportDatasetCheckoutFailure } = await import("./checkout-monitoring");
const client = await import("@/server/clients/posthog.client");

test("serializes valid exceptions without customer data, credentials or causes", async () => {
  // A fresh process isolates the SDK and env snapshot from other suites' mocks.
  const privateValue = crypto.randomUUID();
  const child = Bun.spawn(
    [
      process.execPath,
      "--preload",
      "./test/setup.ts",
      "-e",
      `
    import { gunzipSync } from "node:zlib";
    const bodies = [];
    globalThis.fetch = Object.assign(async (_url, init) => {
      const body = init?.body;
      if (typeof body === "string") bodies.push(body);
      else if (body instanceof Blob) bodies.push(gunzipSync(Buffer.from(await body.arrayBuffer())).toString());
      return Response.json({ status: "Ok" });
    }, { preconnect: globalThis.fetch.preconnect });
    const { reportDatasetCheckoutFailure } = await import("./src/server/services/checkout-monitoring");
    const { captureException } = await import("./src/server/clients/posthog.client");
    const context = {
      checkoutAttemptId: "chk_test_monitoring", tier: "STANDARD",
      reason: "provider_error", statusCode: 422,
      email: process.env.CHECKOUT_TEST_PRIVATE_VALUE + "@example.com",
      error: new Error(process.env.CHECKOUT_TEST_PRIVATE_VALUE),
      licenseKey: process.env.CHECKOUT_TEST_PRIVATE_VALUE,
    };
    await reportDatasetCheckoutFailure(context);
    await captureException(new Error("Safe message", { cause: context }));
    console.log(bodies.join("\\n"));
  `,
    ],
    {
      env: {
        ...process.env,
        NEXT_PUBLIC_POSTHOG_KEY: "phc_test_checkout_monitoring",
        VERCEL_ENV: "development",
        CHECKOUT_TEST_PRIVATE_VALUE: privateValue,
      },
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  const payload = await new Response(child.stdout).text();
  expect(await child.exited).toBe(0);
  expect(payload).toContain('"$exception_list"');
  expect(payload).toContain("Dataset checkout failed");
  expect(payload).toContain('"feature":"dataset_checkout"');
  expect(payload).toContain('"reason":"provider_error"');
  expect(payload).toContain('"checkoutAttemptId":"chk_test_monitoring"');
  expect(payload).toContain('"environment":"non-production"');
  expect(payload).toContain('"$process_person_profile":false');
  expect(payload).not.toContain(privateValue);
});

test("a monitoring outage cannot reject checkout reporting or expose its error", async () => {
  const privateValue = "private-provider-response";
  const captureSpy = spyOn(client, "captureException").mockRejectedValue(
    new Error(privateValue),
  );
  const logSpy = spyOn(console, "error").mockImplementation(() => undefined);
  try {
    const result = await reportDatasetCheckoutFailure({
      checkoutAttemptId: "chk_test_outage",
      tier: "STARTER",
      reason: "request_exception",
      statusCode: null,
    });
    expect(result).toBeUndefined();
    expect(JSON.stringify(logSpy.mock.calls)).not.toContain(privateValue);
  } finally {
    captureSpy.mockRestore();
    logSpy.mockRestore();
  }
});
