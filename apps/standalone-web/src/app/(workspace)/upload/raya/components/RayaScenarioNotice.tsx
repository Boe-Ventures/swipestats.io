import Link from "next/link";

import { HistoryTimeline, Notice, type Range } from "../../_components/Notice";

/**
 * Raya has one profile per account. An upload either creates it or adds to
 * the saved one, so the scenario comes from the account's saved Raya profile.
 */
export type RayaScenario =
  | { kind: "new" }
  | { kind: "update"; saved: Range; rayaId: string }
  | { kind: "other_account" };

export function RayaScenarioNotice({
  scenario,
  file,
}: {
  scenario: RayaScenario;
  file: Range;
}) {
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
    return (
      <Notice tone="tint" title="This adds to your Raya profile">
        <p className="text-muted-foreground">
          No saved activity is removed and your profile link stays the same.
        </p>
        <HistoryTimeline saved={scenario.saved} file={file} />
        <Link
          href={`/app/insights/raya/${scenario.rayaId}`}
          className="text-primary mt-2 inline-block font-semibold hover:underline"
        >
          Just want to look? Open your insights
        </Link>
      </Notice>
    );
  }

  // A first upload needs no explaining.
  return null;
}
