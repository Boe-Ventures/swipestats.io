"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Check,
  Loader2,
  MessageSquareText,
  Trophy,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/lib/utils";
import { useDomain } from "@/domain/react";
import { useAnalytics } from "@/contexts/AnalyticsProvider";
import { useSubscription } from "@/hooks/useSubscription";
import { authClient } from "@/server/better-auth/client";
import {
  SWIPESTATS_PRICING,
  type BillingPeriod,
} from "@/lib/constants/pricing";
import type { SubscriptionCheckoutSurface } from "@/lib/validators/billing";

const plus = SWIPESTATS_PRICING.PLUS;

export const PLUS_FEATURES = [
  "All demographic comparisons",
  "Advanced percentile rankings",
  "AI profile review and roast",
  "The Swipe Guide",
];

const plans: {
  period: BillingPeriod;
  label: string;
  price: number;
  unit: string;
  note: string;
}[] = [
  {
    period: "lifetime",
    label: "Lifetime",
    price: plus.lifetimeLaunchPrice,
    unit: "once",
    note: "Pay once, keep it for good.",
  },
  {
    period: "monthly",
    label: "Monthly",
    price: plus.monthly,
    unit: "/ month",
    note: "Cancel any time.",
  },
];

export function PlusFeatureList({ className }: { className?: string }) {
  return (
    <ul
      className={cn(
        "m-0 grid list-none grid-cols-1 gap-2.5 p-0 sm:grid-cols-2",
        className,
      )}
    >
      {PLUS_FEATURES.map((feature) => (
        <li key={feature} className="flex gap-2.5 text-sm">
          <Check
            aria-hidden
            strokeWidth={2.25}
            className="text-primary mt-0.5 size-4 flex-none"
          />
          {feature}
        </li>
      ))}
    </ul>
  );
}

/**
 * Pick Lifetime or Monthly, then one checkout button. Lifetime is
 * preselected, matching the home pricing card. Visitors without a session
 * sign up first and come back to the page they were on.
 */
export function PlusPlanPicker({
  surface,
  showFeatures = true,
  returnTo,
}: {
  surface: SubscriptionCheckoutSurface;
  showFeatures?: boolean;
  returnTo?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const domain = useDomain();
  const { trackEvent } = useAnalytics();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const [period, setPeriod] = useState<BillingPeriod>("lifetime");
  const [error, setError] = useState<string | null>(null);

  const selected = plans.find((p) => p.period === period)!;

  const checkout = useMutation(
    domain.billing.createCheckout.mutationOptions({
      onSuccess: (data) => window.location.assign(data.checkoutUrl),
      onError: () => setError("Checkout didn't open. Please try again."),
    }),
  );
  const opening = checkout.isPending || checkout.isSuccess;

  function pick(next: BillingPeriod) {
    setPeriod(next);
    trackEvent("upgrade_plan_selected", {
      tier: "PLUS",
      billingPeriod: next,
      price: plans.find((p) => p.period === next)!.price,
    });
  }

  function start() {
    if (opening || sessionPending) return;
    trackEvent("upgrade_checkout_clicked", {
      tier: "PLUS",
      billingPeriod: period,
      price: selected.price,
      source: "feature_gate",
    });
    if (!session) {
      router.push(`/signup?returnTo=${encodeURIComponent(pathname)}`);
      return;
    }
    setError(null);
    checkout.mutate({ tier: "PLUS", billingPeriod: period, surface, returnTo });
  }

  return (
    <div className="flex flex-col gap-6">
      <div
        role="radiogroup"
        aria-label="Plan"
        className="flex flex-wrap gap-3 pt-2"
      >
        {plans.map((plan) => {
          const on = plan.period === period;
          return (
            <button
              key={plan.period}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => pick(plan.period)}
              className={cn(
                "bg-card relative flex flex-[1_1_200px] flex-col gap-1.5 rounded-2xl border p-5 text-left transition-shadow",
                on
                  ? "border-foreground ring-foreground ring-1"
                  : "border-border hover:border-foreground/40",
              )}
            >
              {plan.period === "lifetime" && (
                <span className="bg-primary text-primary-foreground absolute -top-2.5 left-4 rounded-full px-2 py-0.5 font-mono text-[10px] tracking-wide uppercase">
                  Launch price
                </span>
              )}
              <span
                aria-hidden
                className={cn(
                  "absolute top-[18px] right-[18px] size-[18px] rounded-full border",
                  on ? "border-foreground border-[5px]" : "border-border",
                )}
              />
              <span className="text-sm font-semibold">{plan.label}</span>
              <span className="flex items-baseline gap-2">
                <span className="text-[34px] leading-none font-bold tracking-tight tabular-nums">
                  ${plan.price}
                </span>
                <span className="text-muted-foreground text-[13px]">
                  {plan.unit}
                </span>
                {plan.period === "lifetime" && (
                  <s className="text-muted-foreground font-mono text-xs">
                    ${plus.lifetime}
                  </s>
                )}
              </span>
              <span className="text-muted-foreground text-[13px]">
                {plan.note}
              </span>
            </button>
          );
        })}
      </div>

      {showFeatures && (
        <div className="border-border border-t pt-5">
          <PlusFeatureList />
        </div>
      )}

      <div className="flex flex-col gap-2.5">
        <Button size="lg" onClick={start} aria-disabled={opening}>
          {opening ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden />
              Opening checkout…
            </>
          ) : (
            `Continue to checkout · $${selected.price}${
              period === "monthly" ? " a month" : ""
            }`
          )}
        </Button>
        {error && (
          <p role="alert" className="text-destructive m-0 text-center text-sm">
            {error}
          </p>
        )}
        <p className="text-muted-foreground m-0 text-center text-[13px]">
          Secure checkout by Lemon Squeezy. Your free insights stay free.
        </p>
      </div>
    </div>
  );
}

