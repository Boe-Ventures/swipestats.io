"use client";

import * as React from "react";
import { cn } from "@/components/ui/lib/utils";

export type ActivityTooltipLabels = {
  matches: string;
  swipes: string;
  swipeLikes: string;
  swipePasses: string;
  appOpens: string;
  messages: string;
  messagesSent: string;
  messagesReceived: string;
  likeRatio: string;
  sentShare: string;
};

/** Tinder wording; other providers pass their own. */
export const DEFAULT_ACTIVITY_TOOLTIP_LABELS: ActivityTooltipLabels = {
  matches: "Matches",
  swipes: "Swipes",
  swipeLikes: "Right Swipes",
  swipePasses: "Left Swipes",
  appOpens: "App Opens",
  messages: "Usage message ledger",
  messagesSent: "Usage sent",
  messagesReceived: "Usage received",
  likeRatio: "Like Ratio",
  sentShare: "Usage sent share",
};

type ActivityTooltipProps = {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number | string;
    dataKey?: string;
    color?: string;
    payload?: {
      period?: string;
      periodDisplay?: string;
      matches?: number;
      swipeLikes?: number;
      swipePasses?: number;
      appOpens?: number;
      messagesSent?: number;
      messagesReceived?: number;
      matchRate?: number;
      likeRatio?: number;
    };
  }>;
  label?: string;
  className?: string;
  visibleMetrics?: Set<string>;
  labels?: ActivityTooltipLabels;
};

