"use client";

import { InsightsChatTrigger } from "@/components/assistant/InsightsChatShell";
import { useHingeInsights } from "../HingeInsightsProvider";
import { HingeInsightsSkeleton } from "./LoadingSkeletons";
import { HingeInsightsSummary } from "./HingeInsightsSummary";
import { HingeActivityChart } from "./HingeActivityChart";
import { HingeFunnel } from "./HingeFunnel";
import { ProfileOverview } from "./ProfileOverview";
import { HingeWhoLikedFirst } from "./HingeWhoLikedFirst";
import { HingeConversationLengths } from "./HingeConversationLengths";
import { LikeHeatmap } from "@/app/app/insights/_shared/LikeHeatmap";
import { InsightsNextRow } from "@/app/app/insights/_shared/InsightsNextRow";

export function MainHingeInsightsContent() {
  const { usageLoading, summary, isOwner, profile } = useHingeInsights();

  if (usageLoading) {
    return <HingeInsightsSkeleton />;
  }

  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      <HingeInsightsSummary actions={<InsightsChatTrigger />} />

      <HingeActivityChart />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <HingeFunnel />
        <div className="flex min-w-0 flex-col gap-6">
          <ProfileOverview className="w-full" />
          <HingeWhoLikedFirst />
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <LikeHeatmap likeTimes={profile?.insights.likeTimes} />
        <HingeConversationLengths />
      </div>

      {isOwner && (
        <InsightsNextRow
          app="hinge"
          dataTo={summary?.lastDay ? new Date(summary.lastDay) : null}
        />
      )}
    </div>
  );
}
