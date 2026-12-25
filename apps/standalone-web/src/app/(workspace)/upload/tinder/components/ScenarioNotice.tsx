import {
  AddsToProfile,
  HistoryTimeline,
  Notice,
  type Range,
} from "../../_components/Notice";
import type { UploadScenario } from "./useTinderSubmit";

export function ScenarioNotice({
  scenario,
  saved,
  file,
  savedTinderId,
  newDays,
  identityMismatch,
}: {
  scenario: UploadScenario;
  saved: Range | null;
  file: Range;
  savedTinderId: string | null;
  /** Days in the file outside the saved history, when known. */
  newDays: number | null;
  identityMismatch: boolean;
}) {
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

  // An older account that was joined before is in the saved history already.
  if (savedTinderId && (scenario === "same_tinderId" || newDays === 0)) {
    return (
      <AddsToProfile
        app="tinder"
        profileId={savedTinderId}
        saved={saved}
        file={file}
        newDays={newDays}
      />
    );
  }

  if (scenario === "different_tinderId") {
    return (
      <Notice tone="tint" title="This merges two Tinder accounts">
        <p className="text-muted-foreground">
          Your saved profile is from a different Tinder account. Both histories
          are kept, and the newer account&apos;s profile is the one you see.
        </p>
        {saved && <HistoryTimeline saved={saved} file={file} />}
      </Notice>
    );
  }

  // A first upload needs no explaining.
  return null;
}
