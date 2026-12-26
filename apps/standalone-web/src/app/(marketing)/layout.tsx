import type { Metadata } from "next";

import { InsightsChatShell } from "@/components/assistant/InsightsChatShell";

import Footer from "./Footer";
import { MarketingHeader } from "./MarketingHeader";

export const metadata: Metadata = {
  title: {
    template: "%s | SwipeStats",
    default: "SwipeStats - Analyze Your Dating App Data",
  },
  description:
    "Upload your Tinder or Hinge data anonymously and get insights into your dating patterns. Compare with others worldwide.",
  openGraph: {
    title: "SwipeStats - Analyze Your Dating App Data",
    description:
      "Upload your Tinder or Hinge data anonymously and get insights into your dating patterns. Compare with others worldwide.",
    type: "website",
    siteName: "SwipeStats",
    images: [
      {
        url: "/SwipeStats-og.png",
        width: 1200,
        height: 630,
        alt: "SwipeStats - Analyze Your Dating App Data",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "SwipeStats - Analyze Your Dating App Data",
    description:
      "Upload your Tinder or Hinge data anonymously and get insights into your dating patterns. Compare with others worldwide.",
    creator: "@swipestats_io",
    images: ["/SwipeStats-og.png"],
  },
};

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <InsightsChatShell>
      <div className="bg-background">
        <MarketingHeader />
        <main className="bg-background relative isolate z-10 shadow-[0_36px_90px_-24px_oklch(0_0_0/0.35)]">
          {children}
        </main>
        <Footer />
      </div>
    </InsightsChatShell>
  );
}
