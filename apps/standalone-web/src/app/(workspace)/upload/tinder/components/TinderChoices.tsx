"use client";

import type { TinderConsentState } from "@/lib/interfaces/TinderConsent";

import { Group, Segmented, SwitchRow } from "../../_components/controls";
import { PhotoChoices } from "../../_components/PhotoChoices";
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

      {summary.photos > 0 && (
        <PhotoChoices
          title={plural(summary.photos, "photo")}
          choice={consent}
          originalsInfo="You can use these in Profile Compare. Others only see them if you share your comparison."
          onChoice={(choice) => onConsent({ ...consent, ...choice })}
        />
      )}
      {summary.company && (
        <Group title="Include">
          <SwitchRow
            label="Company"
            value={summary.company}
            checked={consent.work}
            onChange={(work) => onConsent({ ...consent, work })}
          />
        </Group>
      )}
    </>
  );
}
