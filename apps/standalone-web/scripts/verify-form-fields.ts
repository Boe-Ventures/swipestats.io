// Run with bun scripts/verify-form-fields.ts. The fixture never opens the app or contacts an API.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const bundle = await Bun.build({
  entrypoints: [new URL("./form-fields.fixture.tsx", import.meta.url).pathname],
  target: "browser",
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
});
const script = bundle.outputs[0];
if (!bundle.success || !script)
  throw new AggregateError(bundle.logs, "Form fixture build failed");
const browser = await chromium.launch();
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    const errors: Error[] = [];
    page.on("pageerror", (error) => {
      console.error(error.message);
      errors.push(error);
    });
    page.setDefaultTimeout(4000);
    await page.addScriptTag({
      type: "module",
      content: "const process = {env:{}};\n" + (await script.text()),
    });
    const budget = page.locator('input[name="budget"]').first();
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true }).click();
    await page.locator("label").first().click();
    assert(await budget.evaluate((el) => document.activeElement === el));
    assert(
      await page.evaluate(() => {
        const ids = Array.from(
          document.querySelectorAll("[id]"),
          (el) => el.id,
        );
        return ids.length === new Set(ids).size;
      }),
    );
    await budget.fill("2");
    await button("Submit");
    await page.getByRole("alert").waitFor();
    await page.waitForFunction(
      () => document.activeElement?.getAttribute("aria-invalid") === "true",
    );
    assert(
      await budget.evaluate(
        (el) =>
          el === document.activeElement &&
          el
            .getAttribute("aria-describedby")
            ?.split(" ")
            .every((id) => document.getElementById(id)),
      ),
    );
    await button("Reset");
    assert.equal(await budget.inputValue(), "900");
    assert.equal(await page.locator('input[name="other"]').inputValue(), "777");
    assert.equal(await page.getByLabel("Tag").inputValue(), "new");
    assert.equal(await page.getByRole("alert").count(), 0);
    const date = page.getByLabel("Start date", { exact: true });
    assert.equal(await date.inputValue(), "");
    await date.pressSequentially("tom");
    assert.equal(await date.inputValue(), "tom");
    await date.fill("tomorrow");
    await date.press("Tab");
    assert.match(await date.inputValue(), /\d{4}/);
    await button("Prefill");
    assert.equal(await budget.inputValue(), "1,234.56");
    await budget.fill("");
    await budget.pressSequentially("-12.75");
    await budget.press("Tab");
    assert.equal(await budget.inputValue(), "-12.75");
    assert.match(await page.locator("output").innerText(), /"budget":-12\.75/);
    await budget.fill("1,345.67");
    await budget.press("Tab");
    assert.match(await page.locator("output").innerText(), /"budget":1345\.67/);
    assert.deepEqual(errors, []);
    await page.close();
    console.log("Form field checks passed at", width);
  }
} finally {
  await browser.close();
}
