"use client";

import { useState, type ComponentType, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { ArrowRight, Check, Columns2, Eye, Plus, Sparkles } from "lucide-react";

import { useAskSwipeStats } from "@/components/assistant/InsightsChatShell";
import { PlatformRequestDialog } from "@/components/inquiries/PlatformRequestDialog";
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/components/ui/lib/utils";
import { useUpgrade } from "@/contexts/UpgradeContext";
import { useDomain } from "@/domain/react";
import { SWIPESTATS_PRICING } from "@/lib/constants/pricing";
import { DEMO_PROFILE_IDS } from "@/lib/constants/demoProfiles";
import { cropStyle } from "@/lib/photo-crop";
import { PLUS_FEATURES } from "@/app/app/components/PlusUpgrade";
import { ComparisonCover } from "@/app/app/profile-compare/ComparisonCover";
import { CreateComparisonDialog } from "@/app/app/profile-compare/create-comparison-dialog";
import { getProviderConfig } from "@/app/app/profile-compare/[id]/provider-config";
import { ProviderIconChip } from "@/app/app/profile-compare/[id]/provider-icon-chip";

import { SectionTitle, cardClass, kickerClass } from "./DashboardApps";

const ASK_QUESTIONS = [
  "What stands out in my stats?",
  "Which opening lines should I use again?",
  "Help me improve my profile",
];

function IconBadge({
  icon: Icon,
  className,
}: {
  icon: ComponentType<{ className?: string }>;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "bg-brand-50 text-primary dark:bg-primary/15 grid size-[30px] flex-none place-items-center rounded-[9px]",
        className,
      )}
    >
      <Icon className="size-4" />
    </span>
  );
}

export function AskCard({ free }: { free: boolean }) {
  const chat = useAskSwipeStats();
  return (
    <div className={cn(cardClass, "flex min-w-0 flex-col gap-2.5 p-4.5")}>
      <div className="flex items-center gap-2.5">
        <IconBadge icon={Sparkles} />
        <span className={kickerClass}>Ask SwipeStats</span>
      </div>
      <div className="text-foreground text-base font-semibold">
        Questions about your data
      </div>
      {ASK_QUESTIONS.map((question) => (
        <button
          key={question}
          type="button"
          onClick={() => chat?.ask(question, { send: true })}
          className="border-border bg-background hover:border-muted-foreground/40 flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors"
        >
          <span>{question}</span>
          <ArrowRight className="text-primary size-4 flex-none" />
        </button>
      ))}
      {free ? (
        <p className="text-muted-foreground text-xs">
          Your first reply is free.
        </p>
      ) : null}
    </div>
  );
}

export function PlusCard() {
  const { openUpgradeModal } = useUpgrade();
  const plus = SWIPESTATS_PRICING.PLUS;
  return (
    <div className="bg-ink text-ink-foreground relative isolate flex flex-col gap-4 overflow-hidden rounded-[18px] p-5.5">
      <div
        aria-hidden
        className="absolute -top-36 -right-28 -z-10 size-80 rounded-full bg-[radial-gradient(circle,oklch(0.586_0.253_17.585/0.35),transparent_65%)]"
      />
      <div>
        <p className="ss-label text-primary">SwipeStats+</p>
        <p className="mt-2 text-[22px] leading-tight font-bold tracking-[-0.025em]">
          See how you compare to everyone like you.
        </p>
      </div>
      <ul className="flex flex-col gap-2.5">
        {PLUS_FEATURES.map((feature) => (
          <li key={feature} className="flex items-center gap-2.5 text-sm">
            <Check className="text-primary size-4 flex-none" />
            {feature}
          </li>
        ))}
      </ul>
      <div className="border-ink-border flex items-center justify-between gap-3 border-t pt-3.5">
        <div>
          <span className="text-2xl font-extrabold tracking-[-0.03em]">
            ${plus.lifetimeLaunchPrice}
          </span>{" "}
          <span className="text-ink-muted-foreground text-[13px]">
            once · <s>${plus.lifetime}</s>
          </span>
        </div>
        <Button
          size="sm"
          className="bg-ink-foreground text-ink hover:bg-ink-foreground/90"
          onClick={() =>
            openUpgradeModal({ feature: "dashboard", tier: "PLUS" })
          }
        >
          Get Plus
          <ArrowRight className="size-4" />
        </Button>
      </div>
      <p className="text-ink-muted-foreground -mt-1.5 text-xs">
        Or ${plus.monthly} a month. Cancel any time.
      </p>
    </div>
  );
}

