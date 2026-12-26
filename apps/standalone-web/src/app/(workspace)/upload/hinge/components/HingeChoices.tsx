"use client";

import type { HingeConsentState } from "@/lib/interfaces/HingeConsent";

import { Group, SwitchRow } from "../../_components/controls";
import {
  GenderQuestion,
  type GenderAnswer,
} from "../../_components/GenderQuestion";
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
  askGender,
  answer,
  onAnswer,
  summary,
  consent,
  onConsent,
}: {
  askGender: boolean;
  answer: GenderAnswer;
  onAnswer: (answer: GenderAnswer) => void;
  summary: HingeUploadSummary;
  consent: HingeConsentState;
  onConsent: (consent: HingeConsentState) => void;
}) {
  const media = mediaLabel(summary);
  return (
    <>
      {askGender && <GenderQuestion answer={answer} onAnswer={onAnswer} />}
      {media && (
        <PhotoChoices
          title={media}
          choice={consent}
          onChoice={(choice) => onConsent({ ...consent, ...choice })}
        />
      )}
      {summary.company && (
        <Group title="Include">
          <SwitchRow
            label="Company"
            value={summary.company}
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
