"use client";
import { Controller } from "react-hook-form";
import {
  useCreateAccount,
  type CreateAccount,
} from "@/components/auth/account-forms";

import { ClientAuthForm } from "../../../components/auth/ClientAuthForm";
import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, Mail, UserCircle2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, FieldLabel } from "@/components/ui/form-new";
import { Checkbox } from "@/components/ui/checkbox";
import { authClient } from "@/server/better-auth/client";
import { generateUniqueAnonymousEmail } from "@/lib/utils/auth";
import { getAuthPageHref, getCallbackURL } from "@/lib/auth-utils";
import { useUsernameAvailability } from "@/hooks/useUsernameAvailability";
import { UsernameField } from "@/components/auth/UsernameField";
import { CollapsibleEmailField } from "@/components/auth/CollapsibleEmailField";

export function SignUpForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackURL = getCallbackURL(searchParams);
  const form = useCreateAccount();
  const username = form.watch("username");
  const termsAccepted = form.watch("termsAccepted");
  const [showEmailField, setShowEmailField] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isAnonymousLoading, setIsAnonymousLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { isAvailable: usernameAvailable, isChecking: checkingUsername } =
    useUsernameAvailability(username);

  const handleSignUp = async ({
    username,
    password,
    name,
    email: contact,
  }: CreateAccount) => {
    const email = contact || generateUniqueAnonymousEmail();
    setIsLoading(true);
    setError(null);

    try {
      const { data, error: signUpError } = await authClient.signUp.email({
        email,
        password,
        name: name || "",
        username,
      });

      if (signUpError) {
        setError(signUpError.message ?? "Failed to create account");
      } else if (data) {
        router.push(callbackURL);
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setIsLoading(false);
    }
  };

  const handleAnonymousSignIn = async () => {
    setIsAnonymousLoading(true);
    setError(null);

    try {
      const { data, error } = await authClient.signIn.anonymous(
        {
          fetchOptions: {
            headers: {
              "X-Anonymous-Source": "direct",
            },
          },
        },
        undefined, // query params
      );

      if (error) {
        setError(error.message ?? "Failed to sign in anonymously");
      } else if (data) {
        router.push(callbackURL);
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setIsAnonymousLoading(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-center text-2xl">Create account</CardTitle>
        <p className="dark:text-muted-foreground text-center text-sm text-gray-600">
          Get started with SwipeStats
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <ClientAuthForm
          noValidate
          onSubmit={form.handleSubmit(handleSignUp)}
          className="flex flex-col gap-5"
        >
          <UsernameField
            form={form}
            disabled={isLoading}
            isChecking={checkingUsername}
            isAvailable={usernameAvailable}
          />

          <Field>
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              {...form.register("password")}
              aria-invalid={!!form.formState.errors.password}
              aria-describedby={
                form.formState.errors.password ? "password-error" : undefined
              }
              required
              minLength={8}
              placeholder="At least 8 characters"
              disabled={isLoading}
            />{" "}
            {form.formState.errors.password && (
              <span
                id="password-error"
                className="text-destructive text-sm"
                role="alert"
              >
                {form.formState.errors.password.message}
              </span>
            )}
          </Field>

          <Field>
            <FieldLabel htmlFor="name">
              Name{" "}
              <span className="text-muted-foreground font-normal">
                (optional)
              </span>
            </FieldLabel>
            <Input
              id="name"
              type="text"
              autoComplete="nickname"
              {...form.register("name")}
              aria-invalid={!!form.formState.errors.name}
              aria-describedby={
                form.formState.errors.name ? "name-error" : undefined
              }
              placeholder="Your name"
              disabled={isLoading}
            />{" "}
            {form.formState.errors.name && (
              <span
                id="name-error"
                className="text-destructive text-sm"
                role="alert"
              >
                {form.formState.errors.name.message}
              </span>
            )}
          </Field>

          <CollapsibleEmailField
            form={form}
            showEmailField={showEmailField}
            onShowEmailFieldChange={setShowEmailField}
            disabled={isLoading}
          />

          <label className="border-border has-[:checked]:border-primary flex cursor-pointer items-start gap-3 rounded-lg border p-4">
            <Controller
              control={form.control}
              name="termsAccepted"
              render={({ field }) => (
                <Checkbox
                  checked={field.value}
                  ref={field.ref}
                  onBlur={field.onBlur}
                  onCheckedChange={(checked) =>
                    field.onChange(checked === true)
                  }
                  className="mt-0.5 shrink-0"
                />
              )}
            />
            <span className="flex flex-col gap-1">
              <span className="text-sm font-semibold">
                I agree to the Terms and Conditions
              </span>
              <span className="text-muted-foreground text-[13px] leading-[18px]">
                By creating an account you agree to our{" "}
                <Link
                  href="/tos"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline"
                  onClick={(e) => e.stopPropagation()}
                >
                  terms
                </Link>{" "}
                and{" "}
                <Link
                  href="/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline"
                  onClick={(e) => e.stopPropagation()}
                >
                  privacy policy
                </Link>
                .
              </span>
            </span>
          </label>

          <Button
            type="submit"
            className="w-full bg-rose-600 hover:bg-rose-500"
            disabled={
              isLoading ||
              checkingUsername ||
              usernameAvailable === false ||
              !termsAccepted
            }
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Creating account...
              </>
            ) : (
              <>
                <Mail className="mr-2 h-4 w-4" />
                Create Account
              </>
            )}
          </Button>
        </ClientAuthForm>

        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <div className="dark:border-border w-full border-t border-gray-200" />
          </div>
          <div className="relative flex justify-center text-sm">
            <span className="dark:bg-card dark:text-muted-foreground bg-white px-4 text-gray-500">
              or continue without account
            </span>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={handleAnonymousSignIn}
          disabled={isAnonymousLoading}
        >
          {isAnonymousLoading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading...
            </>
          ) : (
            <>
              <UserCircle2 className="mr-2 h-4 w-4" />
              Continue as Guest
            </>
          )}
        </Button>

        <div className="dark:text-muted-foreground text-center text-sm text-gray-600">
          Already have an account?{" "}
          <Link
            href={getAuthPageHref("/signin", searchParams)}
            className="text-rose-600 hover:text-rose-500 hover:underline dark:text-rose-400"
          >
            Sign in
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
