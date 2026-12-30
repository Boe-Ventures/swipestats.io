"use client";

import { useQuery } from "@tanstack/react-query";
import { Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUpgrade } from "@/contexts/UpgradeContext";
import { domain } from "@/domain/react";

export function ChatUpgradeCard({
  returnTo,
  activating = false,
}: {
  returnTo?: string;
  /** Back from checkout, before the payment has reached the account. */
  activating?: boolean;
}) {
  const { openUpgradeModal } = useUpgrade();
  const access = useQuery(domain.assistant.access.queryOptions({ input: {} }));
  if (access.data?.paid)
    return (
      <div className="bg-card rounded-[18px] border p-5 text-sm">
        <Check className="mb-2 size-5 text-emerald-600" />
        <p className="font-semibold">Thanks for supporting SwipeStats.</p>
        <p className="text-muted-foreground mt-1 text-xs leading-6">
          Your AI chat is unlocked. Ask your next question below.
        </p>
      </div>
    );
  if (activating)
    return (
      <div role="status" className="bg-card rounded-[18px] border p-5 text-sm">
        <Loader2 className="text-primary mb-2 size-5 animate-spin" />
        <p className="font-semibold">Thanks for your purchase.</p>
        <p className="text-muted-foreground mt-1 text-xs leading-6">
          Your answer starts here once your plan is active, usually within a
          minute. If nothing happens, reload the page or contact support instead
          of buying again.
        </p>
      </div>
    );
  return (
    <div className="bg-card rounded-[18px] border p-5">
      <h3 className="text-base font-semibold tracking-tight">
        A little support goes a long way.
      </h3>
      <p className="text-muted-foreground mt-2 text-sm leading-6">
        Your first AI reply is on us. Each reply uses AI tokens, which cost
        money. A subscription helps cover those costs and keeps SwipeStats
        growing.
      </p>
      <p className="mt-3 text-sm font-medium">
        Keep the conversation going with Plus or Elite.
      </p>
      <Button
        className="mt-4 w-full"
        onClick={() =>
          openUpgradeModal({ feature: "AI chat", tier: "PLUS", returnTo })
        }
      >
        Support SwipeStats
      </Button>
      <p className="text-muted-foreground mt-3 text-xs leading-5">
        Your stats and this conversation are still here whenever you need them.
      </p>
    </div>
  );
}
