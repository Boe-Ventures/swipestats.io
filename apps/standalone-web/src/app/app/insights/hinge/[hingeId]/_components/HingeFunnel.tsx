"use client";

import { getWeMetStats } from "@/lib/types/hinge-profile";
import { formatPercent } from "@/lib/hinge/insights-summary";
import { readyRealConversationsCount } from "@/lib/real-conversations/contract";
import { AiPillButton } from "../../../_shared/AiPillButton";
import { useRealConversationsEstimate } from "../../../_shared/useRealConversationsEstimate";
import { useHingeInsights } from "../HingeInsightsProvider";
import { HingeSection } from "./HingeInsightsSummary";

const n = (v: number) => v.toLocaleString("en-US");

export function HingeFunnel() {
  const { profile, summary, meta, hingeId, isOwner } = useHingeInsights();
  const estimate = useRealConversationsEstimate({
    provider: "HINGE",
    profileId: hingeId,
    initialStatus: meta?.realConversationsStatus ?? null,
  });
  if (!profile || !summary || summary.conversations === 0) return null;

  // Each step must be a subset of the one before it. Many matches start with
  // their like, so likes cannot head the chain; CSV-only exports have no
  // matches, so the chain then starts at conversations.
  const dates = getWeMetStats(profile).yes;
  // The AI estimate of chats where the other person replied, once it is run.
  const real = readyRealConversationsCount(meta);
  const fromMatches =
    summary.matches > 0 && summary.conversations <= summary.matches;
  const steps = [
    ...(fromMatches
      ? [
          {
            label: "Matches",
            value: summary.matches,
            color: "var(--data-matches)",
          },
        ]
      : []),
    {
      label: "Conversations",
      value: summary.conversations,
      color: "var(--data-sent)",
    },
    ...(real !== null && real <= summary.conversations
      ? [{ label: "Real, est.", value: real, color: "var(--data-received)" }]
      : []),
    ...(dates > 0
      ? [{ label: "Dates", value: dates, color: "var(--data-event)" }]
      : []),
  ];
  const base = steps[0]?.value ?? 1;

  return (
    <HingeSection
      title="From match to date"
      description={
        <>
          {fromMatches
            ? `Of ${n(summary.matches)} matches, ${n(summary.conversations)} became a conversation`
            : `${n(summary.conversations)} conversations`}
          {dates > 0 ? ` and ${n(dates)} a date` : ""}.
          {real !== null &&
            ` About ${n(real)} look two-way, an AI estimate from your own messages.`}
        </>
      }
    >
      <div className="flex flex-1 flex-col justify-evenly gap-3">
        {steps.map((step, index) => {
          const previous = steps[index - 1];
          return (
            <div
              key={step.label}
              className="grid grid-cols-[112px_1fr_64px_44px] items-center gap-3"
            >
              <span className="text-muted-foreground text-sm">
                {step.label}
              </span>
              <span className="bg-muted h-2.5 rounded-full">
                <span
                  className="block h-2.5 rounded-full"
                  style={{
                    // Square root keeps small late steps visible.
                    width: `${Math.max(1, Math.sqrt(step.value / base) * 100)}%`,
                    background: step.color,
                  }}
                />
              </span>
              <span className="ss-mono text-right text-sm">
                {n(step.value)}
              </span>
              <span className="ss-mono text-muted-foreground text-right text-xs">
                {previous && previous.value > 0
                  ? formatPercent(step.value / previous.value, 0)
                  : ""}
              </span>
            </div>
          );
        })}
      </div>
      {real === null && isOwner && summary.conversations > 0 && (
        // The next step, until the owner runs the estimate: a faded row
        // with the button over it, as on the landing page's funnel.
        <div className="relative mt-2 flex min-h-28 items-center justify-center overflow-hidden rounded-lg bg-[radial-gradient(ellipse_at_50%_110%,color-mix(in_oklch,var(--primary)_8%,transparent),transparent_72%)]">
          <div
            aria-hidden
            className="absolute inset-x-0 top-3 grid grid-cols-[112px_1fr_64px_44px] items-center gap-3 opacity-40 blur-[3px]"
          >
            <span className="text-muted-foreground text-sm">Real, est.</span>
            <span className="bg-muted h-2.5 rounded-full">
              <span className="block h-2.5 w-1/2 rounded-full bg-[var(--data-received)]" />
            </span>
            <span className="ss-mono text-right text-sm">?</span>
            <span />
          </div>
          <AiPillButton
            running={estimate.running}
            onClick={estimate.start}
            runningLabel="Reading your messages…"
            className="relative mt-6"
          />
        </div>
      )}
      {estimate.failed && !estimate.running && (
        <p className="text-destructive text-center text-xs">
          The last run did not finish. Try again.
        </p>
      )}
    </HingeSection>
  );
}
