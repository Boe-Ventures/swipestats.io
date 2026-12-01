import "@/components/ui/styles/globals.css";

import { type Metadata } from "next";
import { Inter, Geist_Mono } from "next/font/google";
import { NuqsAdapter } from "nuqs/adapters/next/app";

import { env } from "@/env";
import homepageOg from "@/lib/generated/homepage-og.png";

import { cn } from "@/components/ui/lib/utils";
import { ThemeProvider, themeDetectorScript } from "@/components/ui/theme";
import { Toaster } from "@/components/ui/toast";

import { DomainProvider } from "@/domain/react";
import { UpgradeProvider } from "@/contexts/UpgradeContext";
import { AnalyticsProvider } from "@/contexts/AnalyticsProvider";
import { Analytics as VercelAnalytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

export const metadata: Metadata = {
  // Resolves relative + file-based (opengraph-image) URLs to absolute ones.
  // Env-derived so preview deployments produce og:image URLs on the preview
  // domain (prod → www.swipestats.io, branch → its VERCEL_BRANCH_URL).
  metadataBase: new URL(env.NEXT_PUBLIC_BASE_URL),
  title: {
    template: "%s | SwipeStats",
    default: "SwipeStats - Analyze Your Dating App Data",
  },
  description:
    "Upload your Tinder or Hinge data anonymously and get insights into your dating patterns. Compare with others worldwide.",
  icons: [
    { rel: "icon", url: "/images/brand/heart-tile.svg", type: "image/svg+xml" },
    { rel: "icon", url: "/icon.png", type: "image/png" },
    { rel: "apple-touch-icon", url: "/icon.png" },
  ],
  openGraph: {
    type: "website",
    siteName: "SwipeStats",
    locale: "en_US",
    images: [
      {
        url: homepageOg.src,
        width: 1200,
        height: 630,
        alt: "SwipeStats - Analyze Your Dating App Data",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    creator: "@swipestats_io",
    images: [homepageOg.src],
  },
};

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
  preload: true,
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
  preload: true,
});

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn(inter.variable, geistMono.variable)}
    >
      <body className="bg-background text-foreground min-h-screen font-sans antialiased">
        {/* Apply the saved theme before the browser parses the page content. */}
        <script dangerouslySetInnerHTML={{ __html: themeDetectorScript }} />
        <DomainProvider>
          <ThemeProvider>
            <AnalyticsProvider>
              <UpgradeProvider>
                <NuqsAdapter>{children}</NuqsAdapter>
                <Toaster />
              </UpgradeProvider>
            </AnalyticsProvider>
          </ThemeProvider>
        </DomainProvider>
        <VercelAnalytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
