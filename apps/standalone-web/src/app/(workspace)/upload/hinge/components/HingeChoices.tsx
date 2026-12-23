"use client";

import type { HingeConsentState } from "@/lib/interfaces/HingeConsent";

import { Group, SwitchRow } from "../../_components/controls";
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
      {(media || work) && (
        <Group title="Include">
          {media && (
            <SwitchRow
              label={summary.videos > 0 ? "Photos and videos" : "Photos"}
              value={media}
              checked={consent.sharePhotos}
              onChange={(sharePhotos) => onConsent({ ...consent, sharePhotos })}
            />
          )}
          {work && (
            <SwitchRow
              label="Work"
              value={work}
              checked={consent.shareWorkInfo}
              onChange={(shareWorkInfo) =>
                onConsent({ ...consent, shareWorkInfo })
              }
            />
          )}
        </Group>
      )}
    </>
  );
}
