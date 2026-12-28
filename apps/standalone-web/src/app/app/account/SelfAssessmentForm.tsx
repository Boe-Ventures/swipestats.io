"use client";

import { useEffect, useState } from "react";
import { Slider } from "@base-ui/react/slider";
import { useDomain } from "@/domain/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSaveGroupEntry } from "./save-group";
import { SaveStatus, SettingRow } from "./settings-ui";

export function SelfAssessmentForm() {
  const domain = useDomain();
  const queryClient = useQueryClient();
  const { data: user } = useQuery(domain.user.me.queryOptions());

  const [currentHotness, setCurrentHotness] = useState(5);
  const [currentHappiness, setCurrentHappiness] = useState(5);
  const [touched, setTouched] = useState(false);

  const updateSelfAssessment = useMutation(
    domain.user.updateSelfAssessment.mutationOptions({
      onSuccess: () => {
        void queryClient.invalidateQueries(domain.user.me.queryOptions());
      },
    }),
  );

  // Update local state when user data loads
  useEffect(() => {
    if (user) {
      if (user.currentHotness) setCurrentHotness(user.currentHotness);
      if (user.currentHappiness) setCurrentHappiness(user.currentHappiness);
    }
  }, [user]);

  const save = () => {
    updateSelfAssessment.mutate({
      currentHotness,
      currentHappiness,
    });
  };

  // Only after a slider moves, so the 5/10 shown for a never-set score is not
  // saved along with another form in the card.
  const dirty =
    touched &&
    !!user &&
    (currentHotness !== user.currentHotness ||
      currentHappiness !== user.currentHappiness);

  useSaveGroupEntry({ dirty, pending: updateSelfAssessment.isPending, save });

  return (
    <SettingRow
      label="Self-assessment"
      description="How you rate yourself, next to how you actually do."
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
        className="flex max-w-[420px] flex-col gap-3.5"
      >
        <ScoreSlider
          label="Hotness"
          value={currentHotness}
          onChange={(value) => {
            setTouched(true);
            setCurrentHotness(value);
          }}
        />
        <ScoreSlider
          label="Happiness"
          value={currentHappiness}
          onChange={(value) => {
            setTouched(true);
            setCurrentHappiness(value);
          }}
        />
        <SaveStatus
          success={updateSelfAssessment.isSuccess}
          error={updateSelfAssessment.error}
          successText="Self-assessment updated."
        />
      </form>
    </SettingRow>
  );
}

function ScoreSlider({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <Slider.Root
      value={value}
      onValueChange={onChange}
      min={1}
      max={10}
      step={1}
      className="flex items-center gap-3.5"
    >
      <Slider.Label className="text-muted-foreground w-20 shrink-0 text-[13px]">
        {label}
      </Slider.Label>
      <Slider.Control className="flex h-5 flex-1 cursor-pointer touch-none items-center select-none">
        <Slider.Track className="bg-muted relative h-1.5 w-full rounded-full">
          <Slider.Indicator className="bg-primary rounded-full" />
          <Slider.Thumb className="bg-background border-primary focus-visible:ring-ring/50 size-4 rounded-full border-2 shadow-xs outline-none focus-visible:ring-[3px]" />
        </Slider.Track>
      </Slider.Control>
      <span className="ss-mono w-10 shrink-0 text-right text-[13px]">
        {value}/10
      </span>
    </Slider.Root>
  );
}
