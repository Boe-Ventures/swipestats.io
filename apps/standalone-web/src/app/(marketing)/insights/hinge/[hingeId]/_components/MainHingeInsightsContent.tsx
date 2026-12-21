"use client";

import { InsightsChatTrigger } from "@/components/assistant/InsightsChatShell";
import { Users } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { ShareButton } from "@/components/ShareButton";
import { useHingeInsights } from "../HingeInsightsProvider";
import { HingeInsightsSkeleton } from "./LoadingSkeletons";
import { HingeInsightsSummary } from "./HingeInsightsSummary";
import { HingeActivityChart } from "./HingeActivityChart";
import { HingeFunnel } from "./HingeFunnel";
import { ProfileOverview } from "./ProfileOverview";
import { HingeWhoLikedFirst } from "./HingeWhoLikedFirst";
import { HingeLikeHeatmap } from "./HingeLikeHeatmap";
import { HingeConversationLengths } from "./HingeConversationLengths";
import { DataRequestCTA } from "../../../_shared/DataRequestCTA";
import { DirectoryCtaCard } from "../../../_shared/DirectoryCtaCard";
import NewsletterCTA from "../../../../NewsletterCTA";

export function MainHingeInsightsContent() {
  const { usageLoading, hingeId } = useHingeInsights();

  if (usageLoading) {
    return <HingeInsightsSkeleton />;
  }

  const actions = (
    <div className="flex flex-wrap gap-2">
      <InsightsChatTrigger />
      <ShareButton
        title="My Hinge Stats"
        text="Check out my Hinge analytics!"
      />
      <ButtonLink
        href={`/insights/hinge/${hingeId}/compare`}
        variant="outline"
        size="sm"
        className="gap-2"
      >
        <Users className="h-4 w-4" />
        <span className="hidden sm:inline">Compare</span>
      </ButtonLink>
    </div>
  );

  return (
    <main className="bg-background min-h-screen">
      <div className="ss-wrap space-y-6 py-8 sm:space-y-8 sm:py-12">
        <HingeInsightsSummary actions={actions} />

        <HingeActivityChart />

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <HingeFunnel />
          <div className="flex min-w-0 flex-col gap-6">
            <ProfileOverview className="w-full" />
            <HingeWhoLikedFirst />
          </div>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-2">
          <HingeLikeHeatmap />
          <HingeConversationLengths />
        </div>

        <DataRequestCTA />
        <DirectoryCtaCard />
        <NewsletterCTA />
      </div>
    </main>
  );
}