/** The most recently edited comparison, or a way to start the first one. */
export function ContinueCard() {
  const domain = useDomain();
  const [createOpen, setCreateOpen] = useState(false);
  const { data: comparisons, isLoading } = useQuery(
    domain.profileCompare.list.queryOptions(),
  );
  const [latest, ...others] = (comparisons ?? [])
    .slice()
    .sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt));

  if (isLoading) return null;

  return (
    <section className="flex flex-col gap-3">
      <SectionTitle>
        {latest ? "Pick up where you left off" : "Profile Compare"}
      </SectionTitle>
      <div className={cn(cardClass, "flex min-w-0 flex-col gap-4 p-4.5")}>
        {latest ? (
          <Link href={`/app/profile-compare/${latest.id}`}>
            <ComparisonCover comparison={latest} />
          </Link>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div className="min-w-0">
            <div className="text-foreground truncate text-base font-semibold">
              {latest
                ? latest.name || "Untitled comparison"
                : "No comparisons yet"}
            </div>
            <div className="text-muted-foreground mt-0.5 text-sm">
              {latest
                ? `${latest.columns.length} ${latest.columns.length === 1 ? "profile" : "profiles"} · edited ${formatDistanceToNow(new Date(latest.updatedAt), { addSuffix: true })}`
                : "Put two versions of your profile side by side, the way a match sees them."}
            </div>
          </div>
          <div className="flex gap-2">
            {latest ? (
              <Button
                size="sm"
                variant="ghost"
                className="text-muted-foreground"
                onClick={() => setCreateOpen(true)}
              >
                <Plus className="size-4" />
                New
              </Button>
            ) : null}
            {latest ? (
              <ButtonLink
                href={`/app/profile-compare/${latest.id}`}
                size="sm"
                variant="outline"
              >
                Continue editing
                <ArrowRight className="size-4" />
              </ButtonLink>
            ) : (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="size-4" />
                New comparison
              </Button>
            )}
          </div>
        </div>
      </div>
      {others.length > 0 ? (
        <Link
          href="/app/profile-compare"
          className={cn(
            cardClass,
            "hover:border-muted-foreground/40 flex items-center gap-3.5 px-4.5 py-3 transition-colors",
          )}
        >
          <span className="flex -space-x-2">
            {others.slice(0, 3).map((comparison) => {
              const first = comparison.columns
                .flatMap((column) => column.content)
                .find((item) => item.attachment?.url);
              return (
                <span
                  key={comparison.id}
                  className="bg-muted ring-card relative size-8 overflow-hidden rounded-full ring-2"
                >
                  {first?.attachment?.url ? (
                    <Image
                      src={first.attachment.url}
                      alt=""
                      fill
                      sizes="32px"
                      className="object-cover"
                      style={cropStyle(first.crop)}
                    />
                  ) : null}
                </span>
              );
            })}
          </span>
          <span className="min-w-0 flex-1">
            <span className="text-foreground block text-sm font-semibold">
              {others.length} more{" "}
              {others.length === 1 ? "comparison" : "comparisons"}
            </span>
            <span className="text-muted-foreground block truncate text-xs">
              {others
                .map((comparison) => comparison.name || "Untitled comparison")
                .join(", ")}
            </span>
          </span>
          <span className="text-primary flex flex-none items-center gap-1.5 text-sm font-semibold">
            View all
            <ArrowRight className="size-3.5" />
          </span>
        </Link>
      ) : null}
      <CreateComparisonDialog open={createOpen} onOpenChange={setCreateOpen} />
    </section>
  );
}

/* ------------------------------------------------------------ empty state */

const REQUEST_GUIDE = "/how-to-request-your-data";

const REQUEST_TILES = [
  {
    provider: "TINDER",
    name: "Tinder",
    wait: "24–48 hours",
    where: "Request it from Tinder’s account settings. It comes by email.",
  },
  {
    provider: "HINGE",
    name: "Hinge",
    wait: "24–48 hours",
    where: "Request it in the Hinge app, under Account Settings.",
  },
  {
    provider: "RAYA",
    name: "Raya",
    wait: "days to weeks",
    where: "Raya handles requests by hand, so ask early.",
  },
] as const;

function TileLink({ children }: { children: ReactNode }) {
  return (
    <span className="text-primary mt-auto flex items-center gap-1.5 text-sm font-semibold">
      {children}
      <ArrowRight className="size-3.5" />
    </span>
  );
}

/** Before any upload: how to get each export, plus a way to ask for another app. */
export function GetYourData() {
  return (
    <section className="flex flex-col gap-3">
      <SectionTitle
        aside={
          <span className="text-muted-foreground font-mono text-xs">
            Every app has to send you what it has on you
          </span>
        }
      >
        Get your data
      </SectionTitle>
      <div className="grid gap-3 @xl:grid-cols-2 @5xl:grid-cols-4">
        {REQUEST_TILES.map((tile) => (
          <Link
            key={tile.provider}
            href={REQUEST_GUIDE}
            className={cn(
              cardClass,
              "hover:border-muted-foreground/40 flex flex-col gap-3 p-5 transition-colors",
            )}
          >
            <span className="flex items-center gap-3">
              <ProviderIconChip
                config={getProviderConfig(tile.provider)}
                className="size-[34px] rounded-[10px]"
              />
              <span>
                <span className="text-foreground block text-base font-semibold">
                  {tile.name}
                </span>
                <span className="text-muted-foreground mt-0.5 block font-mono text-xs">
                  Arrives in {tile.wait}
                </span>
              </span>
            </span>
            <span className="text-muted-foreground text-sm leading-[22px]">
              {tile.where}
            </span>
            <TileLink>How to request</TileLink>
          </Link>
        ))}
        <PlatformRequestDialog
          trigger={
            <button
              type="button"
              className="border-border hover:border-muted-foreground/50 flex flex-col gap-3 rounded-[18px] border border-dashed p-5 text-left transition-colors"
            >
              <span className="flex items-center gap-3">
                <span className="bg-muted text-muted-foreground grid size-[34px] place-items-center rounded-[10px]">
                  <Plus className="size-4" />
                </span>
                <span>
                  <span className="text-foreground block text-base font-semibold">
                    Missing your app?
                  </span>
                  <span className="text-muted-foreground mt-0.5 block font-mono text-xs">
                    Bumble, Feeld, Known…
                  </span>
                </span>
              </span>
              <span className="text-muted-foreground text-sm leading-[22px]">
                Tell us which one. We build the next import for the app people
                ask for most.
              </span>
              <TileLink>Request an app</TileLink>
            </button>
          }
        />
      </div>
    </section>
  );
}

export function WhileYouWait() {
  const chat = useAskSwipeStats();
  const tiles = [
    {
      icon: Columns2,
      kicker: "Profile Compare",
      title: "Build your profile from photos",
      body: "Put two versions side by side, the way a match sees them. No export needed.",
      cta: "Start a comparison",
      href: "/app/profile-compare",
    },
    {
      icon: Eye,
      kicker: "Demo profile",
      title: "See a dashboard filled in",
      body: "Every chart and stat, using a real anonymized Tinder profile.",
      cta: "Open the demo",
      href: `/app/insights/tinder/${DEMO_PROFILE_IDS[0]}`,
    },
    {
      icon: Sparkles,
      kicker: "Ask SwipeStats",
      title: "Ask before you upload",
      body: "How matching works, what the stats mean, what to put in your bio.",
      cta: "Ask a question",
    },
  ];
  return (
    <section className="flex flex-col gap-3">
      <SectionTitle>While you wait</SectionTitle>
      <div className="grid gap-5 @3xl:grid-cols-3">
        {tiles.map((tile) => {
          const inner = (
            <>
              <IconBadge icon={tile.icon} className="size-[34px]" />
              <span className={cn(kickerClass, "mt-1")}>{tile.kicker}</span>
              <span className="text-foreground text-[17px] font-semibold tracking-[-0.01em]">
                {tile.title}
              </span>
              <span className="text-muted-foreground flex-1 text-sm leading-[22px]">
                {tile.body}
              </span>
              <TileLink>{tile.cta}</TileLink>
            </>
          );
          const className = cn(
            cardClass,
            "hover:border-muted-foreground/40 flex flex-col gap-2.5 p-5 text-left transition-colors",
          );
          return tile.href ? (
            <Link key={tile.kicker} href={tile.href} className={className}>
              {inner}
            </Link>
          ) : (
            <button
              key={tile.kicker}
              type="button"
              className={className}
              onClick={() => chat?.ask()}
            >
              {inner}
            </button>
          );
        })}
      </div>
    </section>
  );
}
