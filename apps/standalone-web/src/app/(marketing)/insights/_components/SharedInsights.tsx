"use client";

import type { ReactNode } from "react";

import {
  HingeInsightsProvider,
  useHingeInsights,
} from "@/app/app/insights/hinge/[hingeId]/HingeInsightsProvider";
import { HingeActivityChart } from "@/app/app/insights/hinge/[hingeId]/_components/HingeActivityChart";
import { HingeFunnel } from "@/app/app/insights/hinge/[hingeId]/_components/HingeFunnel";
import { HingeInsightsSummary } from "@/app/app/insights/hinge/[hingeId]/_components/HingeInsightsSummary";
import { HingeInsightsSkeleton } from "@/app/app/insights/hinge/[hingeId]/_components/LoadingSkeletons";
import {
  TinderProfileProvider,
  useTinderProfile,
  type TinderInsightsProfile,
} from "@/app/app/insights/tinder/[tinderId]/TinderProfileProvider";
import { MasterActivityChart } from "@/app/app/insights/tinder/[tinderId]/_components/charts/MasterActivityChart";
import { InsightsSummary } from "@/app/app/insights/tinder/[tinderId]/_components/InsightsSummary";
import { MainInsightsSkeleton } from "@/app/app/insights/tinder/[tinderId]/_components/LoadingSkeletons";
import { TinderInsightsFunnel } from "@/app/app/insights/tinder/[tinderId]/_components/TinderInsightsFunnel";
import { ButtonLink } from "@/components/ui/button";
import { withInternalUtm } from "@/lib/cta-links";

type App = "tinder" | "hinge";

const uploadHref = (app: App, content: string) =>
  withInternalUtm("/upload", {
    medium: "shared_insights",
    campaign: "upload_data",
    content: `${app}_${content}`,
  });

function Actions({ app, ownerHref }: { app: App; ownerHref: string | null }) {
  return ownerHref ? (
    <ButtonLink href={ownerHref} variant="outline" size="sm">
      Open in the app
    </ButtonLink>
  ) : (
    <ButtonLink href={uploadHref(app, "header")} size="sm">
      See your own stats
    </ButtonLink>
  );
}

/** Beside the funnel, where the owner's page has their profile card. */
function UploadYoursCard({ app }: { app: App }) {
  return (
    <section className="bg-ink text-ink-foreground relative isolate flex flex-col justify-center gap-5 overflow-hidden rounded-xl p-6 sm:p-10">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-52 -right-40 -z-10 size-[520px] rounded-full [background:radial-gradient(circle,color-mix(in_oklch,var(--brand-500)_42%,transparent),transparent_65%)]"
      />
      <h2 className="ss-title text-ink-foreground text-balance">
        What do yours look like?
      </h2>
      <p className="ss-body text-ink-muted-foreground m-0 max-w-[440px]">
        Upload your Tinder or Hinge export and see every swipe, match and
        message as charts. Free, and no account required.
      </p>
      <div className="flex flex-wrap gap-3">
        <ButtonLink href={uploadHref(app, "card")} size="lg">
          Upload your data
        </ButtonLink>
      </div>
    </section>
  );
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-6 pt-10 pb-24 sm:gap-8 sm:pt-14">
      {children}
    </div>
  );
}

function TinderContent({ ownerHref }: { ownerHref: string | null }) {
  const { usageLoading } = useTinderProfile();
  if (usageLoading) return <MainInsightsSkeleton />;
  return (
    <>
      <InsightsSummary
        actions={<Actions app="tinder" ownerHref={ownerHref} />}
      />
      <MasterActivityChart />
      <div className="grid gap-6 lg:grid-cols-2">
        <TinderInsightsFunnel />
        <UploadYoursCard app="tinder" />
      </div>
    </>
  );
}

function HingeContent({ ownerHref }: { ownerHref: string | null }) {
  const { usageLoading } = useHingeInsights();
  if (usageLoading) return <HingeInsightsSkeleton />;
  return (
    <>
      <HingeInsightsSummary
        actions={<Actions app="hinge" ownerHref={ownerHref} />}
      />
      <HingeActivityChart />
      <div className="grid gap-6 lg:grid-cols-2">
        <HingeFunnel />
        <UploadYoursCard app="hinge" />
      </div>
    </>
  );
}

/**
 * The public page behind a shared link: the numbers, the activity chart and
 * the funnel. Always read-only, so owners see exactly what others see.
 */
export function SharedTinderInsights({
  profile,
  ownerHref,
}: {
  profile: TinderInsightsProfile;
  ownerHref: string | null;
}) {
  return (
    <Frame>
      <TinderProfileProvider
        tinderId={profile.tinderId}
        initialProfile={profile}
        readonly
      >
        <TinderContent ownerHref={ownerHref} />
      </TinderProfileProvider>
    </Frame>
  );
}

export function SharedHingeInsights({
  hingeId,
  ownerHref,
}: {
  hingeId: string;
  ownerHref: string | null;
}) {
  return (
    <Frame>
      <HingeInsightsProvider hingeId={hingeId} readonly>
        <HingeContent ownerHref={ownerHref} />
      </HingeInsightsProvider>
    </Frame>
  );
}
