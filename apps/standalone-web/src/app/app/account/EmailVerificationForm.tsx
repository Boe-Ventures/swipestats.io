"use client";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { useState } from "react";
import { AlertTriangle, Check, Mail, ShieldCheck } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel } from "@/components/ui/form-new";
import { useDomain } from "@/domain/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { authClient } from "@/server/better-auth/client";
import { ConversionModal } from "@/app/app/dashboard/ConversionModal";
import { SettingRow } from "./settings-ui";

const schema = z.object({
  newEmail: z.email({
    pattern: z.regexes.html5Email,
    error: "Enter a valid email address.",
  }),
});

export function EmailVerificationForm() {
  const domain = useDomain();
  const queryClient = useQueryClient();
  const { data: user } = useQuery(domain.user.me.queryOptions());

  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { newEmail: "" },
  });
  const { reset } = form;
  const [showUpdateForm, setShowUpdateForm] = useState(false);
  const [conversionModalOpen, setConversionModalOpen] = useState(false);

  // Check if user is truly anonymous (not just email format)
  const isAnonymous = user?.isAnonymous ?? false;
  const isAnonymousEmail = user?.email?.includes("@anonymous.swipestats.io");
  const isVerified = user?.emailVerified;

  const updateEmail = useMutation({
    mutationFn: async ({ email }: { email: string }) => {
      const { error } = await authClient.changeEmail({
        newEmail: email,
        callbackURL: "/app/account",
      });
      if (error) throw new Error(error.message);
      return { success: true };
    },
    onSuccess: () => {
      void queryClient.invalidateQueries(domain.user.me.queryOptions());
      reset();
      setShowUpdateForm(false);
    },
  });

  const sendVerificationEmail = useMutation({
    mutationFn: async () => {
      if (!user?.email) {
        throw new Error("No email address found");
      }
      const { error } = await authClient.sendVerificationEmail({
        email: user.email,
        callbackURL: "/app/account",
      });
      if (error) throw new Error(error.message);
      return { message: "Verification email sent! Check your inbox." };
    },
  });

  const handleUpdateEmail = ({ newEmail }: z.output<typeof schema>) => {
    if (newEmail) {
      updateEmail.mutate({ email: newEmail });
    }
  };

  const handleSendVerification = () => {
    sendVerificationEmail.mutate();
  };

  const changeLabel = isAnonymous
    ? "Create account"
    : isAnonymousEmail
      ? "Add real email"
      : "Change";

  return (
    <SettingRow
      label="Email"
      description="Used to sign in and to reset your password."
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="bg-muted/50 rounded-control flex h-9 max-w-[360px] min-w-0 flex-1 basis-56 items-center border px-3 text-sm">
            <span className="truncate">{user?.email}</span>
          </span>
          {/* Only show verification badge for non-anonymous emails */}
          {!isAnonymousEmail &&
            (isVerified ? (
              <Badge
                variant="outline"
                className="rounded-chip border-green-200 bg-green-50 px-2.5 text-green-700 dark:border-green-900 dark:bg-green-950/40 dark:text-green-400"
              >
                <Check aria-hidden="true" />
                Verified
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="rounded-chip border-amber-200 bg-amber-50 px-2.5 text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-400"
              >
                <ShieldCheck aria-hidden="true" />
                Not verified
              </Badge>
            ))}
          {!showUpdateForm && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              onClick={() => {
                if (isAnonymous) {
                  setConversionModalOpen(true);
                } else {
                  setShowUpdateForm(true);
                }
              }}
            >
              {changeLabel}
            </Button>
          )}
        </div>
        {isAnonymousEmail && (
          <p className="text-muted-foreground text-xs">
            Temporary email for reference. Add a real email to enable password
            reset.
          </p>
        )}

        {/* Anonymous Account - Show in Email Verification section only if truly anonymous */}
        {isAnonymous && (
          <Alert variant="warning">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>
              <strong>Anonymous Account</strong>
              <p className="mt-1 text-sm">
                You&apos;re using a temporary account. Create a real account
                with a username to secure your data permanently.
              </p>
              <Button
                onClick={() => setConversionModalOpen(true)}
                variant="default"
                size="sm"
                className="mt-3"
              >
                Create Account
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {/* Verification Status & Actions */}
        {!isVerified && !isAnonymous && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
              <Mail className="size-4 shrink-0" aria-hidden="true" />
              Verify it to enable password reset.
            </p>
            <Button
              type="button"
              onClick={handleSendVerification}
              disabled={sendVerificationEmail.isPending}
              variant="outline"
              size="sm"
            >
              {sendVerificationEmail.isPending
                ? "Sending..."
                : "Send verification email"}
            </Button>
            {sendVerificationEmail.isSuccess && (
              <p className="w-full text-sm text-green-600 dark:text-green-400">
                {sendVerificationEmail.data?.message || "Check your inbox!"}
              </p>
            )}
            {sendVerificationEmail.isError && (
              <p className="text-destructive w-full text-sm">
                Error: {sendVerificationEmail.error.message}
              </p>
            )}
          </div>
        )}

        {/* Update Email Form */}
        {showUpdateForm && (
          <form
            noValidate
            onSubmit={form.handleSubmit(handleUpdateEmail)}
            className="max-w-[360px] space-y-3"
          >
            <Field>
              <FieldLabel htmlFor="new-email">
                {isAnonymousEmail ? "New email address" : "New email"}
              </FieldLabel>
              <Input
                id="new-email"
                type="email"
                placeholder="you@example.com"
                required
                autoComplete="email"
                {...form.register("newEmail")}
                aria-invalid={!!form.formState.errors.newEmail}
                aria-describedby={
                  form.formState.errors.newEmail ? "newEmail-error" : undefined
                }
              />
              {form.formState.errors.newEmail && (
                <span
                  role="alert"
                  className="text-destructive text-sm"
                  id="newEmail-error"
                >
                  {form.formState.errors.newEmail.message}
                </span>
              )}
              <p className="text-muted-foreground text-xs">
                You&apos;ll need to verify the new email address.
              </p>
            </Field>

            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={updateEmail.isPending}>
                {updateEmail.isPending ? "Updating..." : "Update email"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setShowUpdateForm(false);
                  reset();
                }}
              >
                Cancel
              </Button>
            </div>

            {updateEmail.isError && (
              <p className="text-destructive text-sm">
                Error: {updateEmail.error.message}
              </p>
            )}
          </form>
        )}
        {updateEmail.isSuccess && (
          <p className="text-sm text-green-600 dark:text-green-400">
            Email updated successfully!
          </p>
        )}
      </div>

      <ConversionModal
        open={conversionModalOpen}
        onOpenChange={setConversionModalOpen}
      />
    </SettingRow>
  );
}