export function ActivityTooltipContent({
  active,
  payload,
  label,
  className,
  visibleMetrics,
  labels = DEFAULT_ACTIVITY_TOOLTIP_LABELS,
}: ActivityTooltipProps) {
  if (!active || !payload?.length) {
    return null;
  }

  const data = payload[0]?.payload;
  if (!data) return null;

  // Format the date header - use periodDisplay which handles all granularities
  const dateHeader = data.periodDisplay || label || "";

  // Calculate totals and derived metrics
  const totalSwipes = (data.swipeLikes ?? 0) + (data.swipePasses ?? 0);
  const totalMessages = (data.messagesSent ?? 0) + (data.messagesReceived ?? 0);
  const matchRate =
    data.swipeLikes && data.matches
      ? ((data.matches / data.swipeLikes) * 100).toFixed(1)
      : "0.0";
  const likeRatio =
    totalSwipes > 0
      ? (((data.swipeLikes ?? 0) / totalSwipes) * 100).toFixed(1)
      : "0.0";
  // Tinder's daily aggregates do not pair sent and received messages, so they
  // cannot establish a reply rate. The bounded sent share is descriptive only.
  const sentMessageShare =
    totalMessages > 0
      ? (((data.messagesSent ?? 0) / totalMessages) * 100).toFixed(1)
      : "0.0";

  return (
    <div
      className={cn(
        "border-border/50 bg-background/95 rounded-lg border p-3 shadow-xl backdrop-blur-sm",
        className,
      )}
    >
      {/* Date Header */}
      <div className="border-border/50 mb-2 border-b pb-2">
        <p className="text-sm font-semibold">{dateHeader}</p>
      </div>

      {/* Primary Metrics */}
      <div className="space-y-1.5">
        {/* Matches (Line) */}
        {(!visibleMetrics || visibleMetrics.has("matches")) &&
          data.matches !== undefined && (
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <div
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: "var(--data-matches)" }}
                />
                <span className="text-muted-foreground text-sm">
                  {labels.matches}
                </span>
              </div>
              <span className="text-sm font-medium tabular-nums">
                {data.matches.toLocaleString()}
              </span>
            </div>
          )}

        {/* Swipes Section */}
        {(!visibleMetrics ||
          visibleMetrics.has("swipeLikes") ||
          !visibleMetrics ||
          visibleMetrics.has("swipePasses")) &&
          totalSwipes > 0 && (
            <>
              <div className="mt-2 flex items-center justify-between gap-4 pt-1">
                <span className="text-muted-foreground/70 text-xs font-semibold tracking-wider uppercase">
                  {labels.swipes}
                </span>
                <span className="text-muted-foreground text-xs font-medium tabular-nums">
                  {totalSwipes.toLocaleString()}
                </span>
              </div>

              {(!visibleMetrics || visibleMetrics.has("swipeLikes")) &&
                data.swipeLikes !== undefined && (
                  <div className="flex items-center justify-between gap-4 pl-3">
                    <div className="flex items-center gap-2">
                      <div
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: "var(--data-likes)" }}
                      />
                      <span className="text-muted-foreground text-sm">
                        {labels.swipeLikes}
                      </span>
                    </div>
                    <span className="text-sm font-medium tabular-nums">
                      {data.swipeLikes.toLocaleString()}
                    </span>
                  </div>
                )}

              {(!visibleMetrics || visibleMetrics.has("swipePasses")) &&
                data.swipePasses !== undefined && (
                  <div className="flex items-center justify-between gap-4 pl-3">
                    <div className="flex items-center gap-2">
                      <div
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: "var(--data-passes)" }}
                      />
                      <span className="text-muted-foreground text-sm">
                        {labels.swipePasses}
                      </span>
                    </div>
                    <span className="text-sm font-medium tabular-nums">
                      {data.swipePasses.toLocaleString()}
                    </span>
                  </div>
                )}
            </>
          )}

        {/* App Opens */}
        {(!visibleMetrics || visibleMetrics.has("appOpens")) &&
          data.appOpens !== undefined && (
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <div
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: "var(--data-opens)" }}
                />
                <span className="text-muted-foreground text-sm">
                  {labels.appOpens}
                </span>
              </div>
              <span className="text-sm font-medium tabular-nums">
                {data.appOpens.toLocaleString()}
              </span>
            </div>
          )}

        {/* Messages Section */}
        {(data.messagesSent !== undefined ||
          data.messagesReceived !== undefined) && (
          <>
            <div className="mt-2 flex items-center justify-between gap-4 pt-1">
              <span className="text-muted-foreground/70 text-xs font-semibold tracking-wider uppercase">
                {labels.messages}
              </span>
              <span className="text-muted-foreground text-xs font-medium tabular-nums">
                {totalMessages.toLocaleString()}
              </span>
            </div>

            {data.messagesSent !== undefined && (
              <div className="flex items-center justify-between gap-4 pl-3">
                <div className="flex items-center gap-2">
                  <div
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: "var(--data-sent)" }}
                  />
                  <span className="text-muted-foreground text-sm">
                    {labels.messagesSent}
                  </span>
                </div>
                <span className="text-sm font-medium tabular-nums">
                  {data.messagesSent.toLocaleString()}
                </span>
              </div>
            )}

            {data.messagesReceived !== undefined && (
              <div className="flex items-center justify-between gap-4 pl-3">
                <div className="flex items-center gap-2">
                  <div
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: "var(--data-received)" }}
                  />
                  <span className="text-muted-foreground text-sm">
                    {labels.messagesReceived}
                  </span>
                </div>
                <span className="text-sm font-medium tabular-nums">
                  {data.messagesReceived.toLocaleString()}
                </span>
              </div>
            )}
          </>
        )}

        {/* Calculated Metrics */}
        {data.matches !== undefined && data.swipeLikes !== undefined && (
          <div className="border-border/50 mt-2 space-y-1 border-t pt-2">
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground text-xs">Match yield</span>
              <span className="text-xs font-medium tabular-nums">
                {matchRate}%
              </span>
            </div>
            {totalSwipes > 0 && (
              <div className="flex items-center justify-between gap-4">
                <span className="text-muted-foreground text-xs">
                  {labels.likeRatio}
                </span>
                <span className="text-xs font-medium tabular-nums">
                  {likeRatio}%
                </span>
              </div>
            )}
            {data.messagesSent !== undefined &&
              data.messagesReceived !== undefined &&
              totalMessages > 0 && (
                <div className="flex items-center justify-between gap-4">
                  <span className="text-muted-foreground text-xs">
                    {labels.sentShare}
                  </span>
                  <span className="text-xs font-medium tabular-nums">
                    {sentMessageShare}%
                  </span>
                </div>
              )}
          </div>
        )}
      </div>
    </div>
  );
}
