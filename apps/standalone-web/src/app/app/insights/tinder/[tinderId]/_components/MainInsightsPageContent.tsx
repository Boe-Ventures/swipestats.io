"use client";

import { ProfileCompareRow } from "@/app/app/insights/_components/ProfileCompareRow";
import { InsightsChatTrigger } from "@/components/assistant/InsightsChatShell";

import { useTinderProfile } from "../TinderProfileProvider";
import { InsightsNextRow } from "@/app/app/insights/_shared/InsightsNextRow";
import { TinderActivityCalendar } from "./TinderActivityCalendar";
import { MasterActivityChart } from "./charts/MasterActivityChart";
import { MessagesMetaCard } from "./MessagesMetaCard";
import { ProfileOverview } from "./ProfileOverview";
import { TinderInsightsFunnel } from "./TinderInsightsFunnel";
import { UpgradeAccountCTA } from "./UpgradeAccountCTA";
import { MainInsightsSkeleton } from "./LoadingSkeletons";
import { CohortBenchmarksSection } from "./CohortBenchmarksSection";
import { AiRoastCard } from "./AiRoastCard";
import { SwipeRankCard } from "./SwipeRankCard";
import { SWIPE_RANK_LIVE } from "@/lib/swipe-rank/launch";
import { ShareButton } from "@/components/ShareButton";
import { InsightsSummary } from "./InsightsSummary";
import { ProfileFacts, ProfilePhotoGallery } from "./ProfilePhotoGallery";

export function MainInsightsPageContent() {
  const { usageLoading, tinderId, profile, isOwner, isAnonymous } =
    useTinderProfile();

  if (usageLoading) {
    return <MainInsightsSkeleton />;
  }

  const actions = (
    <div className="flex flex-wrap gap-2">
      <InsightsChatTrigger />
      <ShareButton
        title="My SwipeStats"
        text="Check out my Tinder analytics!"
        path={`/insights/tinder/${tinderId}`}
      />
    </div>
  );

  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      <InsightsSummary actions={actions} />

      <MasterActivityChart />

      {/* The swipe funnel Sankey beside who the profile is. */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <TinderInsightsFunnel />
        <ProfileOverview
          className="w-full"
          showStats={false}
          photos={
            <>
              <ProfilePhotoGallery />
              <ProfileFacts />
            </>
          }
          footer={
            isOwner ? (
              <ProfileCompareRow isAnonymous={isAnonymous} />
            ) : undefined
          }
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <MessagesMetaCard />
        {isOwner && <AiRoastCard />}
      </div>

      {SWIPE_RANK_LIVE && isOwner && <SwipeRankCard />}

      {/* Private, fact-backed cohort benchmarks */}
      {isOwner && <CohortBenchmarksSection />}

      <TinderActivityCalendar />

      {/* Upgrade CTA for anonymous owners */}
      {isAnonymous && isOwner && <UpgradeAccountCTA />}

      {isOwner && (
        <InsightsNextRow app="tinder" dataTo={profile.lastDayOnApp} />
      )}
    </div>
  );
}
