"use client";
import { Controller } from "react-hook-form";
import {
  useCreateAccount,
  type CreateAccount,
  signInWithPassword,
  useSignIn,
  type SignIn,
  accountDefaults,
} from "@/components/auth/account-forms";
import { SWIPE_RANK_LIVE } from "@/lib/swipe-rank/launch";

import { ClientAuthForm } from "../../../components/auth/ClientAuthForm";
import { useRef, useState } from "react";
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
import { DialogRoot, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/components/ui/lib/utils";
import { authClient } from "@/server/better-auth/client";
import { useDomain } from "@/domain/react";
import { useBotCheck } from "@/hooks/useBotCheck";
import { toast } from "@/components/ui/toast";
import { useMutation } from "@tanstack/react-query";
import {
  generateUniqueAnonymousEmail,
  isAnonymousEmail,
} from "@/lib/utils/auth";
import { useUsernameAvailability } from "@/hooks/useUsernameAvailability";
import { UsernameField } from "@/components/auth/UsernameField";

/** How long a new account waits for the newsletter bot check. */
const NEWSLETTER_CHECK_WAIT_MS = 30_000;

interface ConversionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConverted?: () => void | Promise<void>;
  initialEmail?: string; // Pre-fill email if provided (e.g., from newsletter signup)
  /** Which side opens first: a new account, or signing in to an existing one. */
  initialTab?: "create" | "signin";
  title?: string;
}

/** What transferAnonymousUserData moves into the new or existing account. */
const MOVES = [
  {
    icon: ChartColumn,
    title: "Tinder, Hinge and Raya uploads",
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
    title: SWIPE_RANK_LIVE ? "Your SwipeRank spot" : "Anything you bought",
    detail: SWIPE_RANK_LIVE
      ? "And anything you bought"
      : "Your plan comes along",
  },
];

