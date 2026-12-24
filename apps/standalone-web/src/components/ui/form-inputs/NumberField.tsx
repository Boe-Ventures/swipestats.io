"use client";

import * as React from "react";
import type { Control, FieldPath, FieldValues } from "react-hook-form";
import { useController, useWatch } from "react-hook-form";

import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  getFieldControlA11yProps,
  getFormFieldIds,
} from "../form-new";
import { Input } from "../input";

interface NumberFieldProps<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
> {
  control: Control<TFieldValues>;
  name: TName;
  label?: string;
  placeholder?: string;
  description?: string;
  disabled?: boolean;
  className?: string;
  required?: boolean;
  min?: number;
  max?: number;
  step?: number;
  allowDecimals?: boolean;
  currency?: string;
  thousandSeparator?: boolean;
}

export function NumberField<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>({
  control,
  name,
  label,
  placeholder,
  description,
  disabled,
  className,
  required,
  min,
  max,
  step = 1,
  allowDecimals = false,
  currency,
  thousandSeparator = true,
}: NumberFieldProps<TFieldValues, TName>) {
  const baseId = React.useId();
  // A cleared optional number must stay undefined. Controller alone can
  // fall back to the original default when the user deletes a prefill.
  const currentValue = useWatch({ control, name, exact: true });
  const { field, fieldState } = useController({
    name,
    control,
    rules: {
      required: required ? `${label || "This field"} is required` : undefined,
      min:
        min !== undefined
          ? { value: min, message: `Minimum value is ${min}` }
          : undefined,
      max:
        max !== undefined
          ? { value: max, message: `Maximum value is ${max}` }
          : undefined,
    },
  });

  const ids = getFormFieldIds(baseId);
  const controlA11y = getFieldControlA11yProps(baseId, {
    hasDescription: Boolean(description),
    hasError: fieldState.invalid,
    "aria-invalid": fieldState.invalid,
  });

  return (
    <Field className={className} data-invalid={fieldState.invalid}>
      {label && (
        <FieldLabel id={ids.labelId} htmlFor={controlA11y.id}>
          {label}
          {required && <span className="text-destructive ml-1">*</span>}
        </FieldLabel>
      )}
      <NumberInput
        {...controlA11y}
        field={{ ...field, value: currentValue }}
        aria-required={required}
        placeholder={placeholder}
        disabled={disabled || field.disabled}
        min={min}
        max={max}
        step={step}
        allowDecimals={allowDecimals}
        currency={currency}
        thousandSeparator={thousandSeparator}
      />
      {description && (
        <FieldDescription id={ids.descriptionId}>
          {description}
        </FieldDescription>
      )}
      {fieldState.invalid && (
        <FieldError id={ids.errorId} errors={[fieldState.error]} />
      )}
    </Field>
  );
}

// Presets and direct entry share one RHF registration. Only the transient
// text (e.g. "-" or "1.") belongs to the input. RHF owns the number.
export function NumberInput({
  field,
  currency,
  allowDecimals,
  thousandSeparator,
  ...props
}: Pick<
  React.ComponentProps<"input">,
  "id" | "placeholder" | "disabled" | "min" | "max" | "step"
> &
  React.AriaAttributes & {
    field: {
      value: unknown;
      name: string;
      ref: React.RefCallback<HTMLInputElement>;
      onChange: (value: number | undefined) => void;
      onBlur: () => void;
    };
    currency?: string;
    allowDecimals: boolean;
    thousandSeparator: boolean;
  }) {
  const [draft, setDraft] = React.useState<{
    text: string;
    value: number | undefined;
  }>();
  const value =
    typeof field.value === "number" && Number.isFinite(field.value)
      ? field.value
      : undefined;
  if (draft && draft.value !== value) setDraft(undefined);
  const display =
    value === undefined
      ? ""
      : value.toLocaleString("en-US", {
          useGrouping: thousandSeparator,
          maximumFractionDigits: 20,
        });

  return (
    <div className="relative">
      {currency && (
        <span
          aria-hidden="true"
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
        >
          {currency}
        </span>
      )}
      <Input
        {...props}
        type="text"
        name={field.name}
        ref={field.ref}
        inputMode={allowDecimals ? "decimal" : "numeric"}
        value={draft?.text ?? display}
        onChange={(event) => {
          const text = event.target.value.replace(/[$€£¥₹\s]/g, "");
          const normalized = text.replaceAll(",", "");
          if (
            !(allowDecimals ? /^-?\d*(?:\.\d*)?$/ : /^-?\d*$/).test(normalized)
          )
            return;
          const next = /\d/.test(normalized) ? Number(normalized) : undefined;
          if (next !== undefined && !Number.isFinite(next)) return;
          setDraft({ text, value: next });
          field.onChange(next);
        }}
        onBlur={() => {
          setDraft(undefined);
          field.onBlur();
        }}
        className={currency ? "pl-8" : undefined}
      />
    </div>
  );
}
