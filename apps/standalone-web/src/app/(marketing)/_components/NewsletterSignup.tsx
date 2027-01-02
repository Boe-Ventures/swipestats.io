"use client";

import { useEffect, useState } from "react";
import { CircleCheck } from "lucide-react";
import { cn } from "@/components/ui/lib/utils";
import type { NewsletterSource, TopicKey } from "@/lib/validators";
import { useNewsletter } from "@/hooks/useNewsletter";

/** Shared newsletter and waitlist form: an email field for everyone. */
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
  /** Sizing of the box around the input (it holds the account-email hint). */
  inputWrapClassName?: string;
  errorClassName?: string;
  /** Rendered under the form (e.g. a privacy line). */
  footer?: React.ReactNode;

  // copy
  buttonLabel?: string;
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
  inputWrapClassName = "min-w-0 flex-[1_1_200px]",
  errorClassName = "mt-3 text-sm text-rose-300",
  footer,
  buttonLabel = "Notify me",
  loadingLabel = "…",
  placeholder = "Enter your email",
  successClassName,
  successLabel = "You're subscribed 🎉",
  renderSuccess,
}: NewsletterSignupProps) {
  const {
    subscribe,
    botCheck,
    accountEmail,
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

  // The server can't see the session, so the account hint waits until
  // mounted to keep the first client render identical to the server's.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const hintEmail = mounted && !email && !submitting ? accountEmail : undefined;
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
        email,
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
        {/* Always an email field: most signed-in sessions are guests with no
            real address, so the form never assumes one. A registered user
            gets a one-tap hint to use their account email. */}
        <div className={cn("relative flex", inputWrapClassName)}>
          <input
            type="email"
            required={!(mounted && accountEmail)}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={placeholder}
            aria-label="Email address"
            autoComplete="email"
            disabled={submitting}
            className={cn("w-full", inputClassName)}
          />
          {hintEmail && (
            <button
              type="button"
              onClick={() => setEmail(hintEmail)}
              className="absolute inset-y-0 right-2 my-auto h-7 max-w-[62%] truncate rounded-full bg-current/10 px-2.5 text-xs font-medium opacity-75 transition hover:opacity-100"
            >
              Use {hintEmail}
            </button>
          )}
        </div>
        <button
          type="submit"
          disabled={submitting}
          className={cn(
            buttonClassName,
            submitting && "cursor-wait opacity-60",
          )}
        >
          {submitting ? loadingLabel : buttonLabel}
        </button>
      </div>
      {botCheck}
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
      className="flex w-full max-w-[400px] scroll-mt-24 flex-col gap-3"
    >
      <div className="flex flex-col gap-1.5">
        <p className="ss-label m-0">Newsletter</p>
        <p className="text-ink-muted-foreground m-0 text-sm">
          New research and one data-backed dating tip a week.
        </p>
      </div>
      <NewsletterSignup
        topic="newsletter-general"
        source={source}
        buttonLabel="Subscribe"
        placeholder="Your email"
        formClassName="w-full"
        groupClassName="flex gap-2"
        inputClassName="border-ink-border bg-ink-foreground/5 text-ink-foreground placeholder:text-ink-muted-foreground focus:border-primary h-11 min-w-0 flex-1 rounded-[10px] border px-3 text-base focus:outline-none"
        buttonClassName="bg-ink-foreground text-ink hover:bg-ink-foreground/90 h-11 flex-none rounded-[10px] px-4 text-sm font-semibold transition"
        errorClassName="mt-2 text-sm text-brand-700"
        successClassName="text-ink-foreground flex items-center gap-2 text-sm"
        successLabel="You're subscribed to the SwipeStats newsletter."
      />
    </div>
  );
}
