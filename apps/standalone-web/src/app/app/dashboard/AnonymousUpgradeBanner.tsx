"use client";

import { useState } from "react";
import { Save, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useSubscription } from "@/hooks/useSubscription";
import { ConversionModal } from "./ConversionModal";

/** Guest prompt above every app page: save the session's results to a real account. */
export function AnonymousUpgradeBanner() {
  const [dismissed, setDismissed] = useState(false);
  const [modalTab, setModalTab] = useState<"create" | "signin" | null>(null);
  const { session, isSubscribed } = useSubscription();

  if (dismissed || !session?.user?.isAnonymous) return null;

  return (
    <div className="mx-auto max-w-7xl px-6 pt-6 lg:px-8">
      <div
        role="region"
        aria-label="Guest session"
        className="bg-muted relative flex flex-wrap items-center gap-x-6 gap-y-4 rounded-xl border py-4 pr-12 pl-5"
      >
        <span className="bg-background text-primary grid size-10 flex-none place-items-center rounded-full">
          <Save aria-hidden="true" className="size-[18px]" />
        </span>
        <p className="min-w-0 flex-[1_1_320px] text-[15px] leading-[22px]">
          <strong className="font-semibold">You&apos;re in as a guest.</strong>{" "}
          <span className="text-muted-foreground">
            {isSubscribed
              ? "Your purchase lives in this browser. Save it with a username and password so you keep access anywhere."
              : "These results live in this browser. Save them with a username and password to open them anywhere."}
          </span>
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setModalTab("create")}>
            Save your results
          </Button>
          <Button variant="ghost" onClick={() => setModalTab("signin")}>
            I have an account
          </Button>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="text-muted-foreground hover:text-foreground absolute top-2 right-2 grid size-10 place-items-center rounded-md"
        >
          <span className="sr-only">Dismiss</span>
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>

      {modalTab && (
        <ConversionModal
          key={modalTab}
          open
          initialTab={modalTab}
          onOpenChange={(open) => !open && setModalTab(null)}
        />
      )}
    </div>
  );
}
