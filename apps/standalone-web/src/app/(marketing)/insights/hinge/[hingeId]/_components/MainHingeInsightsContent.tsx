"use client";

import { Users } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { ShareButton } from "@/components/ShareButton";
import { useHingeInsights } from "../HingeInsightsProvider";
import { HingeInsightsSkeleton } from "./LoadingSkeletons";
import { HingeStatCells } from "./HingeStatCells";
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
  const { usageLoading, summary, hingeId } = useHingeInsights();

  if (usageLoading) {
    return <HingeInsightsSkeleton />;
  }

  // CSV exports record conversations, not matches, so lead with whichever exists.
  const outcome =
    summary && summary.matches > 0
      ? `${summary.matches.toLocaleString()} matches`
      : summary && summary.conversations > 0
        ? `${summary.conversations.toLocaleString()} conversations`
        : null;
  const headline =
    summary && summary.likes > 0 && outcome
      ? `${summary.likes.toLocaleString()} likes, ${outcome}.`
      : "Your Hinge Stats";
  const lede =
    summary && summary.likedMatches > 0
      ? `${summary.likedMatches.toLocaleString()} of your ${summary.matchableLikes.toLocaleString()} likes became a match.`
      : null;

  return (
    <main className="bg-background min-h-screen">
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:space-y-8 sm:px-6 sm:py-12 lg:px-8">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-2">
            <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
              Hinge
            </p>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl">
              {headline}
            </h1>
            {lede && (
              <p className="text-muted-foreground text-base sm:text-lg">
                {lede}
              </p>
            )}
          </div>

          <div className="flex gap-2">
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
        </div>

        <HingeStatCells />

        <HingeActivityChart />

        <div className="grid items-start gap-6 lg:grid-cols-2 lg:gap-8">
          <HingeFunnel />
          <div className="flex min-w-0 flex-col gap-6">
            <ProfileOverview className="w-full" />
            <HingeWhoLikedFirst />
          </div>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-2 lg:gap-8">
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
