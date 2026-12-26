/**
 * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation. This is especially useful
 * for Docker builds.
 */
import { envSelect } from "./src/env";
import type { NextConfig } from "next";
import { withPostHogConfig } from "@posthog/nextjs-config";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

// Pin the workspace root to this project. Without this, Next.js walks up to
// the parent boe-ventures/ directory (which has a stray package.json +
// bun.lock from an accidental `bun install`) and resolves modules from there,
// breaking CSS imports like `tw-animate-css` that only live in
// swipestats/node_modules.
const projectRoot = dirname(fileURLToPath(import.meta.url));
const postHogPersonalApiKey = process.env.POSTHOG_PERSONAL_API_KEY;

// RFC 8288 Link header for agent discovery on the homepage. Points crawlers
// and LLMs at machine-readable resources - llms.txt, sitemap, the public
// research dataset, and key policy/help pages - without them having to parse
// HTML first. Relation types are IANA-registered where possible; the dataset
// uses "alternate" as the closest registered fit for a downloadable data
// representation of the site.
const agentDiscoveryLinkHeader = [
  '</llms.txt>; rel="describedby"; type="text/plain"; title="SwipeStats for AI agents"',
  '</index.md>; rel="alternate"; type="text/markdown"; title="SwipeStats homepage in Markdown"',
  '</sitemap.xml>; rel="sitemap"; type="application/xml"',
  '</downloads/swipestats-demo-dataset.jsonl>; rel="alternate"; type="application/jsonl"; title="SwipeStats free demo dataset"',
  '</research>; rel="related"; title="Research datasets"',
  '</how-to-request-your-data>; rel="help"',
  '</contact>; rel="author"',
  '</privacy>; rel="privacy-policy"',
  '</tos>; rel="terms-of-service"',
].join(", ");

const config: NextConfig = {
  // The generated AGENTS.md block breaks our copy rule (bun copy:check).
  agentRules: false,
  env: {
    // The browser names the access of the store its upload token is for.
    NEXT_PUBLIC_UPLOAD_DATA_ACCESS: process.env.BLOB_PRIVATE_READ_WRITE_TOKEN
      ? "private"
      : "public",
  },
  allowedDevOrigins: [
    ...(process.env.NODE_ENV === "development" && process.env.LOCAL_DEV_ORIGIN
      ? [new URL(process.env.LOCAL_DEV_ORIGIN).hostname]
      : []),
    "swipestats.localhost",
    "*.swipestats.localhost",
  ],

  /** Enable MDX pages */
  pageExtensions: ["ts", "tsx", "md", "mdx"],
  /** TypeScript 7 has no compiler API; `next build` type-checks via its CLI. */
  experimental: { useTypeScriptCli: true },

  turbopack: {
    root: process.env.DRAUPNIR_WORKSPACE_ROOT ?? projectRoot,
  },

  outputFileTracingRoot: process.env.DRAUPNIR_WORKSPACE_ROOT ?? projectRoot,

  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "media.rayatheapp.com",
        pathname: "/large/*",
        search: "",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "*.vercel-storage.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "*.gotinder.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "*.hingecdn.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "hinge-res.cloudinary.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "media.hingenexus.com",
        pathname: "/**",
      },
    ],
    localPatterns: [
      {
        pathname: "/api/**",
        // Omitting 'search' allows all query strings
      },
      {
        pathname: "/**",
        // Allow all local images (public folder)
      },
    ],
  },
  trailingSlash: false,
  skipTrailingSlashRedirect: true,

  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "X-Frame-Options",
            value: "SAMEORIGIN",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'self'",
          },
        ],
      },
      {
        source: "/",
        headers: [{ key: "Link", value: agentDiscoveryLinkHeader }],
      },
    ];
  },

  async redirects() {
    return [
      // Legacy insights URL redirect
      {
        source: "/insights/:tinderId",
        destination: "/insights/tinder/:tinderId",
        permanent: true, // 308 redirect for SEO
      },
      // Insights live in the app. /insights/tinder/:id and /insights/hinge/:id
      // are the public pages behind shared links; the old pages under them,
      // and Raya, are only in the app.
      {
        source: "/insights/:provider(tinder|hinge)/:id/:path+",
        destination: "/app/insights/:provider/:id/:path+",
        permanent: false,
      },
      {
        source: "/insights/raya/:path*",
        destination: "/app/insights/raya/:path*",
        permanent: false,
      },
      // The demo is the window on the homepage.
      { source: "/demo", destination: "/#demo", permanent: false },
      // Not in this release: the profile directory and the pages that chart
      // several profiles together. Remove these to bring them back, with their
      // links in the footer, sidebar, sitemap, llms.txt and ProductCard.
      { source: "/directory", destination: "/leaderboard", permanent: false },
      {
        source: "/app/insights/:provider(tinder|hinge)/:id/compare",
        destination: "/app/insights/:provider/:id",
        permanent: false,
      },
      // /app has no index page - redirect to dashboard
      {
        source: "/app",
        destination: "/app/dashboard",
        permanent: false,
      },
    ];
  },

  // PostHog reverse proxy (improves tracking reliability, bypasses ad blockers)
  async rewrites() {
    return [
      // PostHog static assets (session recordings, surveys, etc.)
      {
        source: "/ingest/static/:path*",
        destination: "https://eu-assets.i.posthog.com/static/:path*",
      },
      // PostHog API (events, feature flags, decide endpoint, etc.)
      {
        source: "/ingest/:path*",
        destination: "https://eu.i.posthog.com/:path*",
      },
    ];
  },
};

export default withPostHogConfig(config, {
  personalApiKey: postHogPersonalApiKey ?? "",
  projectId: envSelect({ prod: "26095", test: "132105" }),
  host: "https://eu.posthog.com",
  sourcemaps: {
    // Local/CI builds without the upload credential should still validate the
    // application. Vercel environments provide the key and retain uploads.
    enabled: Boolean(postHogPersonalApiKey),
    deleteAfterUpload: true,
  },
});
