"use client";

import { LoaderCircle } from "lucide-react";

import { cn } from "@/components/ui/lib/utils";

/** The rose "Go further with AI" pill. */
export function AiPillButton({
  running = false,
  onClick,
  className,
  children = "Go further with AI",
}: {
  running?: boolean;
  onClick: () => void;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={() => !running && onClick()}
      aria-disabled={running}
      className={cn(
        "inline-flex min-h-[50px] min-w-[250px] items-center justify-center gap-2.5 rounded-full bg-rose-600 px-[18px] text-base font-semibold tracking-[-0.015em] whitespace-nowrap text-white shadow-[0_0_0_5px_color-mix(in_oklch,var(--primary)_8%,transparent),0_8px_24px_rgb(231_0_76/20%)] transition-[translate,background-color] duration-200 hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--primary)] aria-disabled:cursor-progress motion-safe:hover:-translate-y-0.5",
        className,
      )}
    >
      {running && (
        <LoaderCircle aria-hidden className="size-4 motion-safe:animate-spin" />
      )}
      {children}
    </button>
  );
}
