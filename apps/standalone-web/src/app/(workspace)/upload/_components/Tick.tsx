import { Check, Circle, LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/components/ui/lib/utils";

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
