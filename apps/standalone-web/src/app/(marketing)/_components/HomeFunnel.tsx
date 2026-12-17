"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { readyRealConversationsCount } from "@/lib/real-conversations/contract";
import { useTheme } from "@/components/ui/theme";
import { useDemoProfile } from "../InsightsShowcase";
import {
  TinderProfileProvider,
  useTinderProfile,
} from "../insights/tinder/[tinderId]/TinderProfileProvider";
import { TinderInsightsFunnelSVG } from "../insights/tinder/[tinderId]/_components/TinderInsightsFunnelSVG";

function DemoFunnel() {
  const { meta } = useTinderProfile();
  const { resolvedTheme } = useTheme();
  if (!meta) return null;
  const combinedSwipesTotal =
    (meta.swipeLikesTotal ?? 0) + (meta.swipePassesTotal ?? 0);
  return (
    <TinderInsightsFunnelSVG
      globalMeta={{
        ...meta,
        combinedSwipesTotal,
        realConversations: readyRealConversationsCount(meta),
      }}
      customData={undefined}
      hasCustomData={false}
      variant="neutral"
      theme={resolvedTheme}
    />
  );
}

/** The demo profile's swipe funnel, the same chart as on Insights. */
export function HomeFunnel() {
  const { demoData, containerRef } = useDemoProfile();
  return (
    <div
      ref={containerRef}
      className="border-border bg-card overflow-hidden rounded-[20px] border"
    >
      {demoData ? (
        <TinderProfileProvider
          tinderId={demoData.profile.tinderId}
          initialProfile={demoData.profile}
          initialUsage={demoData.profile.usage}
          initialEvents={demoData.events}
          readonly
        >
          <DemoFunnel />
        </TinderProfileProvider>
      ) : (
        <Skeleton className="aspect-[16/10] w-full rounded-none" />
      )}
    </div>
  );
}
