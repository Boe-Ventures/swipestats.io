"use client";

import { InsightsChatTrigger } from "@/components/assistant/InsightsChatShell";

import { Users } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { useTinderProfile } from "../TinderProfileProvider";
import { InsightsNextRow } from "@/app/app/insights/_shared/InsightsNextRow";
import { ActivityCalendar } from "./ActivityCalendar";
import { MasterActivityChart } from "./charts/MasterActivityChart";
import { MessagesMetaCard } from "./MessagesMetaCard";
import { ProfileOverview } from "./ProfileOverview";
import { TinderInsightsFunnel } from "./TinderInsightsFunnel";
import { UpgradeAccountCTA } from "./UpgradeAccountCTA";
import { MainInsightsSkeleton } from "./LoadingSkeletons";
import { CohortBenchmarksSection } from "./CohortBenchmarksSection";
import { AiRoastCard } from "./AiRoastCard";
import { SwipeRankCard } from "./SwipeRankCard";
import { ShareButton } from "@/components/ShareButton";
import { InsightsSummary } from "./InsightsSummary";
import {
  ProfileCompareRow,
  ProfileFacts,
  ProfilePhotoGallery,
} from "./ProfilePhotoGallery";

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
      />
      <ButtonLink
        href={`/app/insights/tinder/${tinderId}/compare`}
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
    <div className="flex flex-col gap-6 sm:gap-8">
      <InsightsSummary actions={actions} />

      <MasterActivityChart />

      {/* The swipe funnel Sankey beside who the profile is. */}
      <div className="grid gap-6 lg:grid-cols-2">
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
          footer={isOwner ? <ProfileCompareRow /> : undefined}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <MessagesMetaCard />
        {isOwner && <AiRoastCard />}
      </div>

      {isOwner && <SwipeRankCard />}

      {/* Private, fact-backed cohort benchmarks */}
      {isOwner && <CohortBenchmarksSection />}

      <ActivityCalendar />

      {/* Upgrade CTA for anonymous owners */}
      {isAnonymous && isOwner && <UpgradeAccountCTA />}

      {isOwner && (
        <InsightsNextRow app="tinder" dataTo={profile.lastDayOnApp} />
      )}
    </div>
  );
}
