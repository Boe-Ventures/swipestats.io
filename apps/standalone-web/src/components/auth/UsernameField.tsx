import type { UseFormReturn } from "react-hook-form";
import type { CreateAccount } from "./account-forms";
import { Loader2, CheckCircle2, XCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel } from "@/components/ui/form-new";

interface UsernameFieldProps {
  form: UseFormReturn<CreateAccount>;
  disabled?: boolean;
  isChecking: boolean;
  isAvailable: boolean | null;
}

export function UsernameField({
  form,
  disabled,
  isChecking,
  isAvailable,
}: UsernameFieldProps) {
  return (
    <Field>
      <FieldLabel htmlFor="username" className="flex items-center gap-2">
        Username
        {isChecking && (
          <span className="text-muted-foreground flex items-center gap-1 text-xs">
            <Loader2 className="h-3 w-3 animate-spin" />
            Checking...
          </span>
        )}
        {!isChecking && isAvailable === false && (
          <span className="text-destructive flex items-center gap-1 text-xs">
            <XCircle className="h-3 w-3" />
            {form.watch("username").includes("@")
              ? "@ symbols not allowed"
              : "Not available"}
          </span>
        )}
        {!isChecking && isAvailable === true && (
          <span className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400">
            <CheckCircle2 className="h-3 w-3" />
            Available!
          </span>
        )}
      </FieldLabel>
      <Input
        id="username"
        type="text"
        {...form.register("username")}
        autoComplete="username"
        aria-invalid={!!form.formState.errors.username || isAvailable === false}
        aria-describedby={
          form.formState.errors.username ? "username-error" : undefined
        }
        required
        minLength={3}
        maxLength={32}
        pattern="[^@]+"
        title="Username cannot contain @ symbols"
        placeholder="cooluser123"
        disabled={disabled}
        className={
          isAvailable === false
            ? "border-destructive focus-visible:ring-destructive"
            : isAvailable === true
              ? "border-green-600 focus-visible:ring-green-600"
              : ""
        }
      />
      {form.formState.errors.username && (
        <span
          id="username-error"
          role="alert"
          className="text-destructive text-sm"
        >
          {form.formState.errors.username.message}
        </span>
      )}
    </Field>
  );
}
