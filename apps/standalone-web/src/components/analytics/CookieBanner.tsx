"use client";

import Link from "next/link";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/lib/utils";

import { useOpenCookieSettings } from "./CookieSettingsDialog";

// Frame membership stays fixed for this document. Resolve it after hydration
// so an embedded page never flashes the banner during server rendering.
const subscribeToFrame = () => () => {
  // Frame membership cannot change without loading a new document.
};
const isTopLevelWindow = () => window.self === window.top;
const serverIsTopLevelWindow = () => false;

interface CookieBannerProps {
  isOpen: boolean;
  onAcceptAll: () => void;
  onRejectAll: () => void;
  onOpenSettings: () => void;
  className?: string;
}

const linkClass =
  "text-muted-foreground hover:text-foreground decoration-border hover:decoration-foreground underline underline-offset-[3px] transition-colors";

/**
 * First-layer consent: one sentence and two equal choices. "Reject all" and
 * "Accept all" share the same variant, size and row, because GDPR requires
 * rejecting to be as easy as accepting. Per-category control opens the
 * settings dialog; the privacy policy is a link, not a third button.
 */
export const CookieBanner = ({
  isOpen,
  onAcceptAll,
  onRejectAll,
  onOpenSettings,
  className,
}: CookieBannerProps) => {
  const isTopLevel = React.useSyncExternalStore(
    subscribeToFrame,
    isTopLevelWindow,
    serverIsTopLevelWindow,
  );
  const [isAnimatingOut, setIsAnimatingOut] = React.useState(false);

  const handleAcceptAll = React.useCallback(() => {
    setIsAnimatingOut(true);
    onAcceptAll();
  }, [onAcceptAll]);

  const handleRejectAll = React.useCallback(() => {
    setIsAnimatingOut(true);
    onRejectAll();
  }, [onRejectAll]);

  // Reset animation state when reopened (adjusted during render, not in an
  // effect, so a reopen never paints one frame of the exit state).
  const [wasOpen, setWasOpen] = React.useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) setIsAnimatingOut(false);
  }

  // Presentation only: keep consent undecided and preserve the provider's
  // existing tracking gates. Embedding must never count as accepting cookies.
  if (!isTopLevel || (!isOpen && !isAnimatingOut)) return null;

  return (
    <section
      aria-label="Cookie choices"
      className={cn(
        "bg-card text-foreground rounded-panel fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 flex flex-col gap-3 border p-4 shadow-lg transition-all duration-500 sm:right-auto sm:bottom-4 sm:left-4 sm:w-90",
        isAnimatingOut || !isOpen
          ? "pointer-events-none translate-y-4 opacity-0"
          : "translate-y-0 opacity-100",
        className,
      )}
    >
      <p className="text-sm text-pretty">
        Can we use cookies to learn how people use SwipeStats? Until you choose,
        only the essential ones run.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={handleRejectAll}>
          Reject all
        </Button>
        <Button variant="outline" onClick={handleAcceptAll}>
          Accept all
        </Button>
      </div>
      <div className="flex gap-4 text-[13px] leading-[18px]">
        <button type="button" onClick={onOpenSettings} className={linkClass}>
          Cookie settings
        </button>
        <Link href="/privacy" className={linkClass}>
          Privacy policy
        </Link>
      </div>
    </section>
  );
};

// Footer link: opens the settings dialog, or the /cookies page without JS or
// outside the analytics provider.
interface CookiePreferencesLinkProps {
  children?: React.ReactNode;
  className?: string;
}

export const CookiePreferencesLink = ({
  children = "Cookie settings",
  className = "text-primary text-sm underline underline-offset-4 hover:no-underline cursor-pointer",
}: CookiePreferencesLinkProps) => {
  const openSettings = useOpenCookieSettings();
  return (
    <Link
      href="/cookies"
      className={className}
      onClick={(event) => {
        if (!openSettings) return;
        event.preventDefault();
        openSettings();
      }}
    >
      {children}
    </Link>
  );
};
