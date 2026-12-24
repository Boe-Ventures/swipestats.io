"use client";
import { useWatch } from "react-hook-form";
import * as React from "react";

import type { DateRange } from "react-day-picker";
import type { Control, FieldPathByValue, FieldValues } from "react-hook-form";
import { format } from "date-fns";
import { CalendarIcon } from "lucide-react";

import { Button } from "../button";
import { Calendar } from "../calendar";
import { Popover, PopoverContent, PopoverTrigger } from "../popover";

import { cn } from "../lib/utils";
import {
  Controller,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  getFieldControlA11yProps,
  getFormFieldIds,
} from "../form-new";

interface DateRangePickerFieldProps<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPathByValue<TFieldValues, DateRange | undefined> =
    FieldPathByValue<TFieldValues, DateRange | undefined>,
> {
  control: Control<TFieldValues>;
  name: TName;
  label?: string;
  placeholder?: string;
  description?: string;
  disabled?: boolean;
  className?: string;
  required?: boolean;
  disabledDates?: (date: Date) => boolean;
  numberOfMonths?: number;
  fromYear?: number;
  toYear?: number;
}

export function DateRangePickerField<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPathByValue<TFieldValues, DateRange | undefined> =
    FieldPathByValue<TFieldValues, DateRange | undefined>,
>({
  control,
  name,
  label,
  placeholder = "Pick a date range",
  description,
  disabled,
  className,
  required,
  disabledDates,
  numberOfMonths = 2,
  fromYear,
  toYear,
}: DateRangePickerFieldProps<TFieldValues, TName>) {
  const baseId = React.useId();
  const currentValue = useWatch({ control, name, exact: true });
  const formatDateRange = (dateRange: DateRange | undefined) => {
    if (!dateRange?.from) {
      return placeholder;
    }

    if (dateRange.to) {
      return `${format(dateRange.from, "LLL dd, y")} - ${format(dateRange.to, "LLL dd, y")}`;
    }

    return format(dateRange.from, "LLL dd, y");
  };

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const range: DateRange | undefined = currentValue;
        const ids = getFormFieldIds(baseId);
        const controlA11y = getFieldControlA11yProps(baseId, {
          hasDescription: Boolean(description),
          hasError: fieldState.invalid,
          "aria-invalid": fieldState.invalid,
        });
        return (
          <Field
            className={cn("flex flex-col", className)}
            data-invalid={fieldState.invalid}
          >
            {label && (
              <FieldLabel id={ids.labelId} htmlFor={controlA11y.id}>
                {label}
                {required && <span className="text-destructive ml-1">*</span>}
              </FieldLabel>
            )}
            <Popover>
              <PopoverTrigger
                render={
                  <Button
                    {...controlA11y}
                    type="button"
                    ref={field.ref}
                    onBlur={field.onBlur}
                    variant="outline"
                    className={cn(
                      "w-full justify-between pl-3 text-left font-normal",
                      !range?.from && "text-muted-foreground",
                    )}
                    disabled={disabled || field.disabled}
                  >
                    {formatDateRange(range)}
                    <CalendarIcon className="h-4 w-4 opacity-50" />
                  </Button>
                }
              />
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="range"
                  defaultMonth={range?.from}
                  selected={range}
                  onSelect={field.onChange}
                  numberOfMonths={numberOfMonths}
                  disabled={disabledDates}
                  className="rounded-lg border shadow-sm"
                  showOutsideDays={false}
                  fromYear={fromYear}
                  toYear={toYear}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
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
