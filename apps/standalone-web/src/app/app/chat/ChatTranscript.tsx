"use client";
import { isToolUIPart, type ToolUIPart, type UIMessage } from "ai";
import {
  BarChart3,
  CalendarDays,
  Check,
  Clock,
  Columns2,
  Copy,
  Loader2,
  MessageCircle,
  RotateCcw,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { useState, type ComponentProps, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import { cn } from "@/components/ui/lib/utils";
import { NEXT_STEPS_TOOL } from "@/lib/assistant";
import { ChatUpgradeCard } from "./ChatUpgradeCard";

type ActivityPart = Pick<ToolUIPart, "state"> & {
  type: string;
  toolName?: string;
};

export function Message({
  message,
  streaming,
  compact = false,
  onRetry,
  upgrade,
}: {
  message: UIMessage;
  streaming: boolean;
  compact?: boolean;
  /** Shown on the latest reply when it can be regenerated. */
  onRetry?: () => void;
  upgrade?: ComponentProps<typeof ChatUpgradeCard>;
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
  // Tool search only finds other tools; it read none of the user's data. Next
  // steps are shown as buttons under the reply. A
  // finished step without a title has nothing to say.
  const tools = message.parts
    .filter(isToolUIPart)
    .filter(
      (part) =>
        !toolName(part).includes("tool_search") &&
        toolName(part) !== NEXT_STEPS_TOOL &&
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
          if (part.type === "data-upgrade")
            return <ChatUpgradeCard key={i} {...upgrade} />;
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

/** What a reply read or changed. Finished tools not listed here stay hidden. */
const toolTitles: Record<string, [string, LucideIcon]> = {
  assistant_activity: ["Monthly activity", Clock],
  assistant_days: ["Daily activity", Clock],
  assistant_matches: ["Your matches", Users],
  assistant_messages: ["Your messages", MessageCircle],
  assistant_openingLines: ["Your opening lines", MessageCircle],
  profileCompare_list: ["Profile Compare", Columns2],
  profileCompare_get: ["Profile Compare", Columns2],
  roast_getProfileRoast: ["Your profile roast", Columns2],
  event_list: ["Your timeline", CalendarDays],
  event_create: ["New timeline event", CalendarDays],
  event_update: ["Timeline event edit", CalendarDays],
};
const toolName = (part: ActivityPart) => part.toolName ?? part.type.slice(5);

/** The data behind a reply, as small labels above its text. */
function Sources({ parts }: { parts: ActivityPart[] }) {
  const labels = new Map<string, { title: string; icon: ReactNode }>();
  for (const part of parts) {
    const [title, Icon] = toolTitles[toolName(part)] ?? [
      "Your data",
      BarChart3,
    ];
    if (part.state === "output-error")
      labels.set(`${title} failed`, {
        title: `${title}: could not be completed`,
        icon: <X className="text-destructive size-[13px]" />,
      });
    else
      labels.set(title, {
        title,
        icon:
          part.state === "output-available" ? (
            <Icon className="text-primary size-[13px]" />
          ) : (
            <Loader2 className="text-primary size-[13px] animate-spin" />
          ),
      });
  }
  return (
    <div className="mb-3.5 flex flex-wrap gap-2">
      {[...labels].map(([key, { title, icon }]) => (
        <span
          key={key}
          className="bg-card inline-flex items-center gap-[7px] rounded-[9px] border px-2.5 py-1.5 text-[12.5px] leading-4"
        >
          {icon}
          {title}
        </span>
      ))}
    </div>
  );
}
