"use client";

import { Group, Segmented } from "./controls";

export type GenderAnswer = {
  gender: "M" | "F" | "Other" | null;
  /** "More" means everyone, as Tinder stores it. */
  seeking: "M" | "F" | "More" | null;
};

export const NO_GENDER_ANSWER: GenderAnswer = { gender: null, seeking: null };

/** Asked in every app when the export doesn't say it. */
export function GenderQuestion({
  answer,
  onAnswer,
  askSeeking = true,
}: {
  answer: GenderAnswer;
  onAnswer: (answer: GenderAnswer) => void;
  /** Raya has no such setting. */
  askSeeking?: boolean;
}) {
  return (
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
      {askSeeking && (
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
      )}
    </Group>
  );
}
