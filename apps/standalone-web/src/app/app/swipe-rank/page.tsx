import type { Metadata } from "next";

import { checkAdminAuth } from "@/lib/admin-auth";
import { SWIPE_RANK_LIVE } from "@/lib/swipe-rank/launch";
import { SwipeRankAppClient } from "./SwipeRankAppClient";
import { SwipeRankComingSoon } from "./SwipeRankComingSoon";

export const metadata: Metadata = {
  title: "SwipeRank",
};

export default async function SwipeRankAppPage() {
  if (SWIPE_RANK_LIVE) return <SwipeRankAppClient />;

  const { isAuthorized } = await checkAdminAuth();
  if (!isAuthorized) return <SwipeRankComingSoon />;

  return (
    <>
      <p className="bg-muted text-muted-foreground mb-6 rounded-[10px] px-4 py-2.5 text-sm">
        Admin preview. Everyone else sees &quot;Coming soon&quot;.
      </p>
      <SwipeRankAppClient />
    </>
  );
}
