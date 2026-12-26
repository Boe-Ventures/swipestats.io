"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  Flame,
  Globe2,
  LayoutGrid,
  Sparkles,
  Trophy,
  type LucideIcon,
} from "lucide-react";

import { AppLogo } from "@/components/AppLogo";
import { SWIPE_RANK_LIVE } from "@/lib/swipe-rank/launch";
import { marketingButton } from "@/app/(marketing)/_components/marketing-ui";
import { cn } from "@/components/ui/lib/utils";
import { useAnalytics } from "@/contexts/AnalyticsProvider";
import type { BlogProductKey } from "@/lib/blog-products";

type ProductCardConfig = {
  eyebrow: string;
  title: string;
  description: string;
  buttonText: string;
  buttonHref: string;
  badge: string;
  icon: LucideIcon;
  accent: string;
  iconClassName: string;
  visual: React.ReactNode;
};

export interface ProductCardProps {
  product: BlogProductKey;
  title?: string;
  description?: string;
  buttonText?: string;
  buttonHref?: string;
  badge?: string;
  className?: string;
}

function InsightsVisual() {
  const rows = [
    { label: "Match rate", value: "7.8%", width: "78%" },
    { label: "Like rate", value: "29%", width: "42%" },
    { label: "Replies", value: "61%", width: "61%" },
  ];

  return (
    <div className="dark:border-border dark:bg-card w-full rounded-2xl border border-gray-200 bg-white p-4 shadow-[0_16px_36px_oklch(0.2_0.02_286/0.12)]">
      <div className="dark:border-border flex items-center justify-between border-b border-gray-100 pb-3">
        <div>
          <div className="dark:text-muted-foreground font-mono text-[10px] font-semibold tracking-[0.08em] text-gray-400 uppercase">
            Example profile
          </div>
          <div className="dark:text-foreground mt-1 text-sm font-bold text-gray-900">
            Your performance
          </div>
        </div>
        <BarChart3 className="h-5 w-5 text-rose-600 dark:text-rose-400" />
      </div>
      <div className="mt-4 space-y-3.5">
        {rows.map((row) => (
          <div key={row.label}>
            <div className="mb-1.5 flex items-center justify-between text-[11px]">
              <span className="dark:text-muted-foreground font-medium text-gray-500">
                {row.label}
              </span>
              <span className="dark:text-foreground font-bold text-gray-900 tabular-nums">
                {row.value}
              </span>
            </div>
            <div className="dark:bg-muted h-1.5 overflow-hidden rounded-full bg-gray-100">
              <div
                className="h-full rounded-full bg-rose-500"
                style={{ width: row.width }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ProfilePreview({ app }: { app: "tinder" | "hinge" }) {
  return (
    <div className="dark:border-border dark:bg-card w-[46%] rounded-[18px] border border-gray-200 bg-white p-2.5 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="dark:text-foreground text-[10px] font-bold text-gray-800">
          {app === "tinder" ? "Tinder" : "Hinge"}
        </span>
        <AppLogo app={app} />
      </div>
      <div className="mt-2 aspect-[4/5] rounded-xl bg-[linear-gradient(145deg,#e5e7eb,#f9fafb_55%,#d1d5db)]" />
      <div className="dark:bg-accent mt-2 h-1.5 w-3/4 rounded-full bg-gray-200" />
      <div className="dark:bg-muted mt-1.5 h-1.5 w-1/2 rounded-full bg-gray-100" />
    </div>
  );
}

function ProfileCompareVisual() {
  return (
    <div className="relative flex min-h-52 w-full items-center justify-center gap-3 rounded-2xl border border-violet-200/70 bg-violet-50 p-4 dark:border-violet-800/70 dark:bg-violet-950/40">
      <ProfilePreview app="tinder" />
      <ProfilePreview app="hinge" />
      <div className="dark:bg-card absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border border-violet-200 bg-white px-3 py-1 font-mono text-[9px] font-semibold tracking-[0.08em] whitespace-nowrap text-violet-700 uppercase shadow-sm dark:border-violet-800 dark:text-violet-400">
        Side by side
      </div>
    </div>
  );
}

function ProfileRoastVisual() {
  return (
    <div className="dark:bg-card w-full rotate-[1.5deg] rounded-2xl border border-orange-200 bg-white p-4 shadow-[0_16px_36px_oklch(0.2_0.02_286/0.12)] dark:border-orange-800">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-2.5 py-1 font-mono text-[9px] font-bold tracking-[0.08em] text-orange-700 uppercase dark:bg-orange-950/40 dark:text-orange-400">
          <Flame className="h-3 w-3" /> Mild roast
        </span>
        <span className="dark:text-muted-foreground text-[10px] font-semibold text-gray-400">
          AI review
        </span>
      </div>
      <p className="dark:text-foreground mt-4 text-[17px] leading-snug font-bold tracking-[-0.02em] text-gray-900">
        “Strong profile. Your third photo is doing unpaid overtime.”
      </p>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {[
          [
            "Photo 1",
            "Keep",
            "text-emerald-700 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-950/40",
          ],
          [
            "Photo 2",
            "Maybe",
            "text-amber-700 bg-amber-50 dark:text-amber-400 dark:bg-amber-950/40",
          ],
          [
            "Photo 3",
            "Cut",
            "text-rose-700 bg-rose-50 dark:text-rose-400 dark:bg-rose-950/40",
          ],
        ].map(([label, verdict, classes]) => (
          <div
            key={label}
            className="dark:border-border rounded-xl border border-gray-100 p-2"
          >
            <div className="dark:text-muted-foreground text-[9px] font-medium text-gray-400">
              {label}
            </div>
            <div
              className={cn(
                "mt-1 inline-flex rounded-full px-1.5 py-0.5 text-[9px] font-bold",
                classes,
              )}
            >
              {verdict}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function PromptAssistantVisual() {
  return (
    <div className="dark:bg-card w-full rounded-2xl border border-amber-200 bg-white p-4 shadow-[0_16px_36px_oklch(0.2_0.02_286/0.1)] dark:border-amber-800">
      <div className="flex items-center gap-2 font-mono text-[9px] font-bold tracking-[0.08em] text-amber-700 uppercase dark:text-amber-400">
        <Sparkles className="h-3.5 w-3.5" /> Suggested for you
      </div>
      <div className="mt-3 rounded-xl bg-amber-50/80 p-3 dark:bg-amber-950/80">
        <p className="text-[10px] font-semibold text-amber-800 dark:text-amber-200">
          Together we could…
        </p>
        <p className="dark:text-foreground mt-1.5 text-sm leading-snug font-semibold text-gray-900">
          Find Oslo’s best cinnamon bun and defend our ranking in public.
        </p>
      </div>
      <div className="mt-3 flex items-center justify-between">
        <span className="dark:text-muted-foreground text-[10px] text-gray-400">
          Specific · playful · easy reply
        </span>
        <span className="dark:border-border dark:text-muted-foreground rounded-lg border border-gray-200 px-2 py-1 text-[9px] font-semibold text-gray-600">
          Try another
        </span>
      </div>
    </div>
  );
}

function DirectoryVisual() {
  const dots = [
    ["19%", "22%"],
    ["66%", "17%"],
    ["42%", "52%"],
    ["77%", "68%"],
    ["24%", "76%"],
  ];

  return (
    <div className="relative min-h-52 w-full overflow-hidden rounded-2xl border border-sky-200 bg-sky-50 [background-image:linear-gradient(to_right,oklch(0.88_0.03_240)_1px,transparent_1px),linear-gradient(to_bottom,oklch(0.88_0.03_240)_1px,transparent_1px)] [background-size:32px_32px] dark:border-sky-800 dark:bg-sky-950/40">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,transparent_20%,oklch(0.97_0.02_240/0.85)_75%)]" />
      {dots.map(([left, top], index) => (
        <span
          key={`${left}-${top}`}
          className="absolute grid h-8 w-8 place-items-center rounded-full border-2 border-white bg-sky-600 text-[9px] font-bold text-white shadow-md"
          style={{ left, top }}
        >
          {index + 1}
        </span>
      ))}
      <div className="dark:bg-card/95 absolute right-3 bottom-3 left-3 flex items-center justify-between rounded-xl border border-sky-100 bg-white/95 px-3 py-2 shadow-sm backdrop-blur-sm dark:border-sky-800">
        <div>
          <div className="dark:text-muted-foreground text-[9px] font-medium text-gray-400">
            Recent profiles
          </div>
          <div className="dark:text-foreground text-sm font-bold text-gray-900">
            Tinder + Hinge
          </div>
        </div>
        <Globe2 className="h-5 w-5 text-sky-600 dark:text-sky-400" />
      </div>
    </div>
  );
}

/** A slice of the SwipeRank board: the top rows, then your row pinned. */
function SwipeRankVisual() {
  const top = [
    { rank: 1, who: "Woman, 27", rate: "61.4%" },
    { rank: 2, who: "Woman, 31", rate: "55.2%" },
    { rank: 3, who: "Man, 29", rate: "48.9%" },
  ];
  return (
    <div className="border-border bg-background w-full overflow-hidden rounded-2xl border text-sm shadow-[0_16px_36px_oklch(0.2_0.02_286/0.1)]">
      <div className="border-border text-muted-foreground flex justify-between border-b px-4 py-2.5 font-mono text-[10px] tracking-[0.08em] uppercase">
        <span>November board</span>
        <span>Match rate</span>
      </div>
      {top.map((row) => (
        <div
          key={row.rank}
          className="border-border grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-2 border-b px-4 py-2.5"
        >
          <span className="text-muted-foreground font-mono text-xs">
            #{row.rank}
          </span>
          <span className="truncate">{row.who}</span>
          <span className="font-mono text-xs">{row.rate}</span>
        </div>
      ))}
      <div className="text-muted-foreground px-4 py-1 text-center font-mono text-xs">
        ⋮
      </div>
      <div className="bg-primary/10 grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-2 px-4 py-3">
        <span className="text-primary font-mono text-xs font-semibold">
          #96
        </span>
        <span className="font-semibold">You · Top 20%</span>
        <span className="text-primary font-mono text-xs font-semibold">
          21.4%
        </span>
      </div>
    </div>
  );
}

const PRODUCT_CONFIG: Record<BlogProductKey, ProductCardConfig> = {
  insights: {
    eyebrow: "Your real data",
    title: "See what your dating app data actually says",
    description:
      "Upload your Tinder or Hinge export to uncover your match rate, activity, conversations, and cohort benchmarks.",
    buttonText: "Get my SwipeStats",
    buttonHref: "/upload",
    badge: "Free · no account required",
    icon: BarChart3,
    accent:
      "bg-[linear-gradient(140deg,oklch(0.985_0.012_15),oklch(0.95_0.04_12))] dark:bg-[linear-gradient(140deg,oklch(0.24_0.03_15),oklch(0.3_0.07_12))]",
    iconClassName: "bg-muted text-primary",
    visual: <InsightsVisual />,
  },
  "profile-compare": {
    eyebrow: "Profile Compare",
    title: "Put two versions of your profile side by side",
    description:
      "Compare photos, prompts, bios, or entire app profiles before deciding what should go live.",
    buttonText: "Compare my profiles",
    buttonHref: "/try",
    badge: "Free · no signup",
    icon: LayoutGrid,
    accent: "bg-muted",
    iconClassName: "bg-muted text-primary",
    visual: <ProfileCompareVisual />,
  },
  "profile-roast": {
    eyebrow: "AI profile roast",
    title: "Get the honest version of profile feedback",
    description:
      "A photo-by-photo verdict, sharper prompt and bio rewrites, and a short list of changes that will actually help.",
    buttonText: "Roast my profile",
    buttonHref: "/try",
    badge: "AI feature · PLUS",
    icon: Flame,
    accent: "bg-muted",
    iconClassName: "bg-muted text-primary",
    visual: <ProfileRoastVisual />,
  },
  "prompt-assistant": {
    eyebrow: "AI prompt assistant",
    title: "Turn a generic Hinge prompt into something worth replying to",
    description:
      "Generate prompt and answer ideas shaped around your profile, then steer the result until it sounds like you.",
    buttonText: "Build better prompts",
    buttonHref: "/try",
    badge: "AI feature · PLUS",
    icon: Sparkles,
    accent: "bg-muted",
    iconClassName: "bg-muted text-primary",
    visual: <PromptAssistantVisual />,
  },
  directory: {
    eyebrow: "Community benchmarks",
    title: "Browse real profiles, stats, and outcomes",
    description:
      "Explore recent Tinder and Hinge profiles on the map and see how different dating experiences compare.",
    buttonText: "Explore the directory",
    buttonHref: "/directory",
    badge: "Explore real profiles",
    icon: Globe2,
    accent: "bg-muted",
    iconClassName: "bg-muted text-primary",
    visual: <DirectoryVisual />,
  },
  swiperank: {
    eyebrow: "SwipeRank",
    title: "See where your match rate ranks",
    description:
      "Your Tinder match rate next to everyone else's on SwipeStats, with a new board every month.",
    buttonText: SWIPE_RANK_LIVE ? "Find my SwipeRank" : "How it works",
    buttonHref: "/leaderboard",
    badge: SWIPE_RANK_LIVE
      ? "New ranks on the 1st of every month"
      : "Coming soon",
    icon: Trophy,
    accent: "bg-muted",
    iconClassName: "bg-muted text-primary",
    visual: <SwipeRankVisual />,
  },
};

export function ProductCard({
  product,
  title,
  description,
  buttonText,
  buttonHref,
  badge,
  className,
}: ProductCardProps) {
  const config = PRODUCT_CONFIG[product];
  const Icon = config.icon;
  const pathname = usePathname();
  const { trackEvent } = useAnalytics();
  const destinationPath = buttonHref ?? config.buttonHref;

  const handleProductClick = () => {
    const sourcePost = pathname.startsWith("/blog/")
      ? pathname.slice("/blog/".length)
      : pathname;

    trackEvent("blog_product_card_clicked", {
      sourcePost,
      destinationProduct: product,
      destinationPath,
    });
  };

  return (
    <aside
      className={cn(
        "border-border bg-background grid overflow-hidden rounded-3xl border sm:grid-cols-[minmax(0,1fr)_264px]",
        className,
      )}
      data-blog-product={product}
    >
      <div className="flex flex-col justify-center gap-3.5 p-6 sm:p-8">
        <div className="flex items-center gap-2.5">
          <span
            className={cn(
              "grid size-8 place-items-center rounded-[10px]",
              config.iconClassName,
            )}
          >
            <Icon className="size-4" aria-hidden />
          </span>
          <p className="ss-label">{config.eyebrow}</p>
        </div>
        <p className="text-[26px] leading-[1.1] font-[750] tracking-[-0.03em] text-balance">
          {title ?? config.title}
        </p>
        <p className="text-muted-foreground text-[15px] leading-[1.6]">
          {description ?? config.description}
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 pt-1.5">
          <Link
            href={destinationPath}
            onClick={handleProductClick}
            className={marketingButton({ variant: "primary", size: "lg" })}
          >
            {buttonText ?? config.buttonText}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
          <span className="ss-mono text-muted-foreground text-xs tracking-[0.04em]">
            {badge ?? config.badge}
          </span>
        </div>
      </div>
      <div
        className={cn("flex items-center justify-center p-6", config.accent)}
      >
        <div className="w-full max-w-[310px]">{config.visual}</div>
      </div>
    </aside>
  );
}
