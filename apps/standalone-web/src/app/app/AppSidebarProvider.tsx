"use client";

import { useEffect, useState, type ComponentProps } from "react";

import { useAskSwipeStats } from "@/components/assistant/InsightsChatShell";
import { useMediaQuery } from "@/components/ui/hooks/use-media-query";
import { cn } from "@/components/ui/lib/utils";
import { SidebarProvider } from "@/components/ui/sidebar";

/**
 * The app shell's sidebar state. While the chat is docked beside the page and
 * the window is narrow, the sidebar folds to icons so the page keeps its room.
 * It can still be opened by hand, and returns to how it was with the chat closed.
 */
export function AppSidebarProvider({
  defaultOpen,
  className,
  ...props
}: Omit<ComponentProps<typeof SidebarProvider>, "open" | "onOpenChange"> & {
  defaultOpen: boolean;
}) {
  const narrow = useMediaQuery("(min-width: 1024px) and (max-width: 1439px)");
  const folds = Boolean(useAskSwipeStats()?.beside) && narrow;
  const [open, setOpen] = useState(defaultOpen);
  const [openedByHand, setOpenedByHand] = useState(false);
  const [wasFolding, setWasFolding] = useState(folds);
  const [resting, setResting] = useState(false);
  if (folds !== wasFolding) {
    setWasFolding(folds);
    setOpenedByHand(false);
    setResting(folds);
  }

  // Folding slides another item under a pointer that hasn't moved, which would
  // pop up that item's tooltip. Ignore the pointer until it moves again.
  useEffect(() => {
    if (!resting) return;
    const wake = () => setResting(false);
    const timer = setTimeout(
      () => window.addEventListener("pointermove", wake, { once: true }),
      300,
    );
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointermove", wake);
    };
  }, [resting]);

  return (
    <SidebarProvider
      open={folds ? openedByHand : open}
      onOpenChange={folds ? setOpenedByHand : setOpen}
      className={cn(
        className,
        resting && "[&_[data-slot=sidebar]]:pointer-events-none",
      )}
      {...props}
    />
  );
}
