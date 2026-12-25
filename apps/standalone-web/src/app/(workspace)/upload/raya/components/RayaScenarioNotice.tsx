import { AddsToProfile, Notice, type Range } from "../../_components/Notice";

/**
 * Raya has one profile per account. An upload either creates it or adds to
 * the saved one, so the scenario comes from the account's saved Raya profile.
 */
export type RayaScenario =
  | { kind: "new" }
  | { kind: "update"; saved: Range; rayaId: string; newDays: number }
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
      <AddsToProfile
        app="raya"
        profileId={scenario.rayaId}
        saved={scenario.saved}
        file={file}
        newDays={scenario.newDays}
      />
    );
  }

  // A first upload needs no explaining.
  return null;
}
