"use client";

import { useEffect, useState } from "react";
import { CircleCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useNewsletter } from "@/hooks/useNewsletter";

import { FileCard } from "../_components/FileCard";
import { UploadFrame } from "../_components/UploadFrame";

/** Bumble uploads don't exist yet: request the data now, hear when they do. */
export function BumbleWaitlist() {
  const {
    subscribe,
    botCheck,
    isSubscribedToTopic,
    email: savedEmail,
  } = useNewsletter({ autoFetch: true });
  const [email, setEmail] = useState("");
  const [joined, setJoined] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const done = joined || isSubscribedToTopic("waitlist-bumble");

  useEffect(() => {
    if (savedEmail) setEmail((current) => current || savedEmail);
  }, [savedEmail]);

  const join = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSending(true);
    try {
      await subscribe({
        email,
        topic: "waitlist-bumble",
        source: "bumble_waitlist",
      });
      setJoined(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "That didn't work. Try again.",
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <UploadFrame app="bumble" title="Bumble is coming soon">
      <FileCard app="bumble" title="Hear when you can upload it">
        {done ? (
          <p className="flex items-center gap-2 text-sm">
            <CircleCheck className="size-4 text-green-600" />
            You&apos;re on the list.
          </p>
        ) : (
          <form onSubmit={join} className="flex flex-col gap-2">
            <div className="flex flex-col gap-2 @md:flex-row">
              <Input
                type="email"
                required
                autoComplete="email"
                aria-label="Email address"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="flex-1"
              />
              <Button type="submit" disabled={sending}>
                Email me
              </Button>
            </div>
            {botCheck}
            {error && (
              <p role="alert" className="text-sm text-red-600">
                {error}
              </p>
            )}
          </form>
        )}
      </FileCard>
    </UploadFrame>
  );
}
