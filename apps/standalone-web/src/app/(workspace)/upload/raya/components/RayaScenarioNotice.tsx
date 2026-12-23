import Link from "next/link";
import { format } from "date-fns";

import { HistoryTimeline, Notice, type Range } from "../../_components/Notice";

/**
 * Raya has one profile per account. An upload either creates it or replaces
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

  // A first upload needs no explaining.
  return null;
}
