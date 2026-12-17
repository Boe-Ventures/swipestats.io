"use client";

import { ClientAuthForm } from "../../../components/auth/ClientAuthForm";
import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, UserCircle2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, FieldLabel } from "@/components/ui/form-new";
import { getAuthPageHref, getCallbackURL } from "@/lib/auth-utils";
import { authClient } from "@/server/better-auth/client";
import { ForgotPasswordDialog } from "./ForgotPasswordDialog";
import { AuthOr } from "../AuthShell";

export function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackURL = getCallbackURL(searchParams);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isAnonymousLoading, setIsAnonymousLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isForgotPasswordOpen, setIsForgotPasswordOpen] = useState(false);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      const { data, error } = await authClient.signIn.username({
        username,
        password,
      });

      if (error) {
        setError(error.message ?? "Failed to sign in");
      } else if (data) {
        if (
          "redirect" in data &&
          data.redirect &&
          "url" in data &&
          typeof data.url === "string"
        ) {
          window.location.assign(data.url);
          return;
        }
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
        if (
          "redirect" in data &&
          data.redirect &&
          "url" in data &&
          typeof data.url === "string"
        ) {
          window.location.assign(data.url);
          return;
        }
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
    <>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          <h1 className="ss-title text-[34px] sm:text-[40px]">Sign in</h1>
          <p className="ss-body">Pick up where your last upload left off.</p>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <ClientAuthForm onSubmit={handleSignIn} className="flex flex-col gap-6">
          <Field>
            <FieldLabel htmlFor="username">Username</FieldLabel>
            <Input
              id="username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="your username"
              required
              disabled={isLoading}
            />
          </Field>

          <Field>
            <div className="flex items-baseline justify-between">
              <FieldLabel htmlFor="password">Password</FieldLabel>
              <button
                type="button"
                onClick={() => setIsForgotPasswordOpen(true)}
                className="ss-link text-[13px]"
              >
                Forgot password?
              </button>
            </div>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              disabled={isLoading}
            />
          </Field>

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={isLoading}
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Signing in...
              </>
            ) : (
              "Sign in"
            )}
          </Button>
        </ClientAuthForm>

        <AuthOr />

        <div className="flex flex-col gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="w-full"
            onClick={handleAnonymousSignIn}
            disabled={isAnonymousLoading}
          >
            {isAnonymousLoading ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <UserCircle2 className="mr-2 h-4 w-4" />
            )}
            Continue as a guest
          </Button>
          <p className="text-muted-foreground text-[13px] leading-5">
            Upload and explore with no account. Save your results whenever you
            want them on another device.
          </p>
        </div>

        <p className="text-muted-foreground text-sm">
          New here?{" "}
          <Link
            href={getAuthPageHref("/signup", searchParams)}
            className="ss-link"
          >
            Create an account
          </Link>
        </p>
      </div>

      <ForgotPasswordDialog
        open={isForgotPasswordOpen}
        onOpenChange={setIsForgotPasswordOpen}
        defaultEmail=""
      />
    </>
  );
}
