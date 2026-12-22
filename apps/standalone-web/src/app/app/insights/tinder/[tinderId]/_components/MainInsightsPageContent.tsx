"use client";

import { InsightsChatTrigger } from "@/components/assistant/InsightsChatShell";

import { ArrowRight, Users } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { useTinderProfile } from "../TinderProfileProvider";
import { DataRequestCTA } from "@/app/app/insights/_shared/DataRequestCTA";
import { DirectoryCtaCard } from "./DirectoryCtaCard";
import { MasterActivityChart } from "./charts/MasterActivityChart";
import { MessagesMetaCard } from "./MessagesMetaCard";
import { ProfileCompareCtaCard } from "./ProfileCompareCtaCard";
import { ProfileOverview } from "./ProfileOverview";
import { TinderInsightsFunnel } from "./TinderInsightsFunnel";
import { UpgradeAccountCTA } from "./UpgradeAccountCTA";
import NewsletterCTA from "@/app/(marketing)/NewsletterCTA";
import { SwipestatsPlusCard } from "../compare/_components/SwipestatsPlusCard";
import { MainInsightsSkeleton } from "./LoadingSkeletons";
import { CohortBenchmarksSection } from "./CohortBenchmarksSection";
import { AiRoastCard } from "./AiRoastCard";
import { SwipeRankCard } from "./SwipeRankCard";
import { ShareButton } from "@/components/ShareButton";
import { InsightsSummary } from "./InsightsSummary";
import { ProfilePhotoGallery } from "./ProfilePhotoGallery";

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
          photos={<ProfilePhotoGallery />}
          footer={
            isOwner ? (
              <div className="flex items-center justify-between gap-3 border-t px-6 pt-4">
                <p className="text-muted-foreground text-sm">
                  Test which photo should lead
                </p>
                <ButtonLink
                  href="/app/profile-compare"
                  variant="outline"
                  size="sm"
                >
                  Profile Compare
                  <ArrowRight className="size-4" />
                </ButtonLink>
              </div>
            ) : undefined
          }
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <MessagesMetaCard />
        {isOwner && <AiRoastCard />}
      </div>

      {isOwner && <SwipeRankCard />}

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
  );
}
