import type { Metadata } from "next";

import { marketingOgImage } from "@/lib/og-images";
import { SWIPE_RANK_LIVE } from "@/lib/swipe-rank/launch";
import { SwipeRankLanding } from "./SwipeRankLanding";

// A static page: every number on it belongs to one labelled demo profile.
// Live ranks are in the app at /app/swipe-rank.
export const dynamic = "force-static";

const description = SWIPE_RANK_LIVE
  ? "See how your Tinder match rate ranks against everyone else's, month by month. Upload your Tinder export to get your SwipeRank."
  : "Coming soon: see how your Tinder match rate ranks against everyone else's, month by month.";
const ogImage = marketingOgImage({
  title: "Where does your Tinder match rate rank?",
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
