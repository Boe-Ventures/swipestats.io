"use client";
import { isToolUIPart, type ToolUIPart, type UIMessage } from "ai";
import { AppLogo } from "@/components/AppLogo";
import type { RouterOutputs } from "@/domain/react";
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Loader2,
  MessageCircle,
  RotateCcw,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import { cn } from "@/components/ui/lib/utils";
import { ChatUpgradeCard } from "./ChatUpgradeCard";
import type { Profile } from "./types";

type ActivityPart = Pick<
  ToolUIPart,
  "toolCallId" | "state" | "output" | "errorText"
> & { type: string; toolName?: string };

export function Message({
  message,
  streaming,
  compact = false,
  onRetry,
}: {
  message: UIMessage;
  streaming: boolean;
  compact?: boolean;
  /** Shown on the latest reply when it can be regenerated. */
  onRetry?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const text = message.parts
    .filter((p) => p.type === "text")
    .map((p) => p.text)
    .join("\n");
  if (message.role === "user")
    return (
      <div className="flex justify-end">
        <div
          className={cn(
            "bg-muted rounded-[18px] rounded-br-[4px] break-words whitespace-pre-wrap",
            compact
              ? "max-w-[90%] px-4 py-2.5 text-sm leading-6"
              : "max-w-[min(520px,90%)] px-4 py-[11px] text-[15px] leading-[23px]",
          )}
        >
          {text}
        </div>
      </div>
    );
  // Tool search only finds other tools; it read none of the user's data. A
  // finished step this chat has no view for would open to nothing.
  const tools = message.parts
    .filter(isToolUIPart)
    .filter(
      (part) =>
        !toolName(part).includes("tool_search") &&
        (part.state !== "output-available" || toolName(part) in toolTitles),
    );
  if (
    !tools.length &&
    !message.parts.some(
      (p) => (p.type === "text" && p.text.trim()) || p.type === "data-upgrade",
    )
  )
    return null;
  return (
    <article className="min-w-0">
      {tools.length > 0 && <Sources parts={tools} />}
      <div className="space-y-3">
        {message.parts.map((part, i) => {
          if (part.type === "data-upgrade") return <ChatUpgradeCard key={i} />;
          if (part.type === "text" && part.text.trim())
            return (
              <div
                key={i}
                className={cn(
                  "prose prose-sm prose-headings:mt-5 prose-headings:font-semibold prose-a:font-medium prose-a:text-primary prose-a:no-underline hover:prose-a:underline dark:prose-invert prose-strong:text-foreground max-w-none break-words",
                  compact
                    ? "prose-headings:text-sm prose-p:my-3 prose-p:leading-6 prose-li:leading-6 text-foreground/90 text-sm leading-6"
                    : "prose-headings:text-base prose-p:my-3 prose-p:leading-[25px] prose-li:leading-[25px] text-foreground/90 text-[15px] leading-[25px]",
                )}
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
          return null;
        })}
      </div>
      {!streaming && (text || onRetry) && (
        <div className="text-muted-foreground mt-2 flex items-center gap-3.5 text-xs">
          {text && (
            <button
              className="hover:text-foreground inline-flex items-center gap-1.5 rounded py-1"
              onClick={() => {
                void navigator.clipboard.writeText(text).then(() => {
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 2000);
                });
              }}
              aria-label="Copy reply"
            >
              {copied ? (
                <Check className="size-[13px]" />
              ) : (
                <Copy className="size-[13px]" />
              )}
              {copied ? "Copied" : "Copy"}
            </button>
          )}
          {onRetry && (
            <button
              className="hover:text-foreground inline-flex items-center gap-1.5 rounded py-1"
              onClick={onRetry}
              aria-label="Retry this reply"
            >
              <RotateCcw className="size-[13px]" /> Retry
            </button>
          )}
        </div>
      )}
    </article>
  );
}

const toolTitles: Record<string, [string, string, LucideIcon]> = {
  event_list: ["Reading your timeline", "Your timeline events", CalendarDays],
  event_create: [
    "Adding your event",
    "Event saved to your timeline",
    CalendarDays,
  ],
  event_update: ["Updating your event", "Timeline event updated", CalendarDays],
  assistant_openingLines: [
    "Comparing your opening lines",
    "Your opening lines",
    MessageCircle,
  ],
  assistant_profiles: [
    "Finding your connected profiles",
    "Connected profiles",
    Users,
  ],
  assistant_insights: [
    "Reading your dating stats",
    "Your dating stats",
    BarChart3,
  ],
  assistant_activity: [
    "Looking at your activity over time",
    "Monthly activity",
    Clock,
  ],
};
const toolName = (part: ActivityPart) => part.toolName ?? part.type.slice(5);

/**
 * The data a reply read, as compact chips above its text. A chip opens the
 * source it summarises; failed actions and saved timeline events open on
 * their own, as the old activity rows did.
 */
function Sources({ parts }: { parts: ActivityPart[] }) {
  const [chosen, setChosen] = useState<string | null | undefined>();
  const automatic = parts.find(
    (part) =>
      part.state === "output-error" ||
      (part.state === "output-available" &&
        (toolName(part) === "event_create" ||
          toolName(part) === "event_update")),
  )?.toolCallId;
  const openId = chosen === undefined ? automatic : chosen;
  const open = parts.find((part) => part.toolCallId === openId);
  return (
    <div className="mb-3.5">
      <div className="flex flex-wrap gap-2">
        {parts.map((part) => {
          const name = toolName(part);
          const done = part.state === "output-available";
          const failed = part.state === "output-error";
          const [working, title, Icon] = toolTitles[name] ?? [
            "Working with your data",
            "Data checked",
            BarChart3,
          ];
          const expanded = part.toolCallId === openId;
          return (
            <button
              key={part.toolCallId}
              type="button"
              aria-expanded={expanded}
              onClick={() => setChosen(expanded ? null : part.toolCallId)}
              className={cn(
                "bg-card inline-flex items-center gap-[7px] rounded-[9px] border px-2.5 py-1.5 text-[12.5px] leading-4 transition-colors",
                expanded ? "border-primary/40" : "hover:border-primary/30",
              )}
            >
              {failed ? (
                <X className="text-destructive size-[13px]" />
              ) : done ? (
                <Icon className="text-primary size-[13px]" />
              ) : (
                <Loader2 className="text-primary size-[13px] animate-spin" />
              )}
              {failed ? "Action not completed" : done ? title : working}
              <ChevronDown
                className={cn(
                  "text-muted-foreground size-3 transition-transform",
                  expanded && "rotate-180",
                )}
              />
            </button>
          );
        })}
      </div>
      {open && (
        <div className="bg-card mt-2 rounded-xl border px-3.5 py-3">
          {open.state === "output-error" ? (
            <p className="text-muted-foreground text-xs">
              The action could not be completed. Check the details in the reply
              before trying again.
            </p>
          ) : open.state === "output-available" ? (
            <ToolResult name={toolName(open)} output={open.output} />
          ) : (
            <p className="text-muted-foreground text-xs">
              Checking your account’s data...
            </p>
          )}
        </div>
      )}
    </div>
  );
}

type Insights = RouterOutputs["assistant"]["insights"];
type Activity = RouterOutputs["assistant"]["activity"];
/** Dates arrive as ISO strings, and empty fields are left out. */
type TimelineEvent = Pick<RouterOutputs["event"]["create"], "id" | "name"> & {
  startDate: string;
  endDate?: string;
};
type ToolOutputs = {
  event_create: TimelineEvent;
  event_update: TimelineEvent;
  event_list: TimelineEvent[];
  assistant_openingLines: RouterOutputs["assistant"]["openingLines"];
  assistant_profiles: Profile[];
  assistant_insights: Insights;
  assistant_activity: Activity;
};
/**
 * The chat transport drops tool output types. Every tool is generated from the
 * procedure it is named after (see assistant-tools.ts), minus empty fields.
 */
function toolOutput<K extends keyof ToolOutputs>(
  _name: K,
  output: unknown,
): ToolOutputs[K] {
  // Sole cast: see above.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return output as ToolOutputs[K];
}
const formatEventDate = (date: string) =>
  new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
function ToolResult({ name, output }: { name: string; output: unknown }) {
  // The server sends only the outline of a result that is too long.
  if (output && typeof output === "object" && "shape" in output)
    return (
      <p className="text-muted-foreground text-xs">
        This is too long to show here.
      </p>
    );
  if (
    (name === "event_create" || name === "event_update") &&
    output &&
    typeof output === "object"
  ) {
    const event = toolOutput("event_create", output);
    return (
      <div className="flex items-start gap-3">
        <CalendarDays className="text-primary mt-0.5 size-4 shrink-0" />
        <div>
          <p className="text-sm font-medium">{event.name}</p>
          <p className="text-muted-foreground mt-1 text-xs">
            {formatEventDate(event.startDate)}
            {event.endDate ? ` to ${formatEventDate(event.endDate)}` : ""}
          </p>
          <p className="text-muted-foreground mt-2 text-xs">
            Saved. Your chart updates automatically for this date range.
          </p>
        </div>
      </div>
    );
  }
  if (name === "event_list" && Array.isArray(output)) {
    const events = toolOutput("event_list", output);
    return (
      <div className="space-y-2 text-xs">
        {events.length ? (
          events.map((event) => (
            <p key={event.id}>
              <span className="font-medium">{event.name}</span>
              <span className="text-muted-foreground">
                {" "}
                · {formatEventDate(event.startDate)}
                {event.endDate ? ` to ${formatEventDate(event.endDate)}` : ""}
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
    name === "assistant_openingLines" &&
    output &&
    typeof output === "object"
  ) {
    const result = toolOutput("assistant_openingLines", output);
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
        <p className="text-muted-foreground text-xs">
          {recurring
            ? "Repeated lines, ranked by conversation momentum"
            : "Promising examples with limited repeat evidence"}
        </p>
        {candidates.map((candidate, index) => (
          <div key={index} className="bg-background rounded-lg border p-3">
            <blockquote className="text-xs leading-6 break-words whitespace-pre-wrap">
              {candidate.text}
            </blockquote>
            <p className="text-muted-foreground mt-2 text-xs leading-5">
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
        <p className="text-muted-foreground text-xs leading-5">
          Conversation momentum weighs depth, active days, duration and repeat
          evidence. Sustained means 5+ outgoing messages or activity on 2+ UTC
          dates. Continued outgoing activity is our proxy for a conversation
          going well. {result.truncated && result.scope}
        </p>
        <Link
          href={result.href}
          className="text-primary inline-flex items-center gap-1 text-xs font-medium"
        >
          Open source insights <ArrowRight className="size-3" />
        </Link>
      </div>
    );
  }
  if (name === "assistant_profiles" && Array.isArray(output))
    return (
      <div className="space-y-2">
        {toolOutput("assistant_profiles", output).map((p) => (
          <Link
            key={p.id}
            href={p.href}
            className="text-primary flex items-center gap-2 text-xs"
          >
            <AppLogo app={p.provider === "TINDER" ? "tinder" : "hinge"} />
            {p.provider === "TINDER" ? "Tinder" : "Hinge"} profile
            <ArrowRight className="ml-auto size-3" />
          </Link>
        ))}
        {output.length === 0 && (
          <Link href="/upload" className="text-primary text-xs">
            Upload your data to get personal insights
          </Link>
        )}
      </div>
    );
  if (name === "assistant_insights" && output && typeof output === "object") {
    const result = toolOutput("assistant_insights", output);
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
                <div className="text-muted-foreground text-xs">{label}</div>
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
        <p className="text-muted-foreground mt-3 text-xs leading-5">
          {result.coverage}
        </p>
        <Link
          href={result.href}
          className="text-primary mt-3 inline-flex items-center gap-1 text-xs font-medium"
        >
          Open {result.provider === "TINDER" ? "Tinder" : "Hinge"} insights{" "}
          <ArrowRight className="size-3" />
        </Link>
      </div>
    );
  }
  if (name === "assistant_activity" && output && typeof output === "object") {
    const result = toolOutput("assistant_activity", output);
    const max = Math.max(1, ...result.months.map((m) => m.matches ?? 0));
    return (
      <div className="space-y-3">
        <div className="text-muted-foreground text-xs font-medium">
          Matches by month
        </div>
        <div className="space-y-2">
          {result.months.map((month) => (
            <div key={month.month} className="flex items-center gap-2 text-xs">
              <span className="text-muted-foreground w-12 shrink-0">
                {month.month}
              </span>
              <span className="bg-muted h-2 flex-1 overflow-hidden rounded">
                {month.matches != null && (
                  <span
                    className="bg-primary/70 block h-full rounded"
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
        <p className="text-muted-foreground text-xs leading-5">
          {result.coverage}
        </p>
      </div>
    );
  }
  return null;
}
