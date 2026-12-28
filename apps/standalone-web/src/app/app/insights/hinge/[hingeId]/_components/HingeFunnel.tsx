"use client";

import { formatPercent } from "@/lib/hinge/insights-summary";
import { readyRealConversationsCount } from "@/lib/real-conversations/contract";
import { FunnelDatesLink } from "../../../_shared/FunnelDatesLink";
import { FunnelAiStrip } from "../../../_shared/FunnelAiStrip";
import { useRealConversationsEstimate } from "../../../_shared/useRealConversationsEstimate";
import { useHingeInsights } from "../HingeInsightsProvider";
import { InsightsSection } from "@/app/app/insights/_shared/InsightsSection";

const n = (v: number) => v.toLocaleString("en-US");

export function HingeFunnel() {
  const { profile, summary, meta, hingeId, isOwner } = useHingeInsights();
  const estimate = useRealConversationsEstimate({
    provider: "HINGE",
    profileId: hingeId,
    initialStatus: isOwner ? (meta?.realConversationsStatus ?? null) : null,
  });
  if (!profile || !summary || summary.conversations === 0) return null;

  // Each step must be a subset of the one before it. Many matches start with
  // their like, so likes cannot head the chain; CSV-only exports have no
  // matches, so the chain then starts at conversations.
  const dates = profile.dates;
  // The AI estimate of chats where the other person replied, once it is run.
  // Someone they met did chat with them, whatever the AI made of it.
  const estimated = readyRealConversationsCount(meta);
  const real = estimated === null ? null : Math.max(estimated, dates);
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
      ? [
          {
            label: "Real chats",
            value: real,
            color: "var(--data-received)",
          },
        ]
      : []),
    ...(dates > 0
      ? [{ label: "Dates", value: dates, color: "var(--data-event)" }]
      : []),
  ];
  const base = steps[0]?.value ?? 1;

  return (
    <InsightsSection
      title="From match to date"
      description={
        <>
          {fromMatches
            ? `Of ${n(summary.matches)} matches, ${n(summary.conversations)} became a conversation`
            : `${n(summary.conversations)} conversations`}
          {dates > 0 ? ` and ${n(dates)} a date` : ""}.
          {real !== null &&
            ` AI estimates that both of you wrote in ${n(real)}.`}
        </>
      }
      footer={
        isOwner && (
          <>
            {(real === null || estimate.running || estimate.canRunAgain) && (
              <FunnelAiStrip
                estimate={estimate}
                done={real !== null}
                count={`${n(summary.conversations)} ${summary.conversations === 1 ? "conversation" : "conversations"}`}
              />
            )}
            {dates === 0 && (
              <FunnelDatesLink
                href={`/app/insights/hinge/${hingeId}/messages`}
              />
            )}
          </>
        )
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
    </InsightsSection>
  );
}
