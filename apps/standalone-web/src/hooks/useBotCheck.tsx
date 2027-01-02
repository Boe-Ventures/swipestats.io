"use client";

import { useCallback, useEffect, useMemo, useRef, type ReactNode } from "react";

import { env } from "@/env";
import type { BotCheckAction } from "@/lib/turnstile";

/** The part of Cloudflare's Turnstile script this uses. */
type Turnstile = {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      theme: "light" | "dark";
      size: "flexible";
      appearance: "interaction-only";
      retry: "never";
      callback: (token: string) => void;
      "error-callback": (code?: string) => boolean;
      "timeout-callback": () => void;
      "unsupported-callback": () => void;
      "before-interactive-callback": () => void;
    },
  ) => string | null | undefined;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const SCRIPT_URL =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
/** Only while nothing is asked of the person; a tick box may take longer. */
const SILENT_TIMEOUT_MS = 20_000;
const FAILED = "We couldn't check that you're human. Please try again.";

let script: Promise<Turnstile> | null = null;

function loadTurnstile() {
  script ??= new Promise<Turnstile>((resolve, reject) => {
    const tag = document.createElement("script");
    const fail = () => {
      // Forget it, so the next try loads the script again.
      tag.remove();
      script = null;
      reject(new Error(FAILED));
    };
    tag.src = SCRIPT_URL;
    tag.async = true;
    tag.onload = () => (window.turnstile ? resolve(window.turnstile) : fail());
    tag.onerror = fail;
    document.head.append(tag);
  });
  return script;
}

export type BotCheck = {
  /** Put this in the form. Empty unless Cloudflare asks for a tick. */
  slot: ReactNode;
  /** A fresh token for one submit. Rejects with a message for the person. */
  getToken: () => Promise<string>;
};

/**
 * Cloudflare Turnstile for one public form. The script loads when someone
 * first uses the form, never with the page.
 */
export function useBotCheck(
  action: BotCheckAction,
  options: { preload?: boolean } = {},
): BotCheck {
  const { preload = true } = options;
  const slotRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<(() => void) | null>(null);

  useEffect(() => () => cancelRef.current?.(), []);

  const setSlot = useCallback(
    (slot: HTMLDivElement) => {
      slotRef.current = slot;
      const form = slot.closest("form");
      // A failed preload is silent: the submit tries again and reports it.
      const start = () => void loadTurnstile().catch(() => undefined);
      if (preload) form?.addEventListener("focusin", start, { once: true });
      return () => {
        slotRef.current = null;
        form?.removeEventListener("focusin", start);
      };
    },
    [preload],
  );

  const getToken = useCallback(async () => {
    cancelRef.current?.();
    const turnstile = await loadTurnstile();
    const slot = slotRef.current;
    if (!slot) throw new Error(FAILED);

    return new Promise<string>((resolve, reject) => {
      const box = document.createElement("div");
      let widgetId: string | null | undefined;
      let settled = false;
      const finish = (token?: string) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cancelRef.current = null;
        delete slot.dataset.interactive;
        if (widgetId) turnstile.remove(widgetId);
        box.remove();
        if (token) resolve(token);
        else reject(new Error(FAILED));
      };
      const timer = setTimeout(finish, SILENT_TIMEOUT_MS);
      cancelRef.current = () => finish();
      slot.append(box);
      try {
        widgetId = turnstile.render(box, {
          sitekey: env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
          action,
          theme: document.documentElement.classList.contains("dark")
            ? "dark"
            : "light",
          size: "flexible",
          appearance: "interaction-only",
          retry: "never",
          callback: (token) => finish(token),
          "error-callback": (code) => {
            console.warn("Turnstile error", code);
            finish();
            return true;
          },
          "timeout-callback": () => finish(),
          "unsupported-callback": () => finish(),
          "before-interactive-callback": () => {
            clearTimeout(timer);
            slot.dataset.interactive = "";
            slot.scrollIntoView({ block: "nearest" });
          },
        });
        if (!widgetId) finish();
      } catch {
        finish();
      }
    });
  }, [action]);

  // Out of the layout until there is something to tick, so forms do not move.
  const slot = useMemo(
    () => (
      <div
        ref={setSlot}
        data-bot-check={action}
        className="absolute data-interactive:static data-interactive:my-3 data-interactive:min-h-18 data-interactive:w-full"
      />
    ),
    [action, setSlot],
  );

  return { slot, getToken };
}
