import Link from "next/link";
import { format } from "date-fns";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

import { HistoryTimeline, Notice, type Range } from "../../_components/Notice";
import { plural } from "../hinge-upload-summary";
import type { HingeUploadScenario } from "./useHingeSubmit";

const when = (d: Date) => format(d, "MMM d, yyyy");

/** What the saved history lookup found, for the "adds to" notice. */
export type SavedHistory =
  | { state: "loading" }
  | { state: "error" }
  | { state: "ready"; newDays: number; range: Range | null };

export function HingeScenarioNotice({
  scenario,
  hasSession,
  isGuest,
  file,
  history,
  savedHingeId,
  savedSignup,
  fileSignup,
  isBackwardMerge,
  identityMismatch,
  guestChoice,
}: {
  scenario: HingeUploadScenario;
  hasSession: boolean;
  isGuest: boolean;
  file: Range;
  history: SavedHistory | null;
  savedHingeId: string | null;
  savedSignup: Date | null;
  fileSignup: Date | null;
  isBackwardMerge: boolean;
  identityMismatch: boolean;
  /** Set when a guest already has a Hinge upload in this session. */
  guestChoice: {
    replace: boolean;
    onReplace: (replace: boolean) => void;
    onCreateAccount: () => void;
    disabled: boolean;
  } | null;
}) {
  if (identityMismatch) {
    return (
      <Notice tone="error" title="This export can't be added to your profile">
        <p className="text-muted-foreground">
          It looks like it belongs to someone else, so it can&apos;t be merged
          automatically. Check that this is your own export and that you&apos;re
          signed in to the right account, or contact support.
        </p>
      </Notice>
    );
  }

  if (guestChoice) {
    return (
      <Notice tone="tint" title="This guest session already has Hinge data">
        <p className="text-muted-foreground">
          Make a free account to keep it and add this file. Or replace it with
          just this file.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-3"
          disabled={guestChoice.disabled}
          onClick={guestChoice.onCreateAccount}
        >
          Create an account or sign in
        </Button>
        <label className="mt-3 flex cursor-pointer items-start gap-2.5">
          <Checkbox
            className="mt-0.5"
            checked={guestChoice.replace}
            disabled={guestChoice.disabled}
            onCheckedChange={(checked) =>
              guestChoice.onReplace(checked === true)
            }
          />
          <span>
            Replace my guest data. Earlier matches, messages, photos and prompts
            are replaced by this file.
          </span>
        </label>
      </Notice>
    );
  }

  if (scenario === "different_hingeId" && isBackwardMerge) {
    return (
      <Notice tone="error" title="This export is from an older Hinge account">
        <p className="text-muted-foreground">
          {`Your saved account signed up ${savedSignup ? when(savedSignup) : "later"}, and this one signed up ${fileSignup ? when(fileSignup) : "earlier"}.`}{" "}
          Accounts can only be merged from older to newer. Contact support to
          look at the older export without losing your saved history.
        </p>
      </Notice>
    );
  }

  if (scenario === "same_hingeId") {
    const ready = history?.state === "ready" ? history : null;
    const nothingNew = ready?.newDays === 0;
    return (
      <Notice
        tone="tint"
        title={
          nothingNew
            ? "Nothing new in this file"
            : "This adds to your Hinge profile"
        }
      >
        <p className="text-muted-foreground">
          {history?.state === "loading"
            ? "Checking your saved history."
            : ready
              ? nothingNew
                ? "Every day of activity in it is already saved. Nothing saved is removed."
                : `It adds ${plural(ready.newDays, "new day")} of activity to your saved history. Nothing saved is removed and your profile link stays the same.`
              : "New days join your saved history. Nothing saved is removed and your profile link stays the same."}
        </p>
        {ready?.range && <HistoryTimeline saved={ready.range} file={file} />}
        {savedHingeId && (
          <Link
            href={`/app/insights/hinge/${savedHingeId}`}
            className="text-primary mt-2 inline-block font-semibold hover:underline"
          >
            Just want to look? Open your insights
          </Link>
        )}
      </Notice>
    );
  }

  if (scenario === "different_hingeId") {
    const range = history?.state === "ready" ? history.range : null;
    return (
      <Notice tone="tint" title="This merges two Hinge accounts">
        <p className="text-muted-foreground">
          Your saved profile is from a different Hinge account. This upload
          moves the older account&apos;s history into the newer one.
        </p>
        {range && <HistoryTimeline saved={range} file={file} />}
      </Notice>
    );
  }

  // new_user or new_profile
  if (!hasSession || isGuest) {
    return (
      <Notice tone="soft" title="This creates a new profile">
        <p className="text-muted-foreground">
          {hasSession
            ? "It goes into your guest session on this browser."
            : "You're not signed in, so it goes into a guest session on this browser."}{" "}
          It won&apos;t bring back history from another account.
        </p>
        <Link
          href="/signin?returnTo=%2Fupload%2Fhinge"
          className="text-primary mt-1.5 inline-block font-semibold hover:underline"
        >
          Have an account? Sign in first
        </Link>
      </Notice>
    );
  }
  return (
    <Notice tone="soft" title="This adds Hinge to your account">
      <p className="text-muted-foreground">
        Your Hinge insights open as soon as the upload is processed.
      </p>
    </Notice>
  );
}
