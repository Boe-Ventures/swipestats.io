import { format } from "date-fns";
import { CircleAlert, Info } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/components/ui/lib/utils";

import { APP_NAMES, type UploadApp } from "./apps";

export type Range = { first: Date; last: Date };

export function Notice({
  tone,
  title,
  children,
}: {
  tone: "tint" | "soft" | "error";
  title: string;
  children: ReactNode;
}) {
  const Icon = tone === "error" ? CircleAlert : Info;
  return (
    <div
      role={tone === "error" ? "alert" : undefined}
      className={cn(
        "flex gap-3 rounded-xl border p-4 text-sm leading-[21px]",
        tone === "tint" && "border-primary/25 bg-primary/5",
        tone === "soft" && "bg-gray-50 dark:bg-transparent",
        tone === "error" &&
          "border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/40",
      )}
    >
      <Icon
        className={cn(
          "mt-0.5 size-4 shrink-0",
          tone === "error" ? "text-red-600" : "text-primary",
        )}
      />
      <div className="min-w-0 flex-1">
        <p className="text-foreground font-semibold">{title}</p>
        {children}
      </div>
    </div>
  );
}

/**
 * How the file relates to the saved profile. A person has one profile per app
 * and every file adds to it, so there is little to choose.
 */
export type SavedMatch =
  | "same_account"
  /** Another account of the same person. */
  | "other_account"
  /** Another account, and the export can't show whose it is. */
  | "other_account_unsure"
  | "other_person";

export interface SaveChoice {
  /** The person says the other account is theirs too. */
  otherAccountIsMine: boolean;
  /** Replace what is saved with only this file. */
  startOver: boolean;
}

export const NO_SAVE_CHOICE: SaveChoice = {
  otherAccountIsMine: false,
  startOver: false,
};

/** Why the file can't be saved yet, or null when it can. */
export function saveBlockedReason(
  match: SavedMatch | null,
  choice: SaveChoice,
) {
  if (choice.startOver) return null;
  if (match === "other_person")
    return "This file has a different birth date from your saved profile.";
  if (match === "other_account_unsure" && !choice.otherAccountIsMine)
    return "Confirm that the other account is yours too.";
  return null;
}

/** What the upload does to the profile that is already saved. */
export function SavedProfileNotice({
  app,
  profileId,
  match,
  saved,
  file,
  newDays,
  checking = false,
  choice,
  onChoice,
  disabled,
}: {
  app: UploadApp;
  profileId: string;
  match: SavedMatch;
  saved: Range | null;
  file: Range;
  /** Days in the file outside the saved history, when known. */
  newDays: number | null;
  checking?: boolean;
  choice: SaveChoice;
  onChoice: (choice: SaveChoice) => void;
  disabled: boolean;
}) {
  const name = APP_NAMES[app];
  const { tone, title, text } = choice.startOver
    ? {
        tone: "tint" as const,
        title: `This replaces your ${name} data`,
        text: "Your profile link stays the same.",
      }
    : match === "other_person"
      ? {
          tone: "error" as const,
          title: "This file has a different birth date",
          text: `It can't be added to your saved ${name} profile. Check that it's your own file.`,
        }
      : match !== "same_account"
        ? {
            tone: "tint" as const,
            title: `This adds another ${name} account`,
            text: "Both histories are kept in one profile, and the newer account describes you. Your profile link stays the same.",
          }
        : newDays === 0
          ? {
              tone: "soft" as const,
              title: "Nothing new in this file",
              text: "Every day of activity in it is already saved. No saved activity is removed.",
            }
          : {
              tone: "tint" as const,
              title:
                newDays === null
                  ? `This adds to your ${name} profile`
                  : `This adds ${newDays.toLocaleString("en-US")} new day${newDays === 1 ? "" : "s"} to your ${name} profile`,
              text: checking
                ? "Checking your saved history."
                : "No saved activity is removed and your profile link stays the same.",
            };
  return (
    <Notice tone={tone} title={title}>
      <p className="text-muted-foreground">{text}</p>
      {saved && !choice.startOver && match !== "other_person" && (
        <HistoryTimeline saved={saved} file={file} />
      )}
      {match === "other_account_unsure" && !choice.startOver && (
        <ChoiceRow
          label="This account is mine too"
          checked={choice.otherAccountIsMine}
          disabled={disabled}
          onChange={(otherAccountIsMine) =>
            onChoice({ ...choice, otherAccountIsMine })
          }
        />
      )}
      <ChoiceRow
        label="Start over with only this file"
        detail={`Removes the ${name} data you added before.`}
        checked={choice.startOver}
        disabled={disabled}
        onChange={(startOver) => onChoice({ ...choice, startOver })}
      />
      <Link
        href={`/app/insights/${app}/${profileId}`}
        className="text-primary mt-3 inline-block font-semibold hover:underline"
      >
        Just want to look? Open your insights
      </Link>
    </Notice>
  );
}

function ChoiceRow({
  label,
  detail,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  detail?: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="mt-3 flex cursor-pointer items-start gap-2.5">
      <Checkbox
        className="mt-0.5"
        checked={checked}
        disabled={disabled}
        onCheckedChange={(next) => onChange(next === true)}
      />
      <span>
        {label}
        {detail && (
          <span className="text-muted-foreground block text-[13px]">
            {detail}
          </span>
        )}
      </span>
    </label>
  );
}

/** Saved history and this file on one axis, so "adds to" reads at a glance. */
function HistoryTimeline({ saved, file }: { saved: Range; file: Range }) {
  const start = Math.min(saved.first.getTime(), file.first.getTime());
  const end = Math.max(saved.last.getTime(), file.last.getTime());
  const span = Math.max(1, end - start);
  const pct = (t: number) => ((t - start) / span) * 100;
  const bar = (r: Range, className: string) => (
    <span
      className={cn("absolute inset-y-0.5 rounded-full", className)}
      style={{
        left: `${pct(r.first.getTime())}%`,
        right: `${100 - pct(r.last.getTime())}%`,
        minWidth: 6,
      }}
    />
  );
  const row = (label: string, strong: boolean, child: ReactNode) => (
    <div className="grid grid-cols-[58px_minmax(0,1fr)] items-center gap-2.5 sm:grid-cols-[72px_minmax(0,1fr)]">
      <span
        className={cn(
          "text-[12px] whitespace-nowrap sm:text-[12.5px]",
          strong ? "text-foreground font-semibold" : "text-muted-foreground",
        )}
      >
        {label}
      </span>
      <div className="border-primary/25 relative h-2.5 rounded-full border bg-white dark:bg-transparent">
        {child}
      </div>
    </div>
  );
  return (
    <div className="mt-2.5 flex flex-col gap-1.5" aria-hidden>
      {row("Saved", false, bar(saved, "bg-foreground/30"))}
      {row("This file", true, bar(file, "bg-primary"))}
      <div className="grid grid-cols-[58px_minmax(0,1fr)] gap-2.5 sm:grid-cols-[72px_minmax(0,1fr)]">
        <span />
        <div className="text-muted-foreground flex justify-between font-mono text-[11px]">
          <span>{format(start, "MMM yyyy")}</span>
          <span>{format(end, "MMM yyyy")}</span>
        </div>
      </div>
    </div>
  );
}
