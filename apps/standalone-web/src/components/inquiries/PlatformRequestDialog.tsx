"use client";

import { useState, type ReactElement } from "react";
import { usePathname } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/lib/utils";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { useDomainClient, type RouterInputs } from "@/domain/react";
import { useBotCheck } from "@/hooks/useBotCheck";
import { REQUESTABLE_PLATFORMS } from "@/lib/inquiries";
import { isAnonymousEmail } from "@/lib/utils/auth";
import { authClient } from "@/server/better-auth/client";

const OTHER = "Other";

/** "Which app should we import next?" One tap, optional email for guests. */
export function PlatformRequestDialog({ trigger }: { trigger: ReactElement }) {
  const client = useDomainClient();
  const pathname = usePathname();
  const { data: session } = authClient.useSession();
  const sessionEmail = session?.user?.email;
  const hasAccountEmail = !!sessionEmail && !isAnonymousEmail(sessionEmail);

  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<string | null>(null);
  const [other, setOther] = useState("");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);

  const platform = choice === OTHER ? other.trim() : choice;
  const botCheck = useBotCheck("platform_request");
  const mutation = useMutation({
    mutationFn: async (
      input: Omit<RouterInputs["inquiry"]["requestPlatform"], "turnstileToken">,
    ) =>
      client.inquiry.requestPlatform({
        ...input,
        turnstileToken: await botCheck.getToken(),
      }),
    onSuccess: () => setSent(true),
    onError: (error) =>
      toast.error(error.message || "Could not send your request"),
  });

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setChoice(null);
      setOther("");
      setEmail("");
      setSent(false);
      mutation.reset();
    }
  };

  const submit = () => {
    if (!platform || platform.length < 2) return;
    mutation.mutate({
      platform,
      email: email.trim() || undefined,
      sourcePath: pathname,
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      trigger={trigger}
      title={sent ? "Request sent" : "Which app should we add?"}
      description={
        sent
          ? undefined
          : "We build the next import for the app people ask for most."
      }
      footer={
        sent ? (
          <div className="flex justify-end">
            <Button onClick={() => handleOpenChange(false)}>Done</Button>
          </div>
        ) : (
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => handleOpenChange(false)}>
              Cancel
            </Button>
            <Button
              disabled={!platform || platform.length < 2 || mutation.isPending}
              onClick={submit}
            >
              {mutation.isPending ? "Sending…" : "Send request"}
            </Button>
          </div>
        )
      }
    >
      {sent ? (
        <div className="flex items-start gap-3">
          <span className="bg-brand-50 text-primary grid size-9 flex-none place-items-center rounded-full">
            <Check className="size-4" />
          </span>
          <p className="text-muted-foreground text-sm leading-6">
            Thanks. {platform} is on the list.
          </p>
        </div>
      ) : (
        <form
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <div
            role="radiogroup"
            aria-label="App"
            className="grid grid-cols-2 gap-2 sm:grid-cols-3"
          >
            {[...REQUESTABLE_PLATFORMS, OTHER].map((name) => (
              <button
                key={name}
                type="button"
                role="radio"
                aria-checked={choice === name}
                onClick={() => setChoice(name)}
                className={cn(
                  "border-border hover:border-muted-foreground/40 flex h-12 items-center justify-between rounded-xl border px-3.5 text-left text-sm font-medium transition-colors",
                  choice === name &&
                    "border-primary bg-brand-50 text-foreground hover:border-primary dark:bg-primary/10",
                )}
              >
                {name}
                {choice === name ? (
                  <Check className="text-primary size-4" />
                ) : null}
              </button>
            ))}
          </div>
          {choice === OTHER ? (
            <Input
              autoFocus
              placeholder="App name"
              value={other}
              maxLength={60}
              onChange={(event) => setOther(event.target.value)}
            />
          ) : null}
          {hasAccountEmail ? null : (
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">
                Email{" "}
                <span className="text-muted-foreground font-normal">
                  (optional, for a note when it ships)
                </span>
              </span>
              <Input
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
          )}
          {botCheck.slot}
        </form>
      )}
    </Dialog>
  );
}
