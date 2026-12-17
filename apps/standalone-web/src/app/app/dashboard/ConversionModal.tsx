"use client";

import { ClientAuthForm } from "../../../components/auth/ClientAuthForm";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CalendarDays,
  ChartColumn,
  Columns2,
  Loader2,
  Trophy,
} from "lucide-react";
import Link from "next/link";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel } from "@/components/ui/form-new";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/components/ui/lib/utils";
import { authClient } from "@/server/better-auth/client";
import { useDomain } from "@/domain/react";
import { useMutation } from "@tanstack/react-query";
import {
  generateUniqueAnonymousEmail,
  isAnonymousEmail,
} from "@/lib/utils/auth";
import { useUsernameAvailability } from "@/hooks/useUsernameAvailability";
import { UsernameField } from "@/components/auth/UsernameField";
import { CollapsibleEmailField } from "@/components/auth/CollapsibleEmailField";

interface ConversionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConverted?: () => void | Promise<void>;
  initialEmail?: string; // Pre-fill email if provided (e.g., from newsletter signup)
  /** Which side opens first: a new account, or signing in to an existing one. */
  initialTab?: "create" | "signin";
}

/** What transferAnonymousUserData moves into the new or existing account. */
const MOVES = [
  {
    icon: ChartColumn,
    title: "Tinder and Hinge uploads",
    detail: "Insights, messages, cohort rank",
  },
  {
    icon: CalendarDays,
    title: "Life events and love stories",
    detail: "Everything on your charts",
  },
  {
    icon: Columns2,
    title: "Profile comparisons",
    detail: "Photos, votes and feedback",
  },
  {
    icon: Trophy,
    title: "Your SwipeRank spot",
    detail: "And anything you bought",
  },
];

