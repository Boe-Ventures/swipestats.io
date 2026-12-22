import Link from "next/link";
import { format } from "date-fns";

import { HistoryTimeline, Notice, type Range } from "../../_components/Notice";

/**
 * Raya has one profile per account. An upload either creates it or replaces
 * the saved one, so the scenario comes from the account's saved Raya profile.
 */
export type RayaScenario =
  | { kind: "new"; hasSession: boolean; isGuest: boolean }
  | { kind: "update"; saved: Range; rayaId: string }
  | { kind: "other_account" };

export function RayaScenarioNotice({
  scenario,
  file,
}: {
  scenario: RayaScenario;
  file: Range;
}) {
  const when = (d: Date) => format(d, "MMM d, yyyy");

  if (scenario.kind === "other_account") {
    return (
      <Notice tone="error" title="This export is from a different Raya account">
        <p className="text-muted-foreground">
          Your account already has a Raya profile from another export. Check
          that this is your own export, or contact support to replace it.
        </p>
      </Notice>
    );
  }

  if (scenario.kind === "update") {
    const endsEarlier = file.last < scenario.saved.last;
    return (
      <Notice tone="tint" title="This updates your Raya profile">
        <p className="text-muted-foreground">
          This export replaces your saved Raya history. Your profile link stays
          the same.
        </p>
        <HistoryTimeline saved={scenario.saved} file={file} />
        {endsEarlier && (
          <p className="text-foreground mt-2.5">
            {`This file ends ${when(file.last)}, before your saved history does. Days after that would be removed.`}
          </p>
        )}
        <Link
          href={`/app/insights/raya/${scenario.rayaId}`}
          className="text-primary mt-2 inline-block font-semibold hover:underline"
        >
          Just want to look? Open your insights
        </Link>
      </Notice>
    );
  }

  if (!scenario.hasSession || scenario.isGuest) {
    return (
      <Notice tone="soft" title="This creates a new profile">
        <p className="text-muted-foreground">
          {scenario.hasSession
            ? "It goes into your guest session on this browser."
            : "You're not signed in, so it goes into a guest session on this browser."}
        </p>
        <Link
          href="/signin?returnTo=%2Fupload%2Fraya"
          className="text-primary mt-1.5 inline-block font-semibold hover:underline"
        >
          Have an account? Sign in first
        </Link>
      </Notice>
    );
  }
  return (
    <Notice tone="soft" title="This adds Raya to your account">
      <p className="text-muted-foreground">
        Your Raya insights open as soon as the upload is processed.
      </p>
    </Notice>
  );
}
