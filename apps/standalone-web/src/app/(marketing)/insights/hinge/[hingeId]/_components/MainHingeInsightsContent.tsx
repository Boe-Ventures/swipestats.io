"use client";

import { InsightsChatTrigger } from "@/components/assistant/InsightsChatShell";

import { ButtonLink } from "@/components/ui/button";

import { HingeCsvInsights } from "./HingeCsvInsights";
import { ShareButton } from "@/components/ShareButton";
import { useHingeInsights } from "../HingeInsightsProvider";
import { ProfileOverview } from "./ProfileOverview";
import { ConversationStats } from "./ConversationStats";
import { MasterHingeActivityChart } from "./charts/MasterHingeActivityChart";
import { HingeInsightsSkeleton } from "./LoadingSkeletons";
import { HingeMessagesMetaCard } from "./HingeMessagesMetaCard";
import { HingeDatingFunnel } from "./HingeDatingFunnel";
import { DataRequestCTA } from "../../../_shared/DataRequestCTA";
import { DirectoryCtaCard } from "../../../_shared/DirectoryCtaCard";
import NewsletterCTA from "../../../../NewsletterCTA";

export function MainHingeInsightsContent() {
  const { usageLoading, profile, events, hingeId } = useHingeInsights();

  if (usageLoading) {
    return <HingeInsightsSkeleton />;
  }

  return (
    <main className="bg-background min-h-screen">
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:space-y-8 sm:px-6 sm:py-12 lg:px-8">
        {/* Page Header */}
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:flex-wrap">
          <div className="space-y-2">
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl">
              Your Hinge Stats
            </h1>
            <p className="text-muted-foreground text-base sm:text-lg">
              Insights from your Hinge dating experience
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap gap-2">
            <InsightsChatTrigger />
            <ButtonLink
              variant="outline"
              size="sm"
              href={`/insights/hinge/${hingeId}/compare`}
            >
              Compare
            </ButtonLink>
            <ShareButton
              title="My Hinge Stats"
              text="Check out my Hinge analytics!"
            />
          </div>
        </div>

        {profile?.csvSummary && (
          <HingeCsvInsights summary={profile.csvSummary} events={events} />
        )}
        {profile?.csvSummary ? (
          profile.matches.length > 0 && (
            <details className="bg-card rounded-xl border p-5">
              <summary className="cursor-pointer font-semibold">
                Earlier JSON export insights
              </summary>
              <p className="text-muted-foreground my-4 text-sm">
                These charts use your retained older JSON history. They exclude
                CSV activity because Hinge does not provide identifiers that let
                us reconcile the two formats reliably.
              </p>
              <div className="space-y-6">
                <MasterHingeActivityChart />
                <HingeDatingFunnel />
                <ProfileOverview />
                <ConversationStats />
                <HingeMessagesMetaCard />
              </div>
            </details>
          )
        ) : (
          <>
            <MasterHingeActivityChart />
            <HingeDatingFunnel />
            <div className="grid gap-8 lg:grid-cols-2">
              <ProfileOverview />
              <ConversationStats />
            </div>
            <HingeMessagesMetaCard />
          </>
        )}

        {/* Data Request CTA */}
        <DataRequestCTA />

        {/* Profile Compare CTA + Directory CTA */}
        <div className="grid gap-8 lg:grid-cols-2">
          <DirectoryCtaCard />
          <DirectoryCtaCard />
        </div>

        {/* Newsletter CTA - always at the bottom */}
        <NewsletterCTA />
      </div>
    </main>
  );
}
