"use client";

import { Copy, Plus } from "lucide-react";

import { cn } from "@/components/ui/lib/utils";

import type { DataProvider } from "@/server/db/schema";
import { getProviderConfig } from "./provider-config";
import { ProviderIconChip } from "./provider-icon-chip";
import { PHONE_FRAME } from "./phone-preview";

/** The apps offered first in the column, in this order. */
export const ADD_ORDER: DataProvider[] = ["TINDER", "HINGE", "RAYA", "BUMBLE"];

interface AddProfileColumnProps {
  mode: "edit" | "preview";
  suggestions: DataProvider[];
  /** The one profile a variation would copy; absent when there are several. */
  onlyProfileName?: string;
  hasProfiles: boolean;
  busy?: boolean;
  onAdd: (provider: DataProvider) => void;
  onOpenNew: () => void;
  onVariation: () => void;
}

const chip =
  "bg-background hover:border-foreground/30 hover:bg-muted relative z-10 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50";

const half =
  "relative flex flex-1 flex-col items-center justify-center gap-3 p-6 transition-colors";

const circle =
  "bg-muted peer-hover:bg-primary peer-hover:text-primary-foreground pointer-events-none flex size-8 items-center justify-center rounded-full transition-colors";

/**
 * Always the last column: a blank profile for an app, or a variation of one
 * you have. Each half is one button with its own hover; the app chips sit on
 * top and add that app straight away.
 */
export function AddProfileColumn({
  mode,
  suggestions,
  onlyProfileName,
  hasProfiles,
  busy,
  onAdd,
  onOpenNew,
  onVariation,
}: AddProfileColumnProps) {
  return (
    <div
      className={cn(
        "border-muted-foreground/25 flex flex-col overflow-hidden border border-dashed",
        mode === "preview"
          ? cn(PHONE_FRAME, "mt-[58px] bg-transparent")
          : "min-h-[26rem] rounded-xl",
      )}
    >
      <div className={cn(half, "has-[.hit-new:hover]:bg-muted/50")}>
        <button
          type="button"
          onClick={onOpenNew}
          aria-label="New profile"
          className="hit-new peer absolute inset-0 cursor-pointer"
        />
        <span className={circle}>
          <Plus className="size-4" />
        </span>
        <span className="pointer-events-none text-sm font-semibold">
          New profile
        </span>
        <div className="flex max-w-64 flex-wrap justify-center gap-1.5">
          {suggestions.map((provider) => {
            const config = getProviderConfig(provider);
            return (
              <button
                key={provider}
                type="button"
                disabled={busy}
                onClick={() => onAdd(provider)}
                className={chip}
              >
                <ProviderIconChip
                  config={config}
                  className="size-4 rounded-[4px] shadow-none [&_svg]:size-2.5"
                />
                {config.name}
              </button>
            );
          })}
        </div>
      </div>

      {hasProfiles && (
        <div
          className={cn(
            half,
            "border-muted-foreground/25 hover:bg-muted/50 border-t border-dashed",
          )}
        >
          <button
            type="button"
            disabled={busy}
            onClick={onVariation}
            aria-label="Variation"
            className="peer absolute inset-0 cursor-pointer disabled:cursor-default"
          />
          <span className={circle}>
            <Copy className="size-4" />
          </span>
          <span className="pointer-events-none text-sm font-semibold">
            {onlyProfileName ? `Variation of ${onlyProfileName}` : "Variation"}
          </span>
        </div>
      )}
    </div>
  );
}
