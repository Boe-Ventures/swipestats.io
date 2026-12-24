"use client";

import { FunnelAiDemo } from "./FunnelAiDemo";
import { Skeleton } from "@/components/ui/skeleton";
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
      {/* The window above shows the whole funnel, so this one starts at the
          matches: 380 of the drawing's 1000 units are cut from its top. */}
      <div className="overflow-hidden [mask-image:linear-gradient(transparent,black_16%)]">
        <div className="-mt-[38%]">
          <TinderInsightsFunnelSVG
            globalMeta={{
              ...meta,
              combinedSwipesTotal,
              // The demo below draws this stage, with its own numbers.
              realConversations: null,
            }}
            customData={undefined}
            hasCustomData={false}
            variant="neutral"
            theme={resolvedTheme}
          />
        </div>
      </div>
      <FunnelAiDemo
        messages={meta.conversationsWithMessages ?? 0}
        swipes={combinedSwipesTotal}
        theme={resolvedTheme}
      />
    </>
  );
}

/** The demo profile's funnel from matches down, continued by AI. */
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
        <Skeleton className="box-content aspect-[1000/604] w-full rounded-none pb-[clamp(148px,30cqw,192px)]" />
      )}
    </div>
  );
}
