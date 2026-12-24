"use client";

// Use register for native controls and Controller for composite inputs.
// Generate a unique base ID with useId for each mounted field.
import * as React from "react";
import type { FieldError as RHFFieldError } from "react-hook-form";
import { cn } from "./lib/utils";

export function getFormFieldIds(baseId: string) {
  return {
    controlId: `${baseId}-control`,
    labelId: `${baseId}-label`,
    descriptionId: `${baseId}-description`,
    errorId: `${baseId}-error`,
  } as const;
}

export function mergeAriaDescribedBy(
  ...values: Array<string | undefined>
): string | undefined {
  const ids = values
    .flatMap((value) => value?.split(/\s+/) ?? [])
    .filter(Boolean);
  return ids.length ? [...new Set(ids)].join(" ") : undefined;
}

interface FieldControlA11yOptions {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: React.AriaAttributes["aria-invalid"];
  hasDescription?: boolean;
  hasError?: boolean;
}

/** Compose a caller's IDs and ARIA attributes with the shared field contract. */
export function getFieldControlA11yProps(
  baseId: string,
  options: FieldControlA11yOptions = {},
) {
  const ids = getFormFieldIds(baseId);
  return {
    id: options.id ?? ids.controlId,
    "aria-describedby": mergeAriaDescribedBy(
      options.hasDescription ? ids.descriptionId : undefined,
      options.hasError ? ids.errorId : undefined,
      options["aria-describedby"],
    ),
    "aria-invalid": options["aria-invalid"],
  };
}

// Re-export for convenience
export {
  Controller,
  FormProvider,
  useForm,
  useFormContext,
} from "react-hook-form";
export { zodResolver } from "@hookform/resolvers/zod";

/* -----------------------------------------------------------------------------
 * Field - Main container for form fields
 * Supports responsive layouts and validation states
 * -------------------------------------------------------------------------- */

type FieldOrientation = "horizontal" | "vertical" | "responsive";

interface FieldProps extends React.ComponentProps<"div"> {
  /**
   * Layout orientation for the field
   * - horizontal: Label and control side by side
   * - vertical: Label above control (default)
   * - responsive: Vertical on mobile, horizontal on desktop
   */
  orientation?: FieldOrientation;
  /**
   * Set to true when the field has validation errors
   * Enables error styling via CSS
   */
  "data-invalid"?: boolean;
}

function Field({ className, orientation = "vertical", ...props }: FieldProps) {
  return (
    <div
      data-slot="field"
      data-orientation={orientation}
      className={cn(
        "grid gap-2",
        orientation === "horizontal" && "grid-cols-[1fr_auto] items-center",
        orientation === "responsive" &&
          "grid-cols-1 md:grid-cols-[1fr_auto] md:items-center",
        className,
      )}
      {...props}
    />
  );
}

/* -----------------------------------------------------------------------------
 * FieldContent - Groups label and description (for responsive layouts)
 * -------------------------------------------------------------------------- */

function FieldContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="field-content"
      className={cn("grid gap-1.5", className)}
      {...props}
    />
  );
}

/* -----------------------------------------------------------------------------
 * FieldLabel - Accessible label for form controls
 * -------------------------------------------------------------------------- */

interface FieldLabelProps extends React.ComponentProps<"label"> {
  /**
   * Visual style variant
   */
  variant?: "default" | "label";
}

function FieldLabel({
  className,
  variant = "default",
  ...props
}: FieldLabelProps) {
  return (
    <label
      data-slot="field-label"
      className={cn(
        "text-sm leading-none font-medium peer-disabled:cursor-not-allowed peer-disabled:opacity-70",
        variant === "label" && "text-base",
        className,
      )}
      {...props}
    />
  );
}

/* -----------------------------------------------------------------------------
 * FieldDescription - Helper text for form fields
 * -------------------------------------------------------------------------- */

function FieldDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="field-description"
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  );
}

/* -----------------------------------------------------------------------------
 * FieldError - Displays validation errors
 * -------------------------------------------------------------------------- */

interface FieldErrorProps extends Omit<React.ComponentProps<"p">, "children"> {
  /**
   * Array of field errors from React Hook Form
   * Typically pass [fieldState.error] from Controller render prop
   */
  errors?: Array<RHFFieldError | undefined>;
}

function FieldError({ className, errors, ...props }: FieldErrorProps) {
  const errorMessages = errors
    ?.filter((error): error is RHFFieldError => !!error?.message)
    .map((error) => error.message);

  if (!errorMessages || errorMessages.length === 0) {
    return null;
  }

  return (
    <p
      data-slot="field-error"
      className={cn("text-destructive text-sm font-medium", className)}
      role="alert"
      {...props}
    >
      {errorMessages.join(", ")}
    </p>
  );
}

/* -----------------------------------------------------------------------------
 * FieldSet - Semantic grouping for related fields (radio groups, checkboxes)
 * -------------------------------------------------------------------------- */

function FieldSet({ className, ...props }: React.ComponentProps<"fieldset">) {
  return (
    <fieldset
      data-slot="fieldset"
      className={cn("grid gap-3", className)}
      {...props}
    />
  );
}

/* -----------------------------------------------------------------------------
 * FieldLegend - Caption for FieldSet
 * -------------------------------------------------------------------------- */

interface FieldLegendProps extends React.ComponentProps<"legend"> {
  variant?: "default" | "label";
}

function FieldLegend({
  className,
  variant = "default",
  ...props
}: FieldLegendProps) {
  return (
    <legend
      data-slot="field-legend"
      className={cn(
        "text-sm font-medium",
        variant === "label" && "text-base",
        className,
      )}
      {...props}
    />
  );
}

/* -----------------------------------------------------------------------------
 * FieldGroup - Container for multiple related fields
 * -------------------------------------------------------------------------- */

function FieldGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="field-group"
      className={cn(
        "grid gap-3",
        // Special spacing for checkbox groups
        "data-[slot=checkbox-group]:gap-2",
        className,
      )}
      {...props}
    />
  );
}

/* -----------------------------------------------------------------------------
 * FieldTitle - Title within a field (for complex layouts)
 * -------------------------------------------------------------------------- */

function FieldTitle({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="field-title"
      className={cn("text-sm font-medium", className)}
      {...props}
    />
  );
}

/* -----------------------------------------------------------------------------
 * Exports
 * -------------------------------------------------------------------------- */

export {
  Field,
  FieldContent,
  FieldLabel,
  FieldDescription,
  FieldError,
  FieldSet,
  FieldLegend,
  FieldGroup,
  FieldTitle,
};
