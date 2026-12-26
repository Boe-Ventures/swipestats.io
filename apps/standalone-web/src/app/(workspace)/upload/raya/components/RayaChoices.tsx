"use client";

import { Group, SwitchRow } from "../../_components/controls";
import {
  GenderQuestion,
  type GenderAnswer,
} from "../../_components/GenderQuestion";
import { PhotoChoices } from "../../_components/PhotoChoices";
import {
  plural,
  type RayaConsent,
  type RayaUploadSummary,
} from "../raya-upload-summary";

/** What of the file to send. */
export function RayaChoices({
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
  summary: RayaUploadSummary;
  consent: RayaConsent;
  onConsent: (consent: RayaConsent) => void;
}) {
  return (
    <>
      {askGender && (
        <GenderQuestion
          answer={answer}
          onAnswer={onAnswer}
          askSeeking={false}
        />
      )}
      {summary.photos > 0 && (
        <PhotoChoices
          title={plural(summary.photos, "photo")}
          choice={consent}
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
