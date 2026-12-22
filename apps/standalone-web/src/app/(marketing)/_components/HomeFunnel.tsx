"use client";

import { FunnelAiDemo } from "./FunnelAiDemo";
import { Skeleton } from "@/components/ui/skeleton";
import { readyRealConversationsCount } from "@/lib/real-conversations/contract";
import { useTheme } from "@/components/ui/theme";
import { useDemoProfile } from "../InsightsShowcase";
import {
  TinderProfileProvider,
  useTinderProfile,
} from "@/app/app/insights/tinder/[tinderId]/TinderProfileProvider";
import { TinderInsightsFunnelSVG } from "@/app/app/insights/tinder/[tinderId]/_components/TinderInsightsFunnelSVG";

function DemoFunnel() {
  const { meta } = useTinderProfile();
  const { resolvedTheme } = useTheme();
  if (!meta) return null;
  const combinedSwipesTotal =
    (meta.swipeLikesTotal ?? 0) + (meta.swipePassesTotal ?? 0);
  return (
    <>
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
      <FunnelAiDemo
        messages={meta.conversationsWithMessages ?? 0}
        swipes={combinedSwipesTotal}
        theme={resolvedTheme}
      />
    </>
  );
}

/** The demo profile's swipe funnel, the same chart as on Insights. */
export function HomeFunnel() {
  const { demoData, containerRef } = useDemoProfile();
  return (
    <div
      ref={containerRef}
      className="border-border bg-card @container overflow-hidden rounded-[20px] border"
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
        <Skeleton className="box-content aspect-[1000/904] w-full rounded-none pb-[clamp(148px,30cqw,192px)]" />
      )}
    </div>
  );
}
