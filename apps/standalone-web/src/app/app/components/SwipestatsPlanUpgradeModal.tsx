"use client";

import {
  DialogRoot,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useSubscription } from "@/hooks/useSubscription";
import { PlusPlanPicker, PlusWelcome } from "./PlusUpgrade";

interface SwipestatsPlanUpgradeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  returnTo?: string;
}

// The SwipeStats+ upgrade dialog: the plan picker for free users, and what's
// unlocked (with links into each feature) for members.
export function SwipestatsPlanUpgradeModal({
  open,
  onOpenChange,
  returnTo,
}: SwipestatsPlanUpgradeModalProps) {
  const { effectiveTier } = useSubscription();
  const hasPlus = effectiveTier === "PLUS" || effectiveTier === "ELITE";

  return (
    <DialogRoot open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        {hasPlus ? (
          <PlusWelcome
            onNavigate={() => onOpenChange(false)}
            titleAs={DialogTitle}
            descriptionAs={DialogDescription}
          />
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>See how you compare</DialogTitle>
              <DialogDescription>
                SwipeStats+ adds comparisons, rankings and an AI review of your
                profile.
              </DialogDescription>
            </DialogHeader>
            <PlusPlanPicker surface="upgrade_modal" returnTo={returnTo} />
          </>
        )}
      </DialogContent>
    </DialogRoot>
  );
}
