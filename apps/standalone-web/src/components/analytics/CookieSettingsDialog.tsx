"use client";

import { createContext, useContext, useState } from "react";
import { Lock } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { SimpleDialog } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import {
  ALL_OFF,
  ALL_ON,
  CONSENT_CATEGORY_META,
  type ConsentCategory,
  type ConsentPreferences,
} from "@/lib/analytics/consent";

/**
 * Opens the cookie settings dialog from anywhere under AnalyticsProvider (the
 * footer link). Outside the provider it is null, so the link falls back to
 * its /cookies href.
 */
export const OpenCookieSettingsContext = createContext<(() => void) | null>(
  null,
);
export const useOpenCookieSettings = () =>
  useContext(OpenCookieSettingsContext);

/** Short, plain copy for the dialog; the /cookies page keeps the long form. */
const SUMMARY: Record<ConsentCategory, string> = {
  essential: "Signing in, security and remembering this choice.",
  functional: "Remembers things like a form you already filled in.",
  analytics:
    "Shows us which features help. PostHog, Amplitude and Vercel, including session replays with inputs masked.",
  advertising:
    "Marketing pixels. SwipeStats runs none today; the switch is here so you can see that.",
};

interface CookieSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  preferences: ConsentPreferences | null;
  onSave: (preferences: ConsentPreferences) => void;
}

/**
 * Second-layer consent: one switch per category. Opens from the banner's
 * "Cookie settings" link and from the footer. Reject all and Accept all keep
 * the same weight here too; Save choices applies the switches as set.
 */
export function CookieSettingsDialog({
  open,
  onOpenChange,
  preferences,
  onSave,
}: CookieSettingsDialogProps) {
  const [draft, setDraft] = useState<ConsentPreferences>(
    preferences ?? ALL_OFF,
  );

  // Each time the dialog opens, start the switches from the saved choice
  // (adjusted during render so the first frame is already right).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setDraft(preferences ?? ALL_OFF);
  }

  const save = (next: ConsentPreferences) => {
    onSave(next);
    onOpenChange(false);
  };
  const toggle = (key: ConsentCategory, value: boolean) =>
    setDraft((current) => ({ ...current, [key]: value }));

  return (
    <SimpleDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Cookie settings"
      description="Choose what SwipeStats may use. You can change this anytime from the footer."
      footer={
        <div className="grid grid-cols-3 gap-2">
          <Button variant="outline" onClick={() => save(ALL_OFF)}>
            Reject all
          </Button>
          <Button variant="outline" onClick={() => save(ALL_ON)}>
            Accept all
          </Button>
          <Button onClick={() => save(draft)}>Save choices</Button>
        </div>
      }
    >
      <ul className="divide-border divide-y">
        {CONSENT_CATEGORY_META.map((category) => (
          <li
            key={category.key}
            className="flex items-start gap-4 py-3.5 first:pt-0 last:pb-0"
          >
            <div className="min-w-0 flex-1">
              <p
                id={`cookie-${category.key}`}
                className="text-foreground text-sm font-semibold"
              >
                {category.label}
              </p>
              <p className="text-muted-foreground mt-0.5 text-sm">
                {SUMMARY[category.key]}
              </p>
            </div>
            {category.locked ? (
              <Chip variant="static" render={<span />}>
                <Lock aria-hidden="true" />
                Always on
              </Chip>
            ) : (
              <Switch
                checked={draft[category.key]}
                onCheckedChange={(value) => toggle(category.key, value)}
                aria-labelledby={`cookie-${category.key}`}
              />
            )}
          </li>
        ))}
      </ul>
    </SimpleDialog>
  );
}
