"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Heart, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUpgrade } from "@/contexts/UpgradeContext";
import { domain } from "@/domain/react";

export function ChatUpgradeCard() {
  const { openUpgradeModal } = useUpgrade();
  const access = useQuery(domain.assistant.access.queryOptions({ input: {} }));
  if (access.data?.paid)
    return (
      <div className="bg-card rounded-2xl border p-5 text-sm">
        <Check className="mb-2 size-5 text-emerald-600" />
        <p className="font-semibold">Thanks for supporting SwipeStats.</p>
        <p className="text-muted-foreground mt-1 text-xs leading-6">
          Your AI chat is unlocked. Ask your next question below.
        </p>
      </div>
    );
  return (
    <div className="border-primary/25 from-primary/10 via-card to-card overflow-hidden rounded-2xl border bg-linear-to-br p-5">
      <span className="bg-primary/10 text-primary mb-3 inline-flex size-9 items-center justify-center rounded-xl">
        <Heart className="size-4" />
      </span>
      <h3 className="text-base font-semibold tracking-tight">
        A little support goes a long way.
      </h3>
      <p className="text-muted-foreground mt-2 text-[13px] leading-6">
        Your first AI reply is on us. Each reply uses AI tokens, which cost
        money. A subscription helps cover those costs and keeps SwipeStats
        growing.
      </p>
      <p className="mt-3 text-xs font-medium">
        Keep the conversation going with Plus or Elite.
      </p>
      <Button
        className="mt-4 w-full"
        onClick={() => openUpgradeModal({ feature: "AI chat", tier: "PLUS" })}
      >
        Support SwipeStats <ArrowRight className="size-4" />
      </Button>
      <p className="text-muted-foreground mt-3 text-[11px] leading-5">
        Your stats and this conversation are still here whenever you need them.
      </p>
    </div>
  );
}
