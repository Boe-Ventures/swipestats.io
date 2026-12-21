"use client";

import Link from "next/link";
import { CircleAlert, Info } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { TinderConsentState } from "@/lib/interfaces/TinderConsent";

import type {
  GenderAnswer,
  TinderUploadSummary,
} from "../tinder-upload-summary";
import { nf } from "../tinder-upload-summary";
import { Tick, UploadStep } from "../../_components/UploadStep";
import type { SubmitPhase } from "./useTinderSubmit";

import { Group, Segmented, SwitchRow } from "../../_components/controls";

const plural = (n: number, word: string) =>
  `${nf.format(n)} ${word}${n === 1 ? "" : "s"}`;

export function CheckStep({
  ready,
  notice,
  askGender,
  answer,
  onAnswer,
  summary,
  consent,
  onConsent,
  blockedReason,
  submitLabel,
  onSubmit,
  phase,
  error,
  blurredCount,
}: {
  /** False until the file is read and the saved profile looked up. */
  ready: boolean;
  notice: ReactNode;
  askGender: boolean;
  answer: GenderAnswer;
  onAnswer: (answer: GenderAnswer) => void;
  summary: TinderUploadSummary | null;
  consent: TinderConsentState;
  onConsent: (consent: TinderConsentState) => void;
  /** Why the button is off, or null when it can be pressed. */
  blockedReason: string | null;
  submitLabel: string;
  onSubmit: () => void;
  phase: SubmitPhase;
  error: string | null;
  /** Face-blurred photo copies that go up after the profile is saved. */
  blurredCount: number;
}) {
  if (!ready || !summary) {
    return <UploadStep n={3} state="todo" title="Check and upload" />;
  }

  const sending = phase !== "idle";

  return (
    <UploadStep n={3} state="active" title="Check and upload">
      <div className="flex flex-col gap-5">
        {notice}

        {askGender && (
          <Group
            title="Confirm your gender"
            hint="Tinder exports it as unknown, so we ask. It decides who you are compared with."
          >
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

        {(summary.photos > 0 || summary.jobs > 0) && (
          <Group
            title="Include"
            hint="Off means it's removed before upload. Education is always included."
          >
            {summary.photos > 0 && (
              <SwitchRow
                label="Profile photos"
                value={plural(summary.photos, "photo")}
                checked={consent.photos}
                onChange={(photos) => onConsent({ ...consent, photos })}
              />
            )}
            {summary.jobs > 0 && (
              <SwitchRow
                label="Work"
                value={plural(summary.jobs, "job")}
                checked={consent.work}
                onChange={(work) => onConsent({ ...consent, work })}
              />
            )}
          </Group>
        )}

        <label className="flex cursor-pointer items-center gap-2.5 text-sm">
          <Checkbox
            checked={consent.terms}
            onCheckedChange={(terms) =>
              onConsent({ ...consent, terms: terms === true })
            }
          />
          <span>
            I agree to the{" "}
            <Link
              href="/tos"
              target="_blank"
              className="text-primary font-semibold"
            >
              Terms
            </Link>{" "}
            and{" "}
            <Link
              href="/privacy"
              target="_blank"
              className="text-primary font-semibold"
            >
              Privacy Policy
            </Link>
            .
          </span>
        </label>

        {error && (
          <div
            role="alert"
            className="flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-[21px] dark:border-red-900 dark:bg-red-950/40"
          >
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-red-600" />
            <div>
              <p className="font-semibold">The upload didn&apos;t finish</p>
              <p className="text-muted-foreground">{error}</p>
            </div>
          </div>
        )}

        {sending ? (
          <div className="flex flex-col gap-3 rounded-xl border bg-gray-50 p-4 dark:bg-transparent">
            <ul className="flex flex-col gap-2.5">
              <Tick
                state={
                  phase === "session" || phase === "uploading" ? "run" : "ok"
                }
              >
                {phase === "session"
                  ? "Starting a guest session"
                  : "Uploading the cleaned file"}
              </Tick>
              <Tick
                state={
                  phase === "processing"
                    ? "run"
                    : phase === "photos" || phase === "opening"
                      ? "ok"
                      : "wait"
                }
              >
                Processing {nf.format(summary.days)} days of activity
              </Tick>
              {blurredCount > 0 && (
                <Tick
                  state={
                    phase === "photos"
                      ? "run"
                      : phase === "opening"
                        ? "ok"
                        : "wait"
                  }
                >
                  Saving {plural(blurredCount, "face-blurred photo")}
                </Tick>
              )}
              <Tick state={phase === "opening" ? "run" : "wait"}>
                Opening your insights
              </Tick>
            </ul>
            <p className="text-muted-foreground text-[13px]">
              Keep this tab open. It usually takes under a minute.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {/* The panel sits below on phones, so restate what goes up. */}
            <p className="text-muted-foreground text-[13px] lg:hidden">
              {`Uploads ${nf.format(summary.days)} days, ${nf.format(summary.matches)} matches and ${nf.format(summary.messagesSent + summary.matchMessages)} messages. Details below.`}
            </p>
            <Button
              size="lg"
              className="w-full"
              disabled={!!blockedReason}
              onClick={onSubmit}
            >
              {submitLabel}
            </Button>
            {blockedReason && (
              <p className="text-muted-foreground flex items-center gap-1.5 text-[13px]">
                <Info className="size-3.5 shrink-0" />
                {blockedReason}
              </p>
            )}
          </div>
        )}
      </div>
    </UploadStep>
  );
}
