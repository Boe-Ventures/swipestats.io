"use client";
import { isToolUIPart, type UIMessage } from "ai";
import type { RouterOutputs } from "@/domain/react";
import {
  ArrowRight,
  BarChart3,
  Check,
  ChevronRight,
  Copy,
  CalendarDays,
  Loader2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import { SwipeStatsMark } from "@/components/ui/SwipeStatsMark";
import { ChatUpgradeCard } from "./ChatUpgradeCard";
import type { Profile } from "./types";
export function Message({
  message,
  streaming,
}: {
  message: UIMessage;
  streaming: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const text = message.parts
    .filter((p) => p.type === "text")
    .map((p) => p.text)
    .join("\n");
  if (message.role === "user")
    return (
      <div className="flex justify-end">
        <div className="bg-muted/70 max-w-[90%] rounded-[20px] rounded-br-md px-4 py-3 text-[13px] leading-6 break-words whitespace-pre-wrap">
          {text}
        </div>
      </div>
    );
  if (
    !message.parts.some(
      (p) =>
        p.type === "text" ||
        p.type === "data-upgrade" ||
        p.type.startsWith("tool-") ||
        p.type === "dynamic-tool",
    )
  )
    return null;
  return (
    <article className="min-w-0">
      <div className="mb-3 flex items-center gap-2.5">
        <SwipeStatsMark tile className="size-6" />
        <span className="text-xs font-semibold">SwipeStats</span>
        <span className="text-muted-foreground text-[10px]">
          A fresh perspective
        </span>
      </div>
      <div className="space-y-3">
        {message.parts.map((part, i) => {
          if (part.type === "data-upgrade") return <ChatUpgradeCard key={i} />;
          if (part.type === "text" && part.text.trim())
            return (
              <div
                key={i}
                className="prose prose-sm prose-headings:mt-5 prose-headings:text-sm prose-headings:font-semibold prose-p:leading-7 prose-a:font-medium prose-a:text-rose-600 prose-a:no-underline hover:prose-a:underline prose-li:leading-6 dark:prose-invert max-w-none text-[13px] break-words"
              >
                <ReactMarkdown
                  components={{
                    a: ({ href, children }) => (
                      <a
                        href={href}
                        target={href?.startsWith("/") ? undefined : "_blank"}
                        rel="noopener noreferrer"
                      >
                        {children}
                      </a>
                    ),
                  }}
                >
                  {part.text}
                </ReactMarkdown>
              </div>
            );
          if (isToolUIPart(part)) return <ToolActivity key={i} part={part} />;
          return null;
        })}
      </div>
      {text && !streaming && (
        <button
          className="text-muted-foreground hover:text-foreground mt-3 inline-flex items-center gap-1.5 rounded py-1 text-[10px]"
          onClick={() => {
            void navigator.clipboard.writeText(text).then(() => {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 2000);
            });
          }}
          aria-label="Copy reply"
        >
          {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
          {copied ? "Copied" : "Copy"}
        </button>
      )}
    </article>
  );
}

type ActivityPart = {
  type: string;
  toolName?: string;
  state: string;
  output?: unknown;
  errorText?: string;
};
const toolTitles: Record<string, [string, string]> = {
  listMyEvents: ["Reading your timeline", "Your timeline events"],
  addTimelineEvent: ["Adding your event", "Event saved to your timeline"],
  updateTimelineEvent: ["Updating your event", "Timeline event updated"],
  getOpeningLineAnalysis: [
    "Comparing your opening lines",
    "Your opening lines",
  ],
  listMyProfiles: ["Finding your connected profiles", "Connected profiles"],
  getProfileInsights: ["Reading your dating stats", "Your dating stats"],
  getMonthlyActivity: [
    "Looking at your activity over time",
    "Monthly activity",
  ],
};
function ToolActivity({ part }: { part: ActivityPart }) {
  const name = part.toolName ?? part.type.slice(5);
  const done = part.state === "output-available";
  const failed = part.state === "output-error";
  const eventWrite =
    name === "addTimelineEvent" || name === "updateTimelineEvent";
  const titles = toolTitles[name] ?? ["Working with your data", "Data checked"];
  return (
    <details
      className="group/activity bg-muted/15 overflow-hidden rounded-xl border"
      open={failed || (eventWrite && done) || undefined}
    >
      <summary className="flex cursor-pointer list-none items-center gap-2.5 px-3.5 py-3 text-xs [&::-webkit-details-marker]:hidden">
        {done ? (
          <Check className="size-3.5 text-emerald-600" />
        ) : failed ? (
          <X className="size-3.5 text-rose-600" />
        ) : (
          <Loader2 className="size-3.5 animate-spin text-rose-500" />
        )}
        <span className="flex-1">
          {failed
            ? "This action could not be completed"
            : done
              ? titles[1]
              : titles[0]}
        </span>
        <span className="text-muted-foreground text-[10px]">
          {done ? "View source" : failed ? "Details" : "Working"}
        </span>
        <ChevronRight className="text-muted-foreground size-3 transition-transform group-open/activity:rotate-90" />
      </summary>
      <div className="border-t px-3.5 py-3">
        {failed ? (
          <p className="text-muted-foreground text-xs">
            The action could not be completed. Check the details in the reply
            before trying again.
          </p>
        ) : done ? (
          <ToolResult name={name} output={part.output} />
        ) : (
          <p className="text-muted-foreground text-xs">
            Checking your account’s data...
          </p>
        )}
      </div>
    </details>
  );
}

type Insights = RouterOutputs["assistant"]["insights"];
type Activity = RouterOutputs["assistant"]["activity"];
type ToolOutputs = {
  addTimelineEvent: RouterOutputs["assistant"]["addEvent"];
  updateTimelineEvent: RouterOutputs["assistant"]["addEvent"];
  listMyEvents: RouterOutputs["assistant"]["events"];
  getOpeningLineAnalysis: RouterOutputs["assistant"]["openingLines"];
  listMyProfiles: Profile[];
  getProfileInsights: Insights;
  getMonthlyActivity: Activity;
};
/**
 * The chat transport drops tool output types. Every tool is generated from a
 * registered assistant procedure, so its output was validated against that
 * procedure's schema on the server before it was streamed here.
 */
function toolOutput<K extends keyof ToolOutputs>(
  _name: K,
  output: unknown,
): ToolOutputs[K] {
  // Sole cast: see above; the server already enforced this shape.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return output as ToolOutputs[K];
}
function ToolResult({ name, output }: { name: string; output: unknown }) {
  if (
    (name === "addTimelineEvent" || name === "updateTimelineEvent") &&
    output &&
    typeof output === "object"
  ) {
    const { event } = toolOutput("addTimelineEvent", output);
    const formatDate = (date: string) =>
      new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      });
    return (
      <div className="flex items-start gap-3">
        <CalendarDays className="mt-0.5 size-4 shrink-0 text-rose-500" />
        <div>
          <p className="text-sm font-medium">{event.name}</p>
          <p className="text-muted-foreground mt-1 text-xs">
            {formatDate(event.startDate)}
            {event.endDate ? ` to ${formatDate(event.endDate)}` : ""}
          </p>
          <p className="text-muted-foreground mt-2 text-[11px]">
            Saved. Your chart updates automatically for this date range.
          </p>
        </div>
      </div>
    );
  }
  if (name === "listMyEvents" && output && typeof output === "object") {
    const { events } = toolOutput("listMyEvents", output);
    return (
      <div className="space-y-2 text-xs">
        {events.length ? (
          events.map((event) => (
            <p key={event.id}>
              <span className="font-medium">{event.name}</span>
              <span className="text-muted-foreground">
                {" "}
                · {event.startDate}
                {event.endDate ? ` to ${event.endDate}` : ""}
              </span>
            </p>
          ))
        ) : (
          <p className="text-muted-foreground">
            No timeline events yet. Add a milestone to give your charts more
            context.
          </p>
        )}
      </div>
    );
  }
  if (
    name === "getOpeningLineAnalysis" &&
    output &&
    typeof output === "object"
  ) {
    const result = toolOutput("getOpeningLineAnalysis", output);
    const recurring = result.recurringCandidates.length > 0;
    const candidates = recurring
      ? result.recurringCandidates.slice(0, 3)
      : [...(result.emergingCandidates ?? []), ...result.oneOffExamples].slice(
          0,
          3,
        );
    return (
      <div className="space-y-3">
        <p className="text-xs font-medium">
          {result.provider === "TINDER" ? "Tinder" : "Hinge"} ·{" "}
          {result.eligibleTextOpeners.toLocaleString()} text openers analyzed
        </p>
        <p className="text-muted-foreground text-[10px]">
          {recurring
            ? "Repeated lines, ranked by conversation momentum"
            : "Promising examples with limited repeat evidence"}
        </p>
        {candidates.map((candidate, index) => (
          <div key={index} className="bg-background rounded-lg border p-3">
            <blockquote className="text-xs leading-6 break-words whitespace-pre-wrap">
              {candidate.text}
            </blockquote>
            <p className="text-muted-foreground mt-2 text-[10px] leading-5">
              Used {candidate.uses} {candidate.uses === 1 ? "time" : "times"} ·{" "}
              {candidate.sustainedConversations} sustained{" "}
              {candidate.sustainedConversations === 1
                ? "conversation"
                : "conversations"}{" "}
              · Median {candidate.medianOutgoingMessages} outgoing messages{" "}
              across {candidate.medianActiveDays} active days
              {candidate.medianDurationDays !== undefined &&
                ` · Median span ${candidate.medianDurationDays} days`}
            </p>
          </div>
        ))}
        {!candidates.length && (
          <p className="text-muted-foreground text-xs">
            No eligible opening text was found in this export.
          </p>
        )}
        <p className="text-muted-foreground text-[10px] leading-5">
          Conversation momentum weighs depth, active days, duration and repeat
          evidence. Sustained means 5+ outgoing messages or activity on 2+ UTC
          dates. Continued outgoing activity is our proxy for a conversation
          going well. {result.truncated && result.scope}
        </p>
        <Link
          href={result.href}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600"
        >
          Open source insights <ArrowRight className="size-3" />
        </Link>
      </div>
    );
  }
  if (name === "listMyProfiles" && Array.isArray(output))
    return (
      <div className="space-y-2">
        {toolOutput("listMyProfiles", output).map((p) => (
          <Link
            key={p.id}
            href={p.href}
            className="flex items-center gap-2 text-xs text-rose-600"
          >
            <BarChart3 className="size-3.5" />
            {p.provider === "TINDER" ? "Tinder" : "Hinge"} profile
            <ArrowRight className="ml-auto size-3" />
          </Link>
        ))}
        {output.length === 0 && (
          <Link href="/upload" className="text-xs text-rose-600">
            Upload your data to get personal insights
          </Link>
        )}
      </div>
    );
  if (name === "getProfileInsights" && output && typeof output === "object") {
    const result = toolOutput("getProfileInsights", output);
    return (
      <div>
        {result.metrics ? (
          <div className="grid grid-cols-3 gap-3">
            {[
              ["Likes", result.metrics.likes],
              ["Matches", result.metrics.matches],
              [
                "Match rate",
                result.metrics.matchRate == null
                  ? null
                  : `${(result.metrics.matchRate * 100).toFixed(1)}%`,
              ],
            ].map(([label, value]) => (
              <div key={label}>
                <div className="text-muted-foreground text-[10px]">{label}</div>
                <div className="mt-1 text-lg font-semibold tracking-tight">
                  {typeof value === "number"
                    ? value.toLocaleString()
                    : (value ?? "N/A")}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground text-xs">
            No computed stats yet.
          </p>
        )}
        <p className="text-muted-foreground mt-3 text-[10px] leading-5">
          {result.coverage}
        </p>
        <Link
          href={result.href}
          className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-rose-600"
        >
          Open {result.provider === "TINDER" ? "Tinder" : "Hinge"} insights{" "}
          <ArrowRight className="size-3" />
        </Link>
      </div>
    );
  }
  if (name === "getMonthlyActivity" && output && typeof output === "object") {
    const result = toolOutput("getMonthlyActivity", output);
    const max = Math.max(1, ...result.months.map((m) => m.matches ?? 0));
    return (
      <div className="space-y-3">
        <div className="text-muted-foreground text-[10px] font-medium">
          Matches by month
        </div>
        <div className="space-y-2">
          {result.months.map((month) => (
            <div
              key={month.month}
              className="flex items-center gap-2 text-[10px]"
            >
              <span className="text-muted-foreground w-12 shrink-0">
                {month.month}
              </span>
              <span className="bg-muted h-2 flex-1 overflow-hidden rounded">
                {month.matches !== null && (
                  <span
                    className="block h-full rounded bg-rose-400"
                    style={{
                      width: `${Math.max(month.matches > 0 ? 2 : 0, (month.matches / max) * 100)}%`,
                    }}
                  />
                )}
              </span>
              <span className="text-muted-foreground w-10 text-right">
                {month.matches ?? "Gap"}
              </span>
            </div>
          ))}
        </div>
        <p className="text-muted-foreground text-[10px] leading-5">
          {result.coverage}
        </p>
      </div>
    );
  }
  return <p className="text-muted-foreground text-xs">Data checked.</p>;
}
