"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Button } from "@/components/ui/button";
import {
  Controller,
  Field,
  FieldError,
  FieldGroup,
  FieldLegend,
  FieldSet,
} from "@/components/ui/form-new";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { isGenderDataUnknown } from "@/lib/utils/gender";
import type { TinderJsonGender } from "@/server/db/constants";

// Simplified gender options for the UI (merges "Other" and "More")
const GENDER_OPTIONS = [
  "M",
  "F",
  "Other",
] as const satisfies readonly TinderJsonGender[];
type FormGender = (typeof GENDER_OPTIONS)[number];

const genderFormSchema = z.object({
  gender: z.enum(GENDER_OPTIONS),
  genderFilter: z.enum(GENDER_OPTIONS),
  interestedIn: z.enum(GENDER_OPTIONS),
});

type GenderFormValues = z.infer<typeof genderFormSchema>;

/** What the form submits: "Other" as a preference means "More" (everyone). */
export type GenderFormResult = {
  gender: FormGender;
  genderFilter: Exclude<FormGender, "Other"> | "More";
  interestedIn: Exclude<FormGender, "Other"> | "More";
};

interface GenderFormProps {
  currentGender?: string;
  currentInterestedIn?: string;
  currentFilter?: string;
  onSubmit: (data: GenderFormResult) => void;
  onCancel?: () => void;
}

export function GenderForm({
  currentGender,
  currentInterestedIn,
  currentFilter,
  onSubmit,
  onCancel,
}: GenderFormProps) {
  // Map "More" to "Other" for the simplified 3-option UI
  const mapToFormValue = (value: string | undefined): FormGender => {
    if (value === "M") return "M";
    if (value === "F") return "F";
    if (value === "Other" || value === "More") return "Other";
    return "Other"; // default for Unknown or missing values
  };

  const form = useForm<GenderFormValues>({
    resolver: zodResolver(genderFormSchema),
    defaultValues: {
      gender: isGenderDataUnknown(currentGender)
        ? "M"
        : mapToFormValue(currentGender),
      genderFilter: isGenderDataUnknown(currentFilter)
        ? "F"
        : mapToFormValue(currentFilter),
      interestedIn: isGenderDataUnknown(currentInterestedIn)
        ? "F"
        : mapToFormValue(currentInterestedIn),
    },
  });

  const handleSubmit = (data: GenderFormValues) => {
    // Map "Other" to appropriate values:
    // - For gender: keep as "Other"
    // - For interested_in/genderFilter: map to "More" (means "everyone")
    // interestedIn mirrors genderFilter: the form only asks one question.
    const soughtGender =
      data.genderFilter === "Other" ? "More" : data.genderFilter;
    onSubmit({
      gender: data.gender,
      genderFilter: soughtGender,
      interestedIn: soughtGender,
    });
  };

  return (
    <form
      onSubmit={form.handleSubmit(handleSubmit)}
      className="w-full space-y-5"
    >
      <Controller
        control={form.control}
        name="gender"
        render={({ field, fieldState }) => (
          <FieldSet data-invalid={fieldState.invalid}>
            <FieldLegend className="dark:text-foreground text-sm font-medium text-gray-900">
              What is your gender?
            </FieldLegend>
            <FieldGroup>
              <RadioGroup
                onValueChange={field.onChange}
                value={field.value}
                aria-invalid={fieldState.invalid}
                className="flex flex-wrap gap-2"
              >
                {GENDER_OPTIONS.map((gender) => (
                  <Field
                    key={gender}
                    orientation="horizontal"
                    data-invalid={fieldState.invalid}
                  >
                    <Label
                      htmlFor={`gender-${gender}`}
                      className="dark:border-border dark:bg-card dark:hover:bg-background dark:active:bg-muted flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium transition-colors hover:bg-gray-50 active:bg-gray-100 sm:min-h-[40px] [&:has(:checked)]:border-red-500 [&:has(:checked)]:bg-red-50 [&:has(:checked)]:text-red-700 dark:[&:has(:checked)]:bg-red-950/40 dark:[&:has(:checked)]:text-red-400"
                    >
                      <RadioGroupItem
                        id={`gender-${gender}`}
                        value={gender}
                        className="h-4 w-4"
                        aria-invalid={fieldState.invalid}
                      />
                      <span>{getGenderLabel(gender, false)}</span>
                    </Label>
                  </Field>
                ))}
              </RadioGroup>
            </FieldGroup>
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </FieldSet>
        )}
      />

      <Controller
        control={form.control}
        name="genderFilter"
        render={({ field, fieldState }) => (
          <FieldSet data-invalid={fieldState.invalid}>
            <FieldLegend className="dark:text-foreground text-sm font-medium text-gray-900">
              Who are you looking for?
            </FieldLegend>
            <FieldGroup>
              <RadioGroup
                onValueChange={field.onChange}
                value={field.value}
                aria-invalid={fieldState.invalid}
                className="flex flex-wrap gap-2"
              >
                {GENDER_OPTIONS.map((gender) => (
                  <Field
                    key={gender}
                    orientation="horizontal"
                    data-invalid={fieldState.invalid}
                  >
                    <Label
                      htmlFor={`genderFilter-${gender}`}
                      className="dark:border-border dark:bg-card dark:hover:bg-background dark:active:bg-muted flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium transition-colors hover:bg-gray-50 active:bg-gray-100 sm:min-h-[40px] [&:has(:checked)]:border-red-500 [&:has(:checked)]:bg-red-50 [&:has(:checked)]:text-red-700 dark:[&:has(:checked)]:bg-red-950/40 dark:[&:has(:checked)]:text-red-400"
                    >
                      <RadioGroupItem
                        id={`genderFilter-${gender}`}
                        value={gender}
                        className="h-4 w-4"
                        aria-invalid={fieldState.invalid}
                      />
                      <span>{getGenderLabel(gender, true)}</span>
                    </Label>
                  </Field>
                ))}
              </RadioGroup>
            </FieldGroup>
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </FieldSet>
        )}
      />

      <div className="flex flex-col gap-2 pt-2 sm:flex-row">
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            className="min-h-[44px] sm:min-h-[40px]"
          >
            Cancel
          </Button>
        )}
        <Button
          type="submit"
          className="min-h-[44px] flex-1 bg-red-600 hover:bg-red-700 sm:min-h-[40px]"
        >
          Confirm
        </Button>
      </div>
    </form>
  );
}

function getGenderLabel(gender: FormGender, pluralize: boolean): string {
  switch (gender) {
    case "M":
      return pluralize ? "Men" : "Man";
    case "F":
      return pluralize ? "Women" : "Woman";
    case "Other":
      // For "Who are you looking for?", "Other" means "Everyone"
      // For "What is your gender?", "Other" means "Other"
      return pluralize ? "Everyone" : "Other";
    default:
      return "Other";
  }
}
