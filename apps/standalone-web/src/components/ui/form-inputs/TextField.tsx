"use client";

import * as React from "react";
import type { Control, FieldPath, FieldValues } from "react-hook-form";

import {
  Controller,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  getFieldControlA11yProps,
  getFormFieldIds,
} from "../form-new";
import { Input } from "../input";
import { Textarea } from "../textarea";

interface TextFieldProps<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
> {
  control: Control<TFieldValues>;
  name: TName;
  label?: string;
  placeholder?: string;
  description?: string;
  type?: React.HTMLInputTypeAttribute;
  disabled?: boolean;
  readOnly?: boolean;
  autoComplete?: string;
  className?: string;
  required?: boolean;
  multiline?: boolean;
  rows?: number;
}

export function TextField<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>({
  control,
  name,
  label,
  placeholder,
  description,
  type = "text",
  disabled,
  readOnly,
  autoComplete,
  className,
  required,
  multiline = false,
  rows = 3,
}: TextFieldProps<TFieldValues, TName>) {
  const baseId = React.useId();
  return (
    <Controller
      control={control}
      name={name}
      rules={
        required
          ? { required: `${label || "This field"} is required` }
          : undefined
      }
      render={({ field, fieldState }) => {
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
            {multiline ? (
              <Textarea
                {...field}
                {...controlA11y}
                rows={rows}
                placeholder={placeholder}
                value={field.value ?? ""}
                aria-required={required}
                autoComplete={autoComplete}
                readOnly={readOnly}
                disabled={disabled || field.disabled}
              />
            ) : (
              <Input
                {...field}
                {...controlA11y}
                type={type}
                placeholder={placeholder}
                value={field.value ?? ""}
                aria-required={required}
                autoComplete={autoComplete}
                readOnly={readOnly}
                disabled={disabled || field.disabled}
              />
            )}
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
      }}
    />
  );
}
