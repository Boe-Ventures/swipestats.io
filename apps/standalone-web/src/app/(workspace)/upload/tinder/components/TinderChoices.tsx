"use client";

import type { TinderConsentState } from "@/lib/interfaces/TinderConsent";

import { Group, Segmented, SwitchRow } from "../../_components/controls";
import {
  plural,
  type GenderAnswer,
  type TinderUploadSummary,
} from "../tinder-upload-summary";

/** What of the file to send. */
export function TinderChoices({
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
  summary: TinderUploadSummary;
  consent: TinderConsentState;
  onConsent: (consent: TinderConsentState) => void;
}) {
  return (
    <>
      {askGender && (
        <Group title="Confirm your gender">
          <Segmented
            label="You are"
            value={answer.gender}
            onChange={(gender) => onAnswer({ ...answer, gender })}
            options={[
              { value: "M", label: "Man" },
              { value: "F", label: "Woman" },
              { value: "Other", label: "Other" },
            ]}
          />
          <Segmented
            label="Looking for"
            value={answer.seeking}
            onChange={(seeking) => onAnswer({ ...answer, seeking })}
            options={[
              { value: "M", label: "Men" },
              { value: "F", label: "Women" },
              { value: "More", label: "Everyone" },
            ]}
          />
        </Group>
      )}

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
          {summary.photos > 0 && consent.photos && (
            <SwitchRow
              label="Originals"
              value="Unblurred, for you"
              checked={consent.originals}
              onChange={(originals) => onConsent({ ...consent, originals })}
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
