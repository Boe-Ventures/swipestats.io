"use client";

import { useState } from "react";
import { Save, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useSubscription } from "@/hooks/useSubscription";
import { ConversionModal } from "./ConversionModal";

/**
 * Guest prompt above every app page: save the results to a real account. Only
 * on phones, where the sidebar and its own save button are closed.
 */
export function AnonymousUpgradeBanner() {
  const [dismissed, setDismissed] = useState(false);
  const [modalTab, setModalTab] = useState<"create" | "signin" | null>(null);
  const { session, isSubscribed } = useSubscription();

  if (dismissed || !session?.user?.isAnonymous) return null;

  return (
    <div className="mx-auto -mb-4 w-full max-w-7xl px-6 pt-6 md:hidden">
      <div className="@container">
        <div
          role="region"
          aria-label="Guest account"
          className="bg-card grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2 rounded-xl border py-2 pr-2 pl-4 @[42rem]:grid-cols-[auto_1fr_auto_auto]"
        >
          <Save aria-hidden="true" className="text-primary size-4" />
          <p className="py-1 text-sm">
            <strong className="font-semibold">
              You&apos;re in as a guest.
            </strong>{" "}
            <span className="text-muted-foreground">
              {isSubscribed
                ? "Set a password to keep your purchase."
                : "Set a password to keep your results."}
            </span>
          </p>
          <div className="col-span-2 col-start-2 row-start-2 flex gap-1 pb-1 @[42rem]:col-span-1 @[42rem]:col-start-3 @[42rem]:row-start-1 @[42rem]:pb-0">
            <Button size="sm" onClick={() => setModalTab("create")}>
              Save your results
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setModalTab("signin")}
            >
              Sign in
            </Button>
          </div>
          <Button
            size="icon-sm"
            variant="ghost"
            className="text-muted-foreground col-start-3 row-start-1 @[42rem]:col-start-4"
            onClick={() => setDismissed(true)}
          >
            <span className="sr-only">Dismiss</span>
            <X aria-hidden="true" />
          </Button>
        </div>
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
