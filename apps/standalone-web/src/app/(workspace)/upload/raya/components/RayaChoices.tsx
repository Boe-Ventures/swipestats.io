"use client";

import { Group, SwitchRow } from "../../_components/controls";
import {
  plural,
  type RayaConsent,
  type RayaUploadSummary,
} from "../raya-upload-summary";

/** What of the file to send. */
export function RayaChoices({
  summary,
  consent,
  onConsent,
}: {
  summary: RayaUploadSummary;
  consent: RayaConsent;
  onConsent: (consent: RayaConsent) => void;
}) {
  return (
    <>
      {(summary.photos > 0 || summary.job) && (
        <Group title="Include">
          {summary.photos > 0 && (
            <SwitchRow
              label="Photos"
              value={plural(summary.photos, "photo")}
              checked={consent.photos}
              onChange={(photos) => onConsent({ ...consent, photos })}
            />
          )}
          {summary.job && (
            <SwitchRow
              label="Work"
              value={summary.job}
              checked={consent.work}
              onChange={(work) => onConsent({ ...consent, work })}
            />
          )}
        </Group>
      )}
    </>
  );
}
