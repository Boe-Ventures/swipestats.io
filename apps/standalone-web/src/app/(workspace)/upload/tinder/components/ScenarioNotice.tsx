import Link from "next/link";
import { format } from "date-fns";

import { HistoryTimeline, Notice, type Range } from "../../_components/Notice";
import { nf } from "../tinder-upload-summary";
import type { UploadScenario } from "./useTinderSubmit";

export function ScenarioNotice({
  scenario,
  hasSession,
  isGuest,
  saved,
  file,
  savedTinderId,
  newDays,
  isBackwardMerge,
  identityMismatch,
}: {
  scenario: UploadScenario;
  hasSession: boolean;
  isGuest: boolean;
  saved: Range | null;
  file: Range;
  savedTinderId: string | null;
  /** Days in the file outside the saved history, when known. */
  newDays: number | null;
  isBackwardMerge: boolean;
  identityMismatch: boolean;
}) {
  const when = (d: Date) => format(d, "MMM d, yyyy");

  if (identityMismatch) {
    return (
      <Notice tone="error" title="This export can't be added to your profile">
        <p className="text-muted-foreground">
          It has a different birth date from your saved Tinder profile, so it
          can&apos;t be merged automatically. Check that this is your own export
          and that you&apos;re signed in to the right account, or contact
          support.
        </p>
      </Notice>
    );
  }

  if (scenario === "different_tinderId" && isBackwardMerge) {
    return (
      <Notice tone="error" title="This export is from an older Tinder account">
        <p className="text-muted-foreground">
          {`Your saved profile runs to ${saved ? when(saved.last) : "a later date"}, and this file ends ${when(file.last)}.`}{" "}
          Accounts can only be merged from older to newer. Contact support to
          look at the older export without losing your saved history.
        </p>
      </Notice>
    );
  }

  if (scenario === "same_tinderId") {
    return (
      <Notice
        tone={newDays === 0 ? "soft" : "tint"}
        title={
          newDays === 0
            ? "Nothing new in this file"
            : newDays === null
              ? "This adds to your Tinder profile"
              : `This adds ${nf.format(newDays)} new day${newDays === 1 ? "" : "s"} to your Tinder profile`
        }
      >
        <p className="text-muted-foreground">
          {newDays === 0
            ? `Your saved history already covers every day in it (${when(file.first)} to ${when(file.last)}). Uploading refreshes those days. Nothing saved is removed and your profile link stays the same.`
            : "Nothing saved is removed and your profile link stays the same."}
        </p>
        {saved && <HistoryTimeline saved={saved} file={file} />}
        {savedTinderId && (
          <Link
            href={`/app/insights/tinder/${savedTinderId}`}
            className="text-primary mt-2 inline-block font-semibold hover:underline"
          >
            Just want to look? Open your insights
          </Link>
        )}
      </Notice>
    );
  }

  if (scenario === "different_tinderId") {
    return (
      <Notice tone="tint" title="This merges two Tinder accounts">
        <p className="text-muted-foreground">
          Your saved profile is from a different Tinder account. This upload
          moves the older account&apos;s history into the newer one.
        </p>
        {saved && <HistoryTimeline saved={saved} file={file} />}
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
          href="/signin?returnTo=%2Fupload%2Ftinder"
          className="text-primary mt-1.5 inline-block font-semibold hover:underline"
        >
          Have an account? Sign in first
        </Link>
      </Notice>
    );
  }
  return (
    <Notice tone="soft" title="This adds Tinder to your account">
      <p className="text-muted-foreground">
        Your Tinder insights open as soon as the upload is processed.
      </p>
    </Notice>
  );
}
