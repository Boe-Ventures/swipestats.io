"use client";

import { Dialog } from "@base-ui/react/dialog";
import { cn } from "@/components/ui/lib/utils";
import { SwipeStatsMark } from "@/components/ui/SwipeStatsMark";
import { SWIPESTATS_MARK_RED } from "@/lib/brand";

export function InsightsChatLauncher({
  open,
  className,
}: {
  open: boolean;
  className?: string;
}) {
  return (
    <Dialog.Trigger
      aria-label="Open SwipeStats assistant"
      style={{ backgroundColor: SWIPESTATS_MARK_RED }}
      className={cn(
        "group fixed right-4 bottom-[max(16px,env(safe-area-inset-bottom))] z-40 flex size-14 cursor-pointer items-center justify-center rounded-full text-white shadow-[0_3px_5px_-1px_rgb(0_0_0/20%),0_6px_10px_rgb(0_0_0/14%)] transition-shadow hover:shadow-[0_5px_8px_-1px_rgb(0_0_0/22%),0_8px_16px_rgb(0_0_0/16%)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rose-500 motion-reduce:transition-none sm:right-6 sm:bottom-6",
        open && "pointer-events-none invisible",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="bg-background text-foreground pointer-events-none absolute right-full mr-3 w-max rounded-xl border px-3.5 py-2.5 text-xs font-medium opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
      >
        Ask about your stats
        <span className="bg-background absolute top-1/2 -right-1 size-2 -translate-y-1/2 rotate-45 border-t border-r" />
      </span>
      <SwipeStatsMark className="size-8" />
    </Dialog.Trigger>
  );
}