type Unlock = {
  icon: LucideIcon;
  title: string;
  body: string;
  href?: string;
};

/**
 * What a SwipeStats+ member sees instead of the plan picker: their plan, and
 * each unlocked feature with a way into it.
 */
export function PlusWelcome({
  tinderId,
  onNavigate,
  titleAs: Title = "h3",
  descriptionAs: Description = "p",
}: {
  tinderId?: string;
  onNavigate?: () => void;
  titleAs?: React.ElementType;
  descriptionAs?: React.ElementType;
}) {
  const domain = useDomain();
  const { data: session } = authClient.useSession();
  const { isLifetime, periodEnd } = useSubscription();
  const uploads = useQuery({
    ...domain.user.getUploadedProfiles.queryOptions({ input: undefined }),
    enabled: !tinderId && !!session?.user,
  });
  const ownTinderId = tinderId ?? uploads.data?.tinder[0]?.tinderId;
  const compareHref = ownTinderId
    ? `/app/insights/tinder/${ownTinderId}#how-you-compare`
    : undefined;

  const plan = isLifetime
    ? "Lifetime"
    : periodEnd
      ? `Monthly · renews ${periodEnd.toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
        })}`
      : "Monthly";

  const unlocks: Unlock[] = [
    {
      icon: Users,
      title: "All demographic comparisons",
      body: "See where you rank against people like you.",
      href: compareHref,
    },
    {
      icon: Trophy,
      title: "Advanced percentile rankings",
      body: "Exact percentiles for your match rate and replies.",
      href: compareHref,
    },
    {
      icon: MessageSquareText,
      title: "AI profile review and roast",
      body: "Honest notes on your photos, bio and prompts.",
      href: "/app/profile-compare",
    },
    {
      icon: BookOpen,
      title: "The Swipe Guide",
      body: "What the data says about how people swipe.",
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="from-primary/12 via-primary/5 border-primary/20 relative flex flex-col gap-3 overflow-hidden rounded-2xl border bg-linear-to-br to-transparent p-6">
        <span className="bg-primary text-primary-foreground grid size-11 place-items-center rounded-full shadow-[0_8px_24px_-8px_var(--primary)]">
          <BadgeCheck aria-hidden className="size-6" />
        </span>
        <p className="text-primary m-0 font-mono text-[11px] tracking-[0.08em] uppercase">
          SwipeStats+ · {plan}
        </p>
        <Title className="m-0 text-2xl font-bold tracking-tight">
          You&apos;re all set.
        </Title>
        <Description className="text-muted-foreground m-0 text-[15px]">
          Every comparison, ranking and the AI review are unlocked. Here&apos;s
          where to find them.
        </Description>
      </div>

      <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2">
        {unlocks.map(({ icon: Icon, title, body, href }) => {
          const inner = (
            <>
              <span className="bg-muted text-foreground grid size-9 flex-none place-items-center rounded-xl">
                <Icon aria-hidden className="size-[18px]" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-sm font-semibold">{title}</span>
                <span className="text-muted-foreground text-[13px] leading-snug">
                  {body}
                </span>
              </span>
              {href && (
                <ArrowRight
                  aria-hidden
                  className="text-muted-foreground group-hover:text-foreground mt-1 size-4 flex-none transition-transform group-hover:translate-x-0.5"
                />
              )}
            </>
          );
          return (
            <li key={title}>
              {href ? (
                <Link
                  href={href}
                  onClick={onNavigate}
                  className="group border-border hover:bg-muted/60 flex h-full gap-3 rounded-2xl border p-4 transition-colors"
                >
                  {inner}
                </Link>
              ) : (
                <div className="border-border flex h-full gap-3 rounded-2xl border p-4">
                  {inner}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