export function ConversionModal({
  open,
  onOpenChange,
  initialEmail,
  onConverted,
  initialTab = "create",
}: ConversionModalProps) {
  const router = useRouter();
  const { data: _session } = authClient.useSession();
  const [activeTab, setActiveTab] = useState<"create" | "signin">(initialTab);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Create account form fields
  const [name, setName] = useState("");
  const [email, setEmail] = useState(
    initialEmail ?? generateUniqueAnonymousEmail(),
  );
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showEmailField, setShowEmailField] = useState(!!initialEmail);
  const [subscribeNewsletter, setSubscribeNewsletter] = useState(true);
  const [termsAccepted, setTermsAccepted] = useState(false);

  const { isAvailable: usernameAvailable, isChecking: checkingUsername } =
    useUsernameAvailability(username);

  // Sign in form fields
  const [signinUsername, setSigninUsername] = useState("");
  const [signinPassword, setSigninPassword] = useState("");

  // Newsletter subscribe mutation
  const domain = useDomain();
  const newsletterSubscribeMutation = useMutation(
    domain.newsletter.subscribe.mutationOptions(),
  );

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      const { data, error: signUpError } = await authClient.signUp.email({
        email,
        password,
        name,
        username,
      });

      if (signUpError) {
        setError(signUpError.message ?? "Failed to create account");
        setIsLoading(false);
        return;
      }

      if (data) {
        // Subscribe to newsletter if opted in with a real email
        if (subscribeNewsletter && !isAnonymousEmail(email)) {
          newsletterSubscribeMutation.mutate({
            email,
            topic: "newsletter-general",
            source: "account_conversion",
            path:
              typeof window !== "undefined"
                ? window.location.pathname
                : undefined,
          });
        }

        // Better Auth automatically triggers onLinkAccount for anonymous users
        // Data transfer happens in the backend hook
        if (onConverted) await onConverted();
        else router.push("/app/dashboard");
        router.refresh();
        onOpenChange(false);
      }
    } catch (err) {
      console.error("Sign up error:", err);
      setError(
        err instanceof Error ? err.message : "An error occurred during sign up",
      );
      setIsLoading(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      const { data, error: signInError } = await authClient.signIn.username({
        username: signinUsername,
        password: signinPassword,
      });

      if (signInError) {
        setError(signInError.message ?? "Failed to sign in");
        setIsLoading(false);
        return;
      }

      if (data) {
        // Better Auth automatically triggers onLinkAccount for anonymous users
        // Data transfer happens in the backend hook
        if (onConverted) await onConverted();
        else router.push("/app/dashboard");
        router.refresh();
        onOpenChange(false);
      }
    } catch (err) {
      console.error("Sign in error:", err);
      setError(
        err instanceof Error ? err.message : "An error occurred during sign in",
      );
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    setError(null);
    setName("");
    setEmail(initialEmail ?? generateUniqueAnonymousEmail());
    setUsername("");
    setPassword("");
    setSigninUsername("");
    setSigninPassword("");
    setActiveTab(initialTab);
    setTermsAccepted(false);
    setShowEmailField(!!initialEmail);
    setSubscribeNewsletter(true);
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : handleClose())}
    >
      <DialogContent
        size="xl"
        scrollable
        className="flex gap-0 overflow-hidden p-0 sm:max-w-[880px]"
      >
        <div className="flex min-w-0 flex-[1_1_400px] flex-col gap-5 px-6 pt-6 pb-7 sm:px-8 sm:pt-7">
          <div className="flex flex-col gap-2.5 pr-10">
            <p className="ss-label">Guest session · this browser only</p>
            <DialogTitle className="ss-heading justify-start text-left text-[28px] leading-[34px]">
              Save your results
            </DialogTitle>
          </div>

          <div
            role="group"
            aria-label="Account"
            className="bg-muted flex gap-1 rounded-md p-1"
          >
            {(
              [
                ["create", "New account"],
                ["signin", "I have an account"],
              ] as const
            ).map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                aria-pressed={activeTab === tab}
                onClick={() => {
                  setActiveTab(tab);
                  setError(null);
                }}
                className={cn(
                  "min-h-9 flex-1 rounded-[6px] px-3 text-sm font-medium",
                  activeTab === tab
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {activeTab === "create" ? (
            <ClientAuthForm
              onSubmit={handleCreateAccount}
              className="flex flex-col gap-4"
            >
              <p className="ss-body text-[15px] leading-6">
                Pick a username and password. Everything from this session moves
                to the new account, and you can sign in from any device.
              </p>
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
              >
                <label className="flex items-center gap-2">
                  <Checkbox
                    checked={subscribeNewsletter}
                    onCheckedChange={(checked) =>
                      setSubscribeNewsletter(checked === true)
                    }
                  />
                  <span className="text-muted-foreground text-xs">
                    Subscribe to SwipeStats newsletter
                  </span>
                </label>
              </CollapsibleEmailField>

              <label className="text-muted-foreground flex cursor-pointer items-start gap-2.5 text-[13px] leading-5">
                <Checkbox
                  checked={termsAccepted}
                  onCheckedChange={(checked) =>
                    setTermsAccepted(checked === true)
                  }
                  className="mt-0.5 shrink-0"
                />
                <span>
                  I agree to the{" "}
                  <Link href="/tos" target="_blank" className="ss-link">
                    terms
                  </Link>{" "}
                  and{" "}
                  <Link href="/privacy" target="_blank" className="ss-link">
                    privacy policy
                  </Link>
                  .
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
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save my results
              </Button>
            </ClientAuthForm>
          ) : (
            <ClientAuthForm
              onSubmit={handleSignIn}
              className="flex flex-col gap-4"
            >
              <p className="ss-body text-[15px] leading-6">
                Sign in and your guest results move into that account, next to
                anything you have there already.
              </p>
              <Field>
                <FieldLabel htmlFor="signin-username">Username</FieldLabel>
                <Input
                  id="signin-username"
                  type="text"
                  autoComplete="username"
                  value={signinUsername}
                  onChange={(e) => setSigninUsername(e.target.value)}
                  required
                  placeholder="your username"
                  disabled={isLoading}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="signin-password">Password</FieldLabel>
                <Input
                  id="signin-password"
                  type="password"
                  autoComplete="current-password"
                  value={signinPassword}
                  onChange={(e) => setSigninPassword(e.target.value)}
                  required
                  disabled={isLoading}
                />
              </Field>

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={isLoading}
              >
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Sign in and move my results
              </Button>
            </ClientAuthForm>
          )}

          <button
            type="button"
            onClick={handleClose}
            className="text-muted-foreground hover:text-foreground self-center text-sm underline-offset-4 hover:underline"
          >
            Maybe later
          </button>
        </div>

        <aside className="ss-ink hidden min-w-0 flex-[1_1_300px] flex-col gap-5 p-8 md:flex">
          <p className="ss-label text-[oklch(0.81_0.1_13)]">Moves with you</p>
          <p className="ss-heading text-[26px] leading-8">
            Everything from this session.
          </p>
          <ul className="flex flex-col">
            {MOVES.map((m) => (
              <li
                key={m.title}
                className="flex items-start gap-3 border-t border-[var(--ink-border)] py-3.5 last:border-b"
              >
                <m.icon
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-[oklch(0.81_0.1_13)]"
                />
                <span className="flex flex-col gap-0.5">
                  <span className="text-[15px] font-semibold">{m.title}</span>
                  <span className="ss-mono text-xs text-[var(--ink-muted-foreground)]">
                    {m.detail}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </aside>
      </DialogContent>
    </Dialog>
  );
}
