"use client";

import dynamic from "next/dynamic";
import { Dialog } from "@base-ui/react/dialog";
import { Sparkles } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import { useMediaQuery } from "@/components/ui/hooks/use-media-query";
import { cn } from "@/components/ui/lib/utils";
import { useUpgrade } from "@/contexts/UpgradeContext";
import { InsightsChatLauncher } from "./InsightsChatLauncher";
import { usePathname } from "next/navigation";
import {
  assistantPageContextSchema,
  assistantPageKey,
  type AssistantPageContext,
  type AssistantProfileContext,
} from "@/lib/assistant";
const InsightsChatPanel = dynamic(
  () =>
    import("./InsightsChatPanel").then((module) => module.InsightsChatPanel),
  { ssr: false },
);

export type ChatSeed = { id: string; text: string; send?: boolean };

const InsightsChatContext = createContext<{
  page: AssistantPageContext | null;
  register: (page: AssistantPageContext | null) => void;
  open: boolean;
  /** The panel is open on this page. On wider screens it pushes the page aside. */
  beside: boolean;
  setOpen: (open: boolean) => void;
  /**
   * Opens the panel, optionally with a drafted message for this page. In
   * Profile Compare, `columnId` points the chat at one profile. `send` asks
   * the question at once instead of leaving it in the composer.
   */
  ask: (text?: string, focus?: { columnId?: string; send?: boolean }) => void;
} | null>(null);

/** The panel's controls, or null outside a chat shell. */
export function useAskSwipeStats() {
  return useContext(InsightsChatContext);
}

/**
 * From 1024px the assistant is a column that pushes the page aside. From 640px
 * it lies over the page's edge. The page stays usable beside it in both. Below
 * that it fills the screen.
 * `everywhere` offers the chat on every page (the app); otherwise only where a
 * page registers a scope (marketing insights for the profile's owner).
 */
export function InsightsChatShell({
  children,
  everywhere = false,
}: {
  children: ReactNode;
  everywhere?: boolean;
}) {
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
  const [registered, setRegistered] = useState<AssistantPageContext | null>(
    null,
  );
  const [focusColumn, setFocusColumn] = useState<string>();
  const page: AssistantPageContext | null = useMemo(
    () =>
      registered?.kind === "comparison" && focusColumn
        ? { ...registered, columnId: focusColumn }
        : registered,
    [registered, focusColumn],
  );
  const [open, setOpen] = useState(false);
  const [visited, setVisited] = useState(false);
  const [seed, setSeed] = useState<ChatSeed>();
  const besidePage = useMediaQuery("(min-width: 640px)");
  // The full chat page is its own chat; never stack the panel on top of it.
  const onChatPage = usePathname() === "/app/chat";
  const available = !onChatPage && (everywhere || Boolean(page));
  const beside = open && available;
  const key = assistantPageKey(page);
  const lastKey = useRef(key);
  const register = useCallback((next: AssistantPageContext | null) => {
    setRegistered(next);
    setFocusColumn(undefined);
  }, []);
  useEffect(() => {
    // A new page gets a fresh panel; a column switch on the same page does not.
    if (lastKey.current === key) return;
    lastKey.current = key;
    if (!everywhere) {
      setOpen(false);
      setVisited(false);
    }
  }, [key, everywhere]);
  function changeOpen(next: boolean) {
    setOpen(next);
    if (next) setVisited(true);
  }
  const ask = useCallback(
    (text?: string, focus?: { columnId?: string; send?: boolean }) => {
      if (focus?.columnId) setFocusColumn(focus.columnId);
      if (text) setSeed({ id: crypto.randomUUID(), text, send: focus?.send });
      setOpen(true);
      setVisited(true);
    },
    [],
  );
  return (
    <InsightsChatContext.Provider
      value={{ page, register, open, beside, setOpen: changeOpen, ask }}
    >
      {/* The page sits outside the panel's dialog root. Inside it, every app
          dialog would count as nested, and Base UI drops a nested dialog's
          backdrop. */}
      <div
        className={cn(
          "min-w-0 transition-[padding] duration-200 ease-linear motion-reduce:transition-none",
          beside && "lg:pr-[380px] xl:pr-[420px] 2xl:pr-[460px]",
        )}
      >
        {children}
      </div>
      <Dialog.Root
        open={beside && !upgradeOpen}
        onOpenChange={(next) => {
          if (
            upgradeOpen ||
            (!next && Date.now() < dismissBlockedUntil.current)
          )
            return;
          changeOpen(next);
        }}
        modal={!besidePage}
        disablePointerDismissal={besidePage}
      >
        {available && (
          <InsightsChatLauncher
            open={open}
            // The app's phone header has its own button (InsightsChatHeaderButton).
            className={everywhere ? "max-md:hidden" : undefined}
          />
        )}
        {available && visited && (
          <Dialog.Portal keepMounted>
            <Dialog.Popup
              className={cn(
                "bg-background fixed inset-y-0 right-0 z-50 flex h-dvh w-full flex-col overflow-hidden border-l shadow-xl transition-[translate,visibility] duration-200 ease-linear outline-none motion-reduce:transition-none sm:w-[420px] lg:w-[380px] lg:shadow-none xl:w-[420px] 2xl:w-[460px]",
                (!open || upgradeOpen) && "invisible translate-x-full",
              )}
            >
              <InsightsChatPanel
                key={key}
                page={page}
                seed={seed}
                onClose={() => changeOpen(false)}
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
  return <ChatScope kind="profile" provider={provider} profileId={profileId} />;
}

/** Tells the chat what the user is looking at, while this is mounted. */
export function ChatScope(page: AssistantPageContext) {
  const register = useContext(InsightsChatContext)?.register;
  const json = JSON.stringify(page);
  useEffect(() => {
    register?.(assistantPageContextSchema.parse(JSON.parse(json)));
    return () => register?.(null);
  }, [register, json]);
  return null;
}

/** The AI pill at header size: tinted, so the page's red button stays the main one. */
export function AskButton({
  onClick,
  className,
  children = "Ask",
}: {
  onClick: () => void;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <Button
      size="sm"
      variant="outline"
      className={cn(
        // The invisible edge brings the 36px pill up to a 44px tap target.
        "relative h-9 gap-1.5 rounded-full border-rose-200 bg-rose-50 pr-4 pl-3 font-semibold text-rose-700 after:absolute after:-inset-1 hover:bg-rose-100 hover:text-rose-800 dark:border-rose-400/30 dark:bg-rose-400/10 dark:text-rose-300 dark:hover:bg-rose-400/20 dark:hover:text-rose-200",
        className,
      )}
      onClick={onClick}
    >
      <Sparkles aria-hidden className="size-4" />
      {children}
    </Button>
  );
}

/** The assistant in the app's phone header, where a floating button covers content. */
export function InsightsChatHeaderButton() {
  const chat = useContext(InsightsChatContext);
  if (usePathname() === "/app/chat") return null;
  return <AskButton className="ml-auto" onClick={() => chat?.ask()} />;
}

export function InsightsChatTrigger() {
  const context = useContext(InsightsChatContext);
  if (!context?.page) return null;
  return (
    <AskButton onClick={() => context.setOpen(!context.open)}>
      Ask SwipeStats
    </AskButton>
  );
}
