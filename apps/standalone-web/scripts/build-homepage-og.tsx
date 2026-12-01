import { mkdir, readFile, writeFile } from "node:fs/promises";
import { ImageResponse } from "next/og";

import { MarketingOgCard } from "../src/lib/marketing-og-card";

const appRoot = new URL("../", import.meta.url);
const [screenshot, logo] = await Promise.all([
  readFile(new URL("public/images/og/screenshots/home-dashboard.jpg", appRoot)),
  readFile(new URL("public/images/logo/swipestats-logo.png", appRoot)),
]);
const response = new ImageResponse(
  <MarketingOgCard
    title="Your dating data, finally visualized"
    path="/"
    variant="hero"
    screenshotUrl={`data:image/jpeg;base64,${screenshot.toString("base64")}`}
    logoUrl={`data:image/png;base64,${logo.toString("base64")}`}
  />,
  { width: 1200, height: 630 },
);
const output = new URL("src/lib/generated/", appRoot);
await mkdir(output, { recursive: true });
await writeFile(
  new URL("homepage-og.png", output),
  Buffer.from(await response.arrayBuffer()),
);
console.log("Generated homepage preview from local assets");
