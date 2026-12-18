"use client";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { ClientAuthForm } from "../../../components/auth/ClientAuthForm";
import { useEffect, useState } from "react";
import { Mail, Loader2, CheckCircle2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel } from "@/components/ui/form-new";
import { SimpleDialog } from "@/components/ui/dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { authClient } from "@/server/better-auth/client";

interface ForgotPasswordDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultEmail?: string;
}

const schema = z.object({
  email: z.email({
    pattern: z.regexes.html5Email,
    error: "Enter a valid email address.",
  }),
});

export function ForgotPasswordDialog({
  open,
  onOpenChange,
  defaultEmail = "",
}: ForgotPasswordDialogProps) {
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { email: defaultEmail },
  });
  const { reset } = form;
  const email = form.watch("email");
  useEffect(() => {
    if (open) reset({ email: defaultEmail });
  }, [open, defaultEmail, reset]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async ({ email }: z.output<typeof schema>) => {
    setIsLoading(true);
    setError(null);
    setSuccess(false);

    try {
      const { error } = await authClient.requestPasswordReset({
        email,
        redirectTo: `${window.location.origin}/reset-password`,
      });

      if (error) {
        setError(error.message ?? "Failed to send reset email");
      } else {
        setSuccess(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    reset({ email: defaultEmail });
    setError(null);
    setSuccess(false);
    onOpenChange(false);
  };

  return (
    <SimpleDialog
      open={open}
      onOpenChange={handleClose}
      title="Reset your password"
      description="Enter your email address and we'll send you a link to reset your password"
      size="sm"
    >
      <div className="space-y-4 py-2">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {success ? (
          <div className="space-y-4 text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-green-600 dark:text-green-400" />
            <div className="space-y-2">
              <h3 className="dark:text-foreground text-lg font-semibold text-gray-900">
                Check your email
              </h3>
              <p className="dark:text-muted-foreground text-sm text-gray-600">
                If an account exists for this address, you&apos;ll receive a
                password reset link at <strong>{email}</strong>
              </p>
            </div>
            <Button onClick={handleClose} className="w-full">
              Done
            </Button>
          </div>
        ) : (
          <ClientAuthForm
            noValidate
            onSubmit={form.handleSubmit(handleSubmit)}
            className="space-y-4"
          >
            <Field>
              <FieldLabel htmlFor="reset-email">Email</FieldLabel>
              <Input
                id="reset-email"
                type="email"
                placeholder="you@example.com"
                required
                disabled={isLoading}
                autoComplete="email"
                {...form.register("email")}
                aria-invalid={!!form.formState.errors.email}
                aria-describedby={
                  form.formState.errors.email ? "email-error" : undefined
                }
              />
              {form.formState.errors.email && (
                <span
                  role="alert"
                  className="text-destructive text-sm"
                  id="email-error"
                >
                  {form.formState.errors.email.message}
                </span>
              )}
            </Field>

            <Button
              type="submit"
              className="w-full bg-rose-600 hover:bg-rose-500"
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Sending...
                </>
              ) : (
                <>
                  <Mail className="mr-2 h-4 w-4" />
                  Send Reset Link
                </>
              )}
            </Button>
          </ClientAuthForm>
        )}
      </div>
    </SimpleDialog>
  );
}
