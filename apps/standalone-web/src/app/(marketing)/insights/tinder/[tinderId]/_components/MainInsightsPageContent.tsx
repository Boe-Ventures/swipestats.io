"use client";

import { InsightsChatTrigger } from "@/components/assistant/InsightsChatShell";

import { Users } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { useTinderProfile } from "../TinderProfileProvider";
import { DataRequestCTA } from "@/app/app/insights/_shared/DataRequestCTA";
import { DirectoryCtaCard } from "./DirectoryCtaCard";
import { MasterActivityChart } from "./charts/MasterActivityChart";
import { MessagesMetaCard } from "./MessagesMetaCard";
import { ProfileCompareCtaCard } from "./ProfileCompareCtaCard";
import { ProfileOverview } from "./ProfileOverview";
import { AddEventsCard } from "./AddEventsCard";
import { CompareCard } from "./CompareCard";
import { TinderInsightsFunnel } from "./TinderInsightsFunnel";
import { UpgradeAccountCTA } from "./UpgradeAccountCTA";
import NewsletterCTA from "../../../../NewsletterCTA";
import { SwipestatsPlusCard } from "../compare/_components/SwipestatsPlusCard";
import { MainInsightsSkeleton } from "./LoadingSkeletons";
import { CohortBenchmarksSection } from "./CohortBenchmarksSection";
import { RoastCtaCard } from "./RoastCtaCard";
import { SwipeRankCard } from "./SwipeRankCard";
import { ShareButton } from "@/components/ShareButton";
import { InsightsSummary, MatchStallCard } from "./InsightsSummary";
import { ProfilePhotosCard } from "./ProfilePhotosCard";

export function MainInsightsPageContent() {
  const { usageLoading, tinderId, isOwner, isAnonymous } = useTinderProfile();

  if (usageLoading) {
    return <MainInsightsSkeleton />;
  }

  const actions = (
    <div className="flex flex-wrap gap-2">
      <InsightsChatTrigger />
      <ShareButton
        title="My SwipeStats"
        text="Check out my Tinder analytics!"
      />
      <ButtonLink
        href={`/insights/tinder/${tinderId}/compare`}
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
        <InsightsSummary actions={actions} />

        <MasterActivityChart />

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <MatchStallCard />
          <ProfileOverview className="w-full" showStats={false} />
        </div>

        <ProfilePhotosCard />

        {isOwner && <SwipeRankCard />}

        <div className="grid items-start gap-6 lg:grid-cols-2">
          <TinderInsightsFunnel />
          <div className="flex w-full min-w-0 flex-col gap-4 sm:gap-6">
            {isOwner && <RoastCtaCard />}
            <MessagesMetaCard />
            <div className="grid w-full grid-cols-2 gap-4 sm:gap-6">
              <AddEventsCard />
              <CompareCard />
            </div>
          </div>
        </div>

        {/* Row 5: Upgrade CTA for anonymous owners */}
        {isAnonymous && isOwner && <UpgradeAccountCTA />}

        <SwipestatsPlusCard tinderId={tinderId} />

        {/* Private, fact-backed cohort benchmarks */}
        {isOwner && <CohortBenchmarksSection />}

        {/* Row 7: Data Request CTA */}
        <DataRequestCTA />
        {/* Row 6: Profile Compare CTA + Directory CTA */}
        <div className="grid gap-8 lg:grid-cols-2">
          <ProfileCompareCtaCard />
          <DirectoryCtaCard />
        </div>

        {/* Row 8: Newsletter CTA - always at the bottom */}
        <NewsletterCTA />
      </div>
    </main>
  );
}
