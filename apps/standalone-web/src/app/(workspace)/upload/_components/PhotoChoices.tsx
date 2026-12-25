"use client";

import type { PhotoChoice } from "@/lib/interfaces/PhotoChoice";

import { Group, SwitchRow } from "./controls";

/** Which versions of the photos to send: blurred, originals, both or none. */
export function PhotoChoices({
  title,
  choice,
  onChoice,
  originalsInfo,
}: {
  /** What the file holds, for example "9 photos". */
  title: string;
  choice: PhotoChoice;
  onChoice: (choice: PhotoChoice) => void;
  originalsInfo?: string;
}) {
  const { blurred, originals } = choice;
  return (
    <Group title={title}>
      <SwitchRow
        label="Faces blurred"
        value="Others can see these"
        checked={blurred}
        onChange={(next) => onChoice({ blurred: next, originals })}
      />
      <SwitchRow
        label="Originals"
        value="Not shown to others"
        info={originalsInfo}
        checked={originals}
        onChange={(next) => onChoice({ blurred, originals: next })}
      />
    </Group>
  );
}
