import Link from "next/link";
import { format } from "date-fns";

import { HistoryTimeline, Notice, type Range } from "../../_components/Notice";
import { nf } from "../tinder-upload-summary";
import type { UploadScenario } from "./useTinderSubmit";

export function ScenarioNotice({
  scenario,
  saved,
  file,
  savedTinderId,
  newDays,
  isBackwardMerge,
  identityMismatch,
}: {
  scenario: UploadScenario;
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
            ? "Every day of activity in it is already saved. No saved activity is removed."
            : "No saved activity is removed and your profile link stays the same."}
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

  // A first upload needs no explaining.
  return null;
}
