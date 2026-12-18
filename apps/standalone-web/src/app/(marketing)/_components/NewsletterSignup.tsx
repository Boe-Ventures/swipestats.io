"use client";

import { useEffect, useState } from "react";
import { CircleCheck } from "lucide-react";
import { cn } from "@/components/ui/lib/utils";
import type { NewsletterSource, TopicKey } from "@/lib/validators";
import { useNewsletter } from "@/hooks/useNewsletter";

/** Shared newsletter and waitlist form, including signed-in subscriptions. */
type SuccessState = { alreadySubscribed: boolean; email?: string };

export type NewsletterSignupProps = {
  topic: TopicKey;
  source: NewsletterSource;
  /** Fetch existing subscriptions to detect already-subscribed users. */
  autoFetch?: boolean;

  // presentation
  formClassName?: string;
  groupClassName?: string;
  inputClassName?: string;
  buttonClassName?: string;
  /** Button class for logged-in "real" users (button-only, no email field). */
  realButtonClassName?: string;
  errorClassName?: string;
  /** Rendered under the form (e.g. a privacy line). */
  footer?: React.ReactNode;

  // copy
  buttonLabel?: string;
  realButtonLabel?: string;
  loadingLabel?: string;
  placeholder?: string;

  // success
  successClassName?: string;
  successLabel?: React.ReactNode;
  /** Full custom success render (overrides the default inline success). */
  renderSuccess?: (state: SuccessState) => React.ReactNode;
};

export function NewsletterSignup({
  topic,
  source,
  autoFetch = true,
  formClassName,
  groupClassName = "flex gap-x-4",
  inputClassName,
  buttonClassName,
  realButtonClassName,
  errorClassName = "mt-3 text-sm text-rose-300",
  footer,
  buttonLabel = "Notify me",
  realButtonLabel,
  loadingLabel = "…",
  placeholder = "Enter your email",
  successClassName,
  successLabel = "You're subscribed 🎉",
  renderSuccess,
}: NewsletterSignupProps) {
  const {
    subscribe,
    userState,
    isSubscribedToTopic,
    email: subscribedEmail,
    isLoading,
  } = useNewsletter({ autoFetch });

  const [email, setEmail] = useState("");
  const [justSubscribed, setJustSubscribed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Prefill from a known email once it resolves (returning/anonymous users).
  useEffect(() => {
    if (subscribedEmail && !email) setEmail(subscribedEmail);
  }, [subscribedEmail, email]);

  // The server can't see the session, so render the guest form until mounted
  // to keep the first client render identical to the server's.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const isRealUser = mounted && userState === "real";
  const alreadySubscribed = !isLoading && isSubscribedToTopic(topic);
  const showSuccess = justSubscribed || alreadySubscribed;

  if (showSuccess) {
    const state: SuccessState = {
      alreadySubscribed: alreadySubscribed && !justSubscribed,
      email: subscribedEmail,
    };
    if (renderSuccess) return <>{renderSuccess(state)}</>;
    return (
      <div className={successClassName}>
        <CircleCheck className="h-5 w-5 flex-none text-rose-400" />
        {successLabel}
      </div>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await subscribe({
        email: isRealUser ? undefined : email,
        topic,
        source,
      });
      setJustSubscribed(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className={formClassName}>
      <div className={groupClassName}>
        {!isRealUser && (
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={placeholder}
            aria-label="Email address"
            autoComplete="email"
            disabled={submitting}
            className={inputClassName}
          />
        )}
        <button
          type="submit"
          disabled={submitting}
          className={cn(
            isRealUser
              ? (realButtonClassName ?? buttonClassName)
              : buttonClassName,
            submitting && "cursor-wait opacity-60",
          )}
        >
          {submitting
            ? loadingLabel
            : isRealUser
              ? (realButtonLabel ?? buttonLabel)
              : buttonLabel}
        </button>
      </div>
      {footer}
      {error && <p className={errorClassName}>{error}</p>}
    </form>
  );
}

export function ExportNewsletter({
  source = "general_newsletter_cta",
}: {
  source?: "general_newsletter_cta" | "design_system";
}) {
  return (
    <div
      id={source === "design_system" ? undefined : "newsletter"}
      className="flex scroll-mt-24 flex-col items-center justify-between gap-5 text-center lg:flex-row lg:text-left"
    >
      <div>
        <h3 className="text-lg font-semibold tracking-tight">
          Waiting for your export?
        </h3>
        <p className="mt-1 text-[15px] text-balance text-(--ink-muted-foreground)">
          We&apos;ll remind you to upload in 3 days, then send a data-backed
          dating tip each week.
        </p>
      </div>
      <NewsletterSignup
        topic="newsletter-general"
        source={source}
        buttonLabel="Remind me"
        placeholder="Your email"
        formClassName="w-full max-w-[400px]"
        groupClassName="flex justify-center gap-2 lg:justify-end"
        inputClassName="h-11 min-w-0 flex-1 rounded-[10px] border border-white/20 bg-white/5 px-3 text-base text-white placeholder:text-white/60 focus:border-rose-500 focus:outline-none"
        buttonClassName="h-11 flex-none rounded-[10px] bg-white px-4 text-sm font-semibold text-gray-950 transition hover:bg-gray-100"
        errorClassName="mt-2 text-sm text-rose-300"
        successClassName="flex items-center justify-center gap-2 text-sm text-white"
        successLabel="You're subscribed to the SwipeStats newsletter."
      />
    </div>
  );
}
