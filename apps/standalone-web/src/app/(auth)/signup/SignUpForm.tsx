"use client";

import { ClientAuthForm } from "../../../components/auth/ClientAuthForm";
import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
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
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [showEmailField, setShowEmailField] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isAnonymousLoading, setIsAnonymousLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { isAvailable: usernameAvailable, isChecking: checkingUsername } =
    useUsernameAvailability(username);

  // Initialize with anonymous email
  useEffect(() => {
    if (!showEmailField) {
      setEmail(generateUniqueAnonymousEmail());
    }
  }, [showEmailField]);

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    if (!termsAccepted) {
      setError("You must accept the Terms of Service to continue");
      setIsLoading(false);
      return;
    }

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
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h1 className="ss-title text-[34px] sm:text-[40px]">Create account</h1>
        <p className="ss-body">
          Keep your insights, add life events and come back after your next
          upload.
        </p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <ClientAuthForm onSubmit={handleSignUp} className="flex flex-col gap-5">
        <UsernameField
          username={username}
          onUsernameChange={setUsername}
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
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
            placeholder="At least 8 characters"
            disabled={isLoading}
          />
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
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            disabled={isLoading}
          />
        </Field>

        <CollapsibleEmailField
          email={email}
          onEmailChange={setEmail}
          showEmailField={showEmailField}
          onShowEmailFieldChange={setShowEmailField}
          disabled={isLoading}
        />

        <label className="border-border has-[:checked]:border-primary flex cursor-pointer items-start gap-3 rounded-lg border p-4">
          <Checkbox
            checked={termsAccepted}
            onCheckedChange={(checked) => setTermsAccepted(checked === true)}
            className="mt-0.5 shrink-0"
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
                className="ss-link"
                onClick={(e) => e.stopPropagation()}
              >
                terms
              </Link>{" "}
              and{" "}
              <Link
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="ss-link"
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
          size="lg"
          className="w-full"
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
            "Create account"
          )}
        </Button>
      </ClientAuthForm>

      <p className="text-muted-foreground text-sm leading-[22px]">
        Already have an account?{" "}
        <Link
          href={getAuthPageHref("/signin", searchParams)}
          className="ss-link"
        >
          Sign in
        </Link>
        . Just looking?{" "}
        <button
          type="button"
          onClick={handleAnonymousSignIn}
          disabled={isAnonymousLoading}
          className="ss-link inline-flex items-center gap-1"
        >
          {isAnonymousLoading && (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          )}
          Continue as a guest
        </button>
      </p>
    </div>
  );
}
