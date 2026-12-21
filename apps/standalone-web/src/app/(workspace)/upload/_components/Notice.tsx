import { format } from "date-fns";
import { CircleAlert, Info } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/components/ui/lib/utils";

export type Range = { first: Date; last: Date };

export function Notice({
  tone,
  title,
  children,
}: {
  tone: "tint" | "soft" | "error";
  title: string;
  children: ReactNode;
}) {
  const Icon = tone === "error" ? CircleAlert : Info;
  return (
    <div
      role={tone === "error" ? "alert" : undefined}
      className={cn(
        "flex gap-3 rounded-xl border p-4 text-sm leading-[21px]",
        tone === "tint" && "border-primary/25 bg-primary/5",
        tone === "soft" && "bg-gray-50 dark:bg-transparent",
        tone === "error" &&
          "border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/40",
      )}
    >
      <Icon
        className={cn(
          "mt-0.5 size-4 shrink-0",
          tone === "error" ? "text-red-600" : "text-primary",
        )}
      />
      <div className="min-w-0 flex-1">
        <p className="text-foreground font-semibold">{title}</p>
        {children}
      </div>
    </div>
  );
}

/** Saved history and this file on one axis, so "adds to" reads at a glance. */
export function HistoryTimeline({
  saved,
  file,
}: {
  saved: Range;
  file: Range;
}) {
  const start = Math.min(saved.first.getTime(), file.first.getTime());
  const end = Math.max(saved.last.getTime(), file.last.getTime());
  const span = Math.max(1, end - start);
  const pct = (t: number) => ((t - start) / span) * 100;
  const bar = (r: Range, className: string) => (
    <span
      className={cn("absolute inset-y-0.5 rounded-full", className)}
      style={{
        left: `${pct(r.first.getTime())}%`,
        right: `${100 - pct(r.last.getTime())}%`,
        minWidth: 6,
      }}
    />
  );
  const row = (label: string, strong: boolean, child: ReactNode) => (
    <div className="grid grid-cols-[58px_minmax(0,1fr)] items-center gap-2.5 sm:grid-cols-[72px_minmax(0,1fr)]">
      <span
        className={cn(
          "text-[12px] whitespace-nowrap sm:text-[12.5px]",
          strong ? "text-foreground font-semibold" : "text-muted-foreground",
        )}
      >
        {label}
      </span>
      <div className="border-primary/25 relative h-2.5 rounded-full border bg-white dark:bg-transparent">
        {child}
      </div>
    </div>
  );
  return (
    <div className="mt-2.5 flex flex-col gap-1.5" aria-hidden>
      {row("Saved", false, bar(saved, "bg-foreground/30"))}
      {row("This file", true, bar(file, "bg-primary"))}
      <div className="grid grid-cols-[58px_minmax(0,1fr)] gap-2.5 sm:grid-cols-[72px_minmax(0,1fr)]">
        <span />
        <div className="text-muted-foreground flex justify-between font-mono text-[11px]">
          <span>{format(start, "MMM yyyy")}</span>
          <span>{format(end, "MMM yyyy")}</span>
        </div>
      </div>
    </div>
  );
}
