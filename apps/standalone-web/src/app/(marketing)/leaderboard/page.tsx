import type { Metadata } from "next";

import { marketingOgImage } from "@/lib/og-images";
import { SWIPE_RANK_LIVE } from "@/lib/swipe-rank/launch";
import { SwipeRankLanding } from "./SwipeRankLanding";

// A static page: every number on it belongs to one labelled demo profile.
// Live ranks are in the app at /app/swipe-rank.
export const dynamic = "force-static";

const description = SWIPE_RANK_LIVE
  ? "What's a good Tinder match rate? SwipeRank ranks yours against everyone else's on SwipeStats, with a new board every month."
  : "What's a good Tinder match rate? Coming soon: SwipeRank ranks yours against everyone else's on SwipeStats, with a new board every month.";
const ogImage = marketingOgImage({
  title: "Is your Tinder match rate any good?",
  path: "/leaderboard",
  variant: "centered",
});

export const metadata: Metadata = {
  title: "SwipeRank: the Tinder match rate leaderboard",
  description,
  alternates: { canonical: "/leaderboard" },
  openGraph: {
    title: "SwipeRank | SwipeStats",
    description,
    url: "/leaderboard",
    images: [{ url: ogImage, width: 1200, height: 630, alt: "SwipeRank" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "SwipeRank | SwipeStats",
    description,
    images: [ogImage],
  },
};

export default function SwipeRankPage() {
  return <SwipeRankLanding />;
}
