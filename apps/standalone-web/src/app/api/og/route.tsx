import type { NextRequest } from "next/server";
import { ImageResponse } from "next/og";

import { MarketingOgCard } from "@/lib/marketing-og-card";

export const runtime = "edge";

type OgVariant = "split" | "centered" | "hero";

export async function GET(request: NextRequest) {
  try {
    const { searchParams, origin } = new URL(request.url);

    const title = searchParams.get("title") ?? "SwipeStats";
    const path = searchParams.get("path") ?? "/";
    const screenshot = searchParams.get("screenshot") ?? "";
    const rawVariant = searchParams.get("variant") ?? "centered";
    const variant: OgVariant =
      rawVariant === "split"
        ? "split"
        : rawVariant === "hero"
          ? "hero"
          : "centered";

    const logoUrl = `${origin}/images/logo/swipestats-logo.png`;

    // Resolve screenshot URL
    const rawScreenshotUrl = screenshot
      ? screenshot.startsWith("http")
        ? screenshot
        : screenshot.startsWith("/")
          ? `${origin}${screenshot}`
          : `${origin}/images/og/screenshots/${screenshot}`
      : null;

    // Inline screenshot as data URL for Satori reliability
    let screenshotUrl: string | null = null;
    if (rawScreenshotUrl) {
      try {
        const res = await fetch(rawScreenshotUrl);
        if (res.ok) {
          const buf = new Uint8Array(await res.arrayBuffer());
          let binary = "";
          for (const byte of buf) {
            binary += String.fromCharCode(byte);
          }
          const base64 = btoa(binary);
          const contentType = res.headers.get("content-type") ?? "image/jpeg";
          screenshotUrl = `data:${contentType};base64,${base64}`;
        }
      } catch {
        screenshotUrl = null;
      }
    }

    const jsx = (
      <MarketingOgCard
        title={title}
        path={path}
        variant={variant}
        screenshotUrl={screenshotUrl}
        logoUrl={logoUrl}
      />
    );

    return new ImageResponse(jsx, {
      width: 1200,
      height: 630,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? `${error.name}: ${error.message}`
        : String(error);
    console.error("OG image generation failed:", error);
    return new Response(`OG error: ${message}`, {
      status: 500,
      headers: { "content-type": "text/plain" },
    });
  }
}