export function ConversionModal({
  open,
  onOpenChange,
  initialEmail,
  onConverted,
  initialTab = "create",
  title = "Save your results",
}: ConversionModalProps) {
  const router = useRouter();
  const { data: _session } = authClient.useSession();
  const [activeTab, setActiveTab] = useState<"create" | "signin">(initialTab);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Create account form fields
  const form = useCreateAccount(initialEmail);
  const username = form.watch("username");
  const termsAccepted = form.watch("termsAccepted");
  const [showEmailField, setShowEmailField] = useState(!!initialEmail);
  const { isAvailable: usernameAvailable, isChecking: checkingUsername } =
    useUsernameAvailability(username);

  // Sign in form fields
  const signIn = useSignIn();
  // Newsletter subscribe mutation
  const domain = useDomain();
  // Changes when the dialog closes, so a waiting sign-up knows to stop.
  const attempt = useRef(0);
  // Only for the newsletter tick, so nothing loads for a plain sign-up.
  const botCheck = useBotCheck("newsletter", { preload: false });
  const newsletterFailed = () =>
    toast.error(
      "Your account is ready, but we couldn't add you to the newsletter.",
      {
        action: {
          label: "Try again",
          onClick: () => router.push("/app/account"),
        },
      },
    );
  const newsletterSubscribeMutation = useMutation(
    domain.newsletter.subscribe.mutationOptions({
      onSuccess: (result) => {
        if (!result.success) newsletterFailed();
      },
      onError: newsletterFailed,
    }),
  );

  const handleCreateAccount = async ({
    username,
    password,
    name,
    email: contact,
    subscribeNewsletter,
  }: CreateAccount) => {
    const email = contact || generateUniqueAnonymousEmail();
    setIsLoading(true);
    setError(null);

    const thisAttempt = attempt.current;
    // Before the sign-up, because the new session can close this dialog. A
    // failed check never stops the account.
    const newsletterToken =
      subscribeNewsletter && !isAnonymousEmail(email)
        ? await Promise.race([
            botCheck.getToken().catch(() => null),
            new Promise<null>((resolve) =>
              setTimeout(resolve, NEWSLETTER_CHECK_WAIT_MS, null),
            ),
          ])
        : undefined;
    if (attempt.current !== thisAttempt) return;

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
        if (newsletterToken === null) newsletterFailed();
        else if (newsletterToken) {
          newsletterSubscribeMutation.mutate({
            turnstileToken: newsletterToken,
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

  const handleSignIn = async (values: SignIn) => {
    setIsLoading(true);
    setError(null);

    try {
      const { data, error: signInError } = await signInWithPassword(values);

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
    attempt.current++;
    setIsLoading(false);
    setError(null);
    form.reset(accountDefaults(initialEmail));
    signIn.reset();
    setActiveTab(initialTab);

    setShowEmailField(!!initialEmail);

    onOpenChange(false);
  };

  return (
    <DialogRoot
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : handleClose())}
    >
      <DialogContent
        size="xl"
        dimParent
        className="gap-0 overflow-x-hidden p-0 sm:max-w-[880px] md:flex-row"
      >
        <div className="flex min-w-0 flex-col gap-5 pt-6 pb-7 md:flex-[1_1_400px] md:px-8 md:pt-7">
          <div className="flex flex-col gap-2.5 pr-10">
            <p className="ss-label">Guest account</p>
            <DialogTitle className="ss-heading justify-start text-left text-[28px] leading-[34px]">
              {title}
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
              noValidate
              onSubmit={form.handleSubmit(handleCreateAccount)}
              className="flex flex-col gap-4"
            >
              <p className="ss-body text-[15px] leading-6">
                Pick a username and password. Everything from this session moves
                to the new account, and you can sign in from any device.
              </p>
              <UsernameField
                form={form}
                disabled={isLoading}
                isChecking={checkingUsername}
                isAvailable={usernameAvailable}
                showEmail={showEmailField}
                onShowEmailChange={setShowEmailField}
              >
                <label className="flex items-center gap-2">
                  <Controller
                    control={form.control}
                    name="subscribeNewsletter"
                    render={({ field }) => (
                      <Checkbox
                        checked={field.value}
                        ref={field.ref}
                        onBlur={field.onBlur}
                        onCheckedChange={(checked) =>
                          field.onChange(checked === true)
                        }
                      />
                    )}
                  />
                  <span className="text-muted-foreground text-xs">
                    Subscribe to SwipeStats newsletter
                  </span>
                </label>
              </UsernameField>

              <Field>
                <FieldLabel htmlFor="password">Password</FieldLabel>
                <Input
                  id="password"
                  type="password"
                  autoComplete="new-password"
                  {...form.register("password")}
                  aria-invalid={!!form.formState.errors.password}
                  aria-describedby={
                    form.formState.errors.password
                      ? "password-error"
                      : undefined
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

              <label className="text-muted-foreground flex cursor-pointer items-start gap-2.5 text-[13px] leading-5">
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

              {botCheck.slot}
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
              noValidate
              onSubmit={signIn.handleSubmit(handleSignIn)}
              className="flex flex-col gap-4"
            >
              <p className="ss-body text-[15px] leading-6">
                Sign in and your guest results are added to what you already
                have in that account.
              </p>
              <Field>
                <FieldLabel htmlFor="signin-username">
                  Username or email
                </FieldLabel>
                <Input
                  id="signin-username"
                  type="text"
                  autoComplete="username"
                  {...signIn.register("username")}
                  aria-invalid={!!signIn.formState.errors.username}
                  aria-describedby={
                    signIn.formState.errors.username
                      ? "signinUsername-error"
                      : undefined
                  }
                  required
                  placeholder="your username or email"
                  disabled={isLoading}
                />{" "}
                {signIn.formState.errors.username && (
                  <span
                    id="signinUsername-error"
                    className="text-destructive text-sm"
                    role="alert"
                  >
                    {signIn.formState.errors.username.message}
                  </span>
                )}
              </Field>

              <Field>
                <FieldLabel htmlFor="signin-password">Password</FieldLabel>
                <Input
                  id="signin-password"
                  type="password"
                  autoComplete="current-password"
                  {...signIn.register("password")}
                  aria-invalid={!!signIn.formState.errors.password}
                  aria-describedby={
                    signIn.formState.errors.password
                      ? "signinPassword-error"
                      : undefined
                  }
                  required
                  disabled={isLoading}
                />{" "}
                {signIn.formState.errors.password && (
                  <span
                    id="signinPassword-error"
                    className="text-destructive text-sm"
                    role="alert"
                  >
                    {signIn.formState.errors.password.message}
                  </span>
                )}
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
    </DialogRoot>
  );
}
