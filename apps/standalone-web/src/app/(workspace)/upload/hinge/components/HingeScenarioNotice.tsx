import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

import {
  AddsToProfile,
  HistoryTimeline,
  Notice,
  type Range,
} from "../../_components/Notice";
import type { HingeUploadScenario } from "./useHingeSubmit";

/** What the saved history lookup found, for the "adds to" notice. */
export type SavedHistory =
  | { state: "loading" }
  | { state: "error" }
  | { state: "ready"; newDays: number; range: Range | null };

export function HingeScenarioNotice({
  scenario,
  file,
  history,
  savedHingeId,
  identityMismatch,
  guestChoice,
}: {
  scenario: HingeUploadScenario;
  file: Range;
  history: SavedHistory | null;
  savedHingeId: string | null;
  identityMismatch: boolean;
  /** Set when a guest already has a Hinge upload. */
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
      <Notice tone="tint" title="You already added Hinge data">
        <p className="text-muted-foreground">
          Make a free account to keep it and add this file, or replace it.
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

  const ready = history?.state === "ready" ? history : null;
  // An older account that was joined before is in the saved history already.
  if (savedHingeId && (scenario === "same_hingeId" || ready?.newDays === 0)) {
    return (
      <AddsToProfile
        app="hinge"
        profileId={savedHingeId}
        saved={ready?.range ?? null}
        file={file}
        newDays={ready?.newDays ?? null}
        checking={history?.state === "loading"}
      />
    );
  }

  if (scenario === "different_hingeId") {
    const range = history?.state === "ready" ? history.range : null;
    return (
      <Notice tone="tint" title="This merges two Hinge accounts">
        <p className="text-muted-foreground">
          Your saved profile is from a different Hinge account. Both histories
          are kept, and the newer account&apos;s profile is the one you see.
        </p>
        {range && <HistoryTimeline saved={range} file={file} />}
      </Notice>
    );
  }

  // A first upload needs no explaining.
  return null;
}
