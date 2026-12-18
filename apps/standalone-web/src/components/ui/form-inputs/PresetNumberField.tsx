"use client";

import type { Control, FieldPath, FieldValues } from "react-hook-form";
import * as React from "react";
import { useController, useWatch } from "react-hook-form";

import {
  FieldDescription,
  FieldError,
  FieldLegend,
  FieldSet,
  getFormFieldIds,
  mergeAriaDescribedBy,
} from "../form-new";
import { Label } from "../label";
import { Switch } from "../switch";
import { ToggleGroup, ToggleGroupItem } from "../toggle-group";
import { NumberInput } from "./NumberField";

interface PresetOption {
  label: string;
  value: number;
}

interface PresetNumberFieldProps<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
> {
  control: Control<TFieldValues>;
  name: TName;
  label?: string;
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
  presets: PresetOption[];
  defaultUseCustom?: boolean;
  unit?: string;
  placeholder?: string;
}

export function PresetNumberField<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>({
  control,
  name,
  label,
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
  presets,
  defaultUseCustom = false,
  placeholder,
}: PresetNumberFieldProps<TFieldValues, TName>) {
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

  // Check if current value matches any preset

  const matchingPreset = presets.find(
    (preset) => preset.value === currentValue,
  );

  // Track whether user wants to use custom input
  const [custom, setUseCustom] = React.useState(defaultUseCustom);
  const useCustom = custom || (!matchingPreset && currentValue != null);

  // For toggle group, we need a string value
  const toggleValue = matchingPreset ? matchingPreset.value.toString() : "";

  const handleToggleChange = (value: string) => {
    if (!value) {
      // If no value selected, clear the field
      field.onChange(undefined);
      return;
    }

    // Find the preset and set its value
    const preset = presets.find((p) => p.value.toString() === value);
    if (preset) {
      field.onChange(preset.value);
      setUseCustom(false); // Switch back to presets when a preset is selected
    }
  };

  const handleCustomToggle = (checked: boolean) => {
    setUseCustom(checked);
    if (!checked) {
      // If switching back to presets, clear value if no preset matches
      if (!matchingPreset) {
        field.onChange(undefined);
      }
    }
  };

  const ids = getFormFieldIds(baseId);
  const describedBy = mergeAriaDescribedBy(
    description ? ids.descriptionId : undefined,
    fieldState.invalid ? ids.errorId : undefined,
  );
  return (
    <FieldSet
      className={className}
      data-invalid={fieldState.invalid}
      aria-describedby={describedBy}
    >
      {label && (
        <FieldLegend id={ids.labelId} className="leading-none">
          {label}
        </FieldLegend>
      )}
      {label && (
        <div className="flex h-3.5 items-center space-x-2">
          <Label
            htmlFor={`${baseId}-custom-switch`}
            className="text-muted-foreground sr-only text-xs leading-none"
          >
            Use custom {label}
          </Label>
          <Switch
            id={`${baseId}-custom-switch`}
            checked={useCustom}
            onCheckedChange={handleCustomToggle}
            disabled={disabled || field.disabled}
            className="scale-75"
          />
        </div>
      )}
      <div>
        {!useCustom ? (
          <ToggleGroup
            id={ids.controlId}
            variant="outline"
            value={toggleValue ? [toggleValue] : []}
            onValueChange={(values) =>
              handleToggleChange(values[0]?.toString() ?? "")
            }
            disabled={disabled || field.disabled}
            className="justify-start"
          >
            {presets.map((preset, index) => (
              <ToggleGroupItem
                ref={index === 0 ? field.ref : undefined}
                onBlur={field.onBlur}
                aria-invalid={fieldState.invalid}
                aria-describedby={describedBy}
                key={preset.value}
                value={preset.value.toString()}
                className="data-pressed:bg-primary px-3 data-pressed:text-white"
              >
                {preset.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        ) : (
          <NumberInput
            field={{ ...field, value: currentValue }}
            id={ids.controlId}
            aria-labelledby={label ? ids.labelId : undefined}
            aria-invalid={fieldState.invalid}
            aria-required={required}
            aria-describedby={describedBy}
            placeholder={placeholder}
            min={min}
            max={max}
            step={step}
            allowDecimals={allowDecimals}
            currency={currency}
            thousandSeparator={thousandSeparator}
            disabled={disabled || field.disabled}
          />
        )}
      </div>
      {description && (
        <FieldDescription id={ids.descriptionId}>
          {description}
        </FieldDescription>
      )}
      {fieldState.invalid && (
        <FieldError id={ids.errorId} errors={[fieldState.error]} />
      )}
    </FieldSet>
  );
}
