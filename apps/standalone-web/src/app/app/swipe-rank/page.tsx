import type { Metadata } from "next";

import { SwipeRankAppClient } from "./SwipeRankAppClient";

export const metadata: Metadata = {
  title: "SwipeRank",
};

export default function SwipeRankAppPage() {
  return <SwipeRankAppClient />;
}
