"use client";

import type { ReactNode } from "react";
import {
  ExternalLink,
  Crown,
  Sparkles,
  CreditCard,
  AlertCircle,
} from "lucide-react";
import { aiResetDay } from "@/lib/ai/usage";
import { Button, ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useDomain } from "@/domain/react";
import { useQuery } from "@tanstack/react-query";
import { useUpgrade } from "@/contexts/UpgradeContext";

export function SubscriptionCard() {
  const domain = useDomain();
  const { openUpgradeModal } = useUpgrade();

  const { data: billingStatus, isLoading } = useQuery(
    domain.billing.getFullStatus.queryOptions(),
  );

  if (isLoading) {
    return <SubscriptionCardSkeleton />;
  }

  if (!billingStatus) {
    return null;
  }

  const { tier, isLifetime, currentPeriodEnd, subscription, aiUsage } =
    billingStatus;
  const aiLine = aiUsage && (
    <p className="text-sm">
      {aiUsage.left} of {aiUsage.limit} AI uses left this month.{" "}
      <span className="text-ink-muted-foreground">
        They reset on {aiResetDay(aiUsage.resetsAt)}.
      </span>
    </p>
  );
  const planName = `SwipeStats ${tier === "ELITE" ? "Elite" : "Plus"}`;

  // FREE tier - show upgrade CTA
  if (tier === "FREE") {
    return (
      <PlanCard
        icon={<Sparkles className="size-[19px]" aria-hidden="true" />}
        title="Free plan"
        line="Upgrade to SwipeStats Plus or Elite to unlock demographic comparisons, premium guides, and more."
        aside={
          <Button onClick={() => openUpgradeModal()}>
            <Sparkles aria-hidden="true" />
            Upgrade now
          </Button>
        }
      />
    );
  }

  // Lifetime subscription
  if (isLifetime) {
    return (
      <PlanCard
        title={planName}
        line="Lifetime access. Thank you for supporting SwipeStats."
        aside={
          <PlanStats
            stats={[
              { label: "Status", value: "Active for life" },
              { label: "Billing", value: "None recurring" },
            ]}
          />
        }
        footer={aiLine}
      />
    );
  }

  // Recurring subscription with LemonSqueezy details
  if (subscription) {
    const isCancelled = subscription.cancelled;
    const formatDate = (date: string | Date) =>
      new Date(date).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      });
    const billing = isCancelled
      ? `Access until ${subscription.endsAt ? formatDate(subscription.endsAt) : "end of billing period"}`
      : subscription.renewsAt
        ? `Renews ${formatDate(subscription.renewsAt)}`
        : "Recurring";

    return (
      <PlanCard
        title={planName}
        line={
          subscription.cardBrand && subscription.cardLastFour ? (
            <span className="inline-flex items-center gap-1.5">
              <CreditCard className="size-4" aria-hidden="true" />
              <span className="capitalize">{subscription.cardBrand}</span>
              ending in {subscription.cardLastFour}
            </span>
          ) : (
            "Thank you for supporting SwipeStats."
          )
        }
        aside={
          <PlanStats
            stats={[
              { label: "Status", value: subscription.statusFormatted },
              { label: "Billing", value: billing },
            ]}
          />
        }
        footer={
          (aiLine ||
            subscription.customerPortalUrl ||
            subscription.updatePaymentMethodUrl ||
            isCancelled) && (
            <>
              {aiLine}
              {isCancelled && (
                <p className="text-ink-muted-foreground flex items-start gap-2 text-sm">
                  <AlertCircle
                    className="mt-0.5 size-4 shrink-0 text-amber-400"
                    aria-hidden="true"
                  />
                  Your subscription has been cancelled but you still have access
                  until the end of your billing period. You can reactivate
                  anytime from the customer portal.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {subscription.customerPortalUrl && (
                  <ButtonLink
                    href={subscription.customerPortalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    size="sm"
                    className="bg-ink-foreground text-ink hover:bg-ink-foreground/90"
                  >
                    Manage subscription
                    <ExternalLink aria-hidden="true" />
                  </ButtonLink>
                )}
                {subscription.updatePaymentMethodUrl && (
                  <ButtonLink
                    href={subscription.updatePaymentMethodUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    variant="ghost"
                    size="sm"
                    className="text-ink-foreground hover:text-ink-foreground hover:bg-ink-border"
                  >
                    Update payment method
                  </ButtonLink>
                )}
              </div>
            </>
          )
        }
      />
    );
  }

  // Fallback for recurring subscription without LemonSqueezy details
  return (
    <PlanCard
      title={planName}
      line="Thank you for supporting SwipeStats."
      aside={
        currentPeriodEnd && (
          <PlanStats
            stats={[
              { label: "Status", value: "Active" },
              {
                label: "Billing",
                value: `Active until ${new Date(
                  currentPeriodEnd,
                ).toLocaleDateString("en-US", {
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                })}`,
              },
            ]}
          />
        )
      }
      footer={aiLine}
    />
  );
}

/** The dark plan band: mark, name, one line, then stats or an action. */
function PlanCard({
  icon = <Crown className="size-[19px]" aria-hidden="true" />,
  title,
  line,
  aside,
  footer,
}: {
  icon?: ReactNode;
  title: ReactNode;
  line: ReactNode;
  aside?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="bg-ink text-ink-foreground border-ink-border relative overflow-hidden rounded-[18px] border px-6 py-[22px]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-36 -right-24 size-[300px] rounded-full bg-[radial-gradient(circle,color-mix(in_oklab,var(--primary)_35%,transparent),transparent_65%)]"
      />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-5">
          <span className="bg-primary text-primary-foreground flex size-[42px] shrink-0 items-center justify-center rounded-xl">
            {icon}
          </span>
          <div className="min-w-0">
            <p className="text-xl leading-7 font-bold tracking-[-0.02em]">
              {title}
            </p>
            <p className="text-ink-muted-foreground mt-0.5 text-sm">{line}</p>
          </div>
        </div>
        {aside}
      </div>
      {footer && (
        <div className="border-ink-border relative mt-5 space-y-3 border-t pt-4">
          {footer}
        </div>
      )}
    </div>
  );
}

function PlanStats({
  stats,
}: {
  stats: readonly { label: string; value: string }[];
}) {
  return (
    <dl className="flex flex-wrap gap-x-7 gap-y-3">
      {stats.map((stat) => (
        <div key={stat.label}>
          <dt className="ss-label text-ink-muted-foreground text-[11px]">
            {stat.label}
          </dt>
          <dd className="mt-0.5 text-base font-semibold">{stat.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function SubscriptionCardSkeleton() {
  return (
    <div className="bg-ink border-ink-border flex items-center gap-5 rounded-[18px] border px-6 py-[22px]">
      <Skeleton className="bg-ink-border size-[42px] rounded-xl" />
      <div className="flex-1 space-y-2">
        <Skeleton className="bg-ink-border h-5 w-48" />
        <Skeleton className="bg-ink-border h-4 w-72 max-w-full" />
      </div>
    </div>
  );
}
