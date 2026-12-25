"use client";

import { Group, SwitchRow } from "../../_components/controls";
import { COMPARE_INFO } from "../../_components/PhotoChoices";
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
      {(summary.photos > 0 || summary.company) && (
        <Group title="Include">
          {summary.photos > 0 && (
            <SwitchRow
              label="Photos"
              value={plural(summary.photos, "photo")}
              info={COMPARE_INFO}
              checked={consent.photos}
              onChange={(photos) => onConsent({ ...consent, photos })}
            />
          )}
          {summary.company && (
            <SwitchRow
              label="Company"
              value={summary.company}
              checked={consent.work}
              onChange={(work) => onConsent({ ...consent, work })}
            />
          )}
        </Group>
      )}
    </>
  );
}
