"use client";

import dynamic from "next/dynamic";
import { Dialog } from "@base-ui/react/dialog";
import { Sparkles } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import { useMediaQuery } from "@/components/ui/hooks/use-media-query";
import { cn } from "@/components/ui/lib/utils";
import { useUpgrade } from "@/contexts/UpgradeContext";
import { InsightsChatLauncher } from "./InsightsChatLauncher";
import type { AssistantProfileContext } from "@/lib/assistant";
const InsightsChatPanel = dynamic(
  () =>
    import("./InsightsChatPanel").then((module) => module.InsightsChatPanel),
  { ssr: false },
);

const InsightsChatContext = createContext<{
  profile: AssistantProfileContext | null;
  register: (profile: AssistantProfileContext | null) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
} | null>(null);

/** Keeps the entire page usable beside the assistant on wider screens. */
export function InsightsChatShell({ children }: { children: ReactNode }) {
  const { isOpen: upgradeOpen } = useUpgrade();
  const upgradeWasOpen = useRef(false);
  const dismissBlockedUntil = useRef(0);
  useEffect(() => {
    // The responsive plan selector can close in the same Escape event that
    // reaches this dialog. Let its closing event finish before dismissing chat.
    if (upgradeOpen) dismissBlockedUntil.current = Infinity;
    else if (upgradeWasOpen.current)
      dismissBlockedUntil.current = Date.now() + 350;
    upgradeWasOpen.current = upgradeOpen;
  }, [upgradeOpen]);
  const [profile, setProfile] = useState<AssistantProfileContext | null>(null);
  const [open, setOpen] = useState(false);
  const [visited, setVisited] = useState(false);
  const desktop = useMediaQuery("(min-width: 1280px)");
  const register = useCallback((next: AssistantProfileContext | null) => {
    setProfile(next);
    setOpen(false);
    setVisited(false);
  }, []);
  function changeOpen(next: boolean) {
    setOpen(next);
    if (next) setVisited(true);
  }
  return (
    <InsightsChatContext.Provider
      value={{ profile, register, open, setOpen: changeOpen }}
    >
      <Dialog.Root
        open={open && Boolean(profile) && !upgradeOpen}
        onOpenChange={(next) => {
          if (
            upgradeOpen ||
            (!next && Date.now() < dismissBlockedUntil.current)
          )
            return;
          changeOpen(next);
        }}
        modal={!desktop}
        disablePointerDismissal={desktop}
      >
        <div
          className={cn(
            "min-w-0",
            open && profile && "xl:pr-[420px] 2xl:pr-[460px]",
          )}
        >
          {children}
        </div>
        {profile && <InsightsChatLauncher open={open} />}
        {profile && visited && (
          <Dialog.Portal keepMounted>
            <Dialog.Backdrop
              className={cn(
                "fixed inset-0 z-50 bg-black/30 xl:hidden",
                (!open || upgradeOpen) && "hidden",
              )}
            />
            <Dialog.Popup
              className={cn(
                "bg-background fixed inset-y-0 right-0 z-50 flex h-dvh w-full flex-col overflow-hidden border-l shadow-xl outline-none sm:w-[420px] 2xl:w-[460px]",
                (!open || upgradeOpen) && "hidden",
              )}
            >
              <InsightsChatPanel
                key={`${profile.provider}:${profile.profileId}`}
                profile={profile}
              />
            </Dialog.Popup>
          </Dialog.Portal>
        )}
      </Dialog.Root>
    </InsightsChatContext.Provider>
  );
}

/** Mounted only by the server layout for a signed-in profile owner. */
export function InsightsChatScope({
  provider,
  profileId,
}: AssistantProfileContext) {
  const register = useContext(InsightsChatContext)?.register;
  useEffect(() => {
    register?.({ provider, profileId });
    return () => register?.(null);
  }, [register, provider, profileId]);
  return null;
}

export function InsightsChatTrigger() {
  const context = useContext(InsightsChatContext);
  if (!context?.profile) return null;
  return (
    <Dialog.Trigger
      render={<Button size="sm" variant="outline" />}
      aria-label="Ask SwipeStats"
      className="border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300"
    >
      <Sparkles className="size-4" />
      <span>Ask SwipeStats</span>
    </Dialog.Trigger>
  );
}
