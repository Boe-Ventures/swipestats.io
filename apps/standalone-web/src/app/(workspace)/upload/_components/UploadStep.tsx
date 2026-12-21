import { Check, Circle, LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/components/ui/lib/utils";

export type StepState = "todo" | "active" | "done";

/** One numbered row of the upload card. */
export function UploadStep({
  n,
  state,
  title,
  aside,
  children,
}: {
  n: number;
  state: StepState;
  title: ReactNode;
  aside?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="grid grid-cols-[28px_minmax(0,1fr)] gap-4 px-5 py-5 sm:px-6 sm:py-6 [&+&]:border-t">
      <span
        className={cn(
          "grid size-7 place-items-center rounded-full border-[1.5px] text-[13px] font-semibold",
          state === "done" && "bg-primary border-primary text-white",
          state === "active" && "border-primary text-primary",
          state === "todo" && "text-muted-foreground border-border",
        )}
        aria-hidden
      >
        {state === "done" ? <Check className="size-3.5" strokeWidth={3} /> : n}
      </span>
      <div className="@container flex min-w-0 flex-col gap-3">
        <div className="flex min-h-7 items-center justify-between gap-3">
          <h2
            className={cn(
              "text-base leading-7 font-semibold tracking-[-0.01em]",
              state === "todo" && "text-muted-foreground",
            )}
          >
            {title}
          </h2>
          {aside}
        </div>
        {children}
      </div>
    </section>
  );
}

export type TickState = "ok" | "run" | "wait";

/** A checklist line: done, running or waiting. */
export function Tick({
  state,
  children,
}: {
  state: TickState;
  children: ReactNode;
}) {
  return (
    <li
      className={cn(
        "flex items-start gap-2.5 text-sm leading-5",
        state === "run" && "text-foreground font-medium",
        state === "wait" && "text-muted-foreground",
      )}
    >
      {state === "ok" ? (
        <Check className="mt-0.5 size-4 shrink-0 text-green-600" />
      ) : state === "run" ? (
        <LoaderCircle className="text-primary mt-0.5 size-4 shrink-0 animate-spin" />
      ) : (
        <Circle className="mt-0.5 size-4 shrink-0" />
      )}
      <span>{children}</span>
    </li>
  );
}
