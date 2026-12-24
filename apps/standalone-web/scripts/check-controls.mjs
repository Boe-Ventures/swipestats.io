// Run with lint, including in standalone exports where there is no Git checkout.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const roots = ["src"];
for (const root of roots) {
  for (const file of readdirSync(root, { recursive: true })) {
    if (!/\.[jt]sx?$/.test(file)) continue;
    const path = join(root, file);
    const source = readFileSync(path, "utf8");
    const legacy = source.match(/\bSimple(?:Dialog|Select)\b/);
    if (!legacy) continue;
    const control = legacy[0].slice(6);
    console.error(
      path + " uses " + legacy[0] + ". Use " + control + " instead.",
    );
    process.exitCode = 1;
  }
}
