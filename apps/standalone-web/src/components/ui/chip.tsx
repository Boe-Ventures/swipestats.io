"use client";

import type { VariantProps } from "class-variance-authority";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva } from "class-variance-authority";

import { cn } from "./lib/utils";

const chipVariants = cva(
  "inline-flex w-fit shrink-0 items-center gap-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors [&>svg]:size-3.5",
  {
    variants: {
      variant: {
        outline:
          "border-border bg-background text-foreground hover:border-muted-foreground border px-2.5 py-1",
        brand:
          "border-border bg-background text-foreground hover:bg-brand-50 hover:text-brand-700 hover:border-brand-100 border px-2.5 py-1",
        filter:
          "text-muted-foreground hover:bg-muted data-selected:bg-brand-50 data-selected:text-brand-700 px-3 py-1 font-semibold",
        static: "bg-muted text-muted-foreground px-2 py-0.5",
        choice:
          "border-border bg-card text-foreground/80 hover:border-muted-foreground/60 data-selected:border-brand-500/60 data-selected:bg-brand-50 data-selected:text-brand-700 min-h-8 border px-3 py-1.25 text-left text-[13px] font-semibold whitespace-normal",
      },
    },
    defaultVariants: {
      variant: "outline",
    },
  },
);

function Chip({
  className,
  variant,
  selected,
  render,
  ...props
}: useRender.ComponentProps<"button"> &
  VariantProps<typeof chipVariants> & {
    /** filter variant: current toggle state (drives data-selected styling). */
    selected?: boolean;
  }) {
  return useRender({
    defaultTagName: "button",
    render: render ?? (variant === "static" ? <span /> : undefined),
    state: { slot: "chip", selected },
    props: mergeProps<"button">(
      {
        type: render || variant === "static" ? undefined : "button",
        "aria-pressed":
          variant === "choice" || variant === "filter"
            ? Boolean(selected)
            : undefined,
        className: cn(chipVariants({ variant }), className),
      },
      props,
    ),
  });
}

export { Chip, chipVariants };
