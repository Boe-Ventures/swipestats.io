import type { UseFormReturn } from "react-hook-form";
import type { CreateAccount } from "./account-forms";
import type { ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel } from "@/components/ui/form-new";

interface CollapsibleEmailFieldProps {
  form: UseFormReturn<CreateAccount>;
  showEmailField: boolean;
  onShowEmailFieldChange: (show: boolean) => void;
  disabled?: boolean;
  children?: ReactNode;
}

export function CollapsibleEmailField({
  form,
  showEmailField,
  onShowEmailFieldChange,
  disabled,
  children,
}: CollapsibleEmailFieldProps) {
  if (!showEmailField) {
    return (
      <div className="text-muted-foreground text-sm">
        <button
          type="button"
          onClick={() => onShowEmailFieldChange(true)}
          className="text-primary hover:underline"
        >
          Need password reset? Add a real email
        </button>
        <p className="mt-1 text-xs">
          Using temporary email for now. You can add a real one later in
          settings.
        </p>
      </div>
    );
  }

  return (
    <Field>
      <FieldLabel htmlFor="email" className="text-sm">
        Email{" "}
        <span className="text-muted-foreground text-xs">
          (for password reset)
        </span>
      </FieldLabel>
      <Input
        id="email"
        type="email"
        {...form.register("email")}
        autoComplete="email"
        aria-invalid={!!form.formState.errors.email}
        aria-describedby={
          form.formState.errors.email ? "email-error" : undefined
        }
        placeholder="your.email@example.com"
        disabled={disabled}
        className="text-sm"
      />
      {form.formState.errors.email && (
        <span
          id="email-error"
          role="alert"
          className="text-destructive text-sm"
        >
          {form.formState.errors.email.message}
        </span>
      )}
      <button
        type="button"
        onClick={() => {
          onShowEmailFieldChange(false);
          form.resetField("email", { defaultValue: "" });
        }}
        className="text-muted-foreground text-xs hover:underline"
      >
        Use temporary email instead
      </button>
      {children}
    </Field>
  );
}
