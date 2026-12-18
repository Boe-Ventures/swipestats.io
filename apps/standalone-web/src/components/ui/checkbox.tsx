"use client";

import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import type { ReactNode } from "react";
import { useId } from "react";
import { CheckIcon, MinusIcon } from "lucide-react";

import { cn } from "./lib/utils";

function Checkbox({
  className,
  indeterminate,
  ...props
}: CheckboxPrimitive.Root.Props) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      indeterminate={indeterminate}
      className={cn(
        "peer border-input dark:bg-input/30 data-checked:bg-primary data-checked:text-primary-foreground dark:data-checked:bg-primary data-checked:border-primary data-indeterminate:bg-primary data-indeterminate:text-primary-foreground data-indeterminate:border-primary focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-[4px] border shadow-xs transition-shadow outline-none focus-visible:ring-[3px] data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="flex size-full items-center justify-center text-current transition-none"
      >
        {indeterminate ? (
          <MinusIcon className="size-3.5" />
        ) : (
          <CheckIcon className="size-3.5" />
        )}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };

/** A labeled checkbox with a touch-friendly target and optional help text. */
export function CheckboxField({
  label,
  description,
  className,
  ...props
}: Omit<CheckboxPrimitive.Root.Props, "children"> & {
  label: ReactNode;
  description?: ReactNode;
}) {
  const descriptionId = useId();
  return (
    <label
      className={cn(
        "flex min-h-11 cursor-pointer items-center gap-3 rounded-md text-sm has-data-disabled:cursor-not-allowed has-data-disabled:opacity-50",
        className,
      )}
    >
      <Checkbox
        {...props}
        aria-describedby={
          [props["aria-describedby"], description ? descriptionId : null]
            .filter(Boolean)
            .join(" ") || undefined
        }
      />
      <span>
        <span className="font-medium">{label}</span>
        {description && (
          <span
            id={descriptionId}
            className="text-muted-foreground block text-xs"
          >
            {description}
          </span>
        )}
      </span>
    </label>
  );
}
