"use client";

import type { HingeConsentState } from "@/lib/interfaces/HingeConsent";

import { Group, SwitchRow } from "../../_components/controls";
import { PhotoChoices } from "../../_components/PhotoChoices";
import { plural, type HingeUploadSummary } from "../hinge-upload-summary";

function mediaLabel(summary: HingeUploadSummary) {
  const bits = [
    summary.photos > 0 ? plural(summary.photos, "photo") : null,
    summary.videos > 0 ? plural(summary.videos, "video") : null,
  ].filter(Boolean);
  return bits.join(", ");
}

/** What of the file to send. */
export function HingeChoices({
  summary,
  consent,
  onConsent,
}: {
  summary: HingeUploadSummary;
  consent: HingeConsentState;
  onConsent: (consent: HingeConsentState) => void;
}) {
  const media = mediaLabel(summary);
  const work = summary.job;
  return (
    <>
      {media && (
        <PhotoChoices
          title={media}
          choice={consent}
          onChoice={(choice) => onConsent({ ...consent, ...choice })}
        />
      )}
      {work && (
        <Group title="Include">
          <SwitchRow
            label="Work"
            value={work}
            checked={consent.shareWorkInfo}
            onChange={(shareWorkInfo) =>
              onConsent({ ...consent, shareWorkInfo })
            }
          />
        </Group>
      )}
    </>
  );
}
