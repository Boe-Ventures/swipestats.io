"use client";

import Link from "next/link";
import { CircleAlert, Info } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { HingeConsentState } from "@/lib/interfaces/HingeConsent";

import { Group, SwitchRow } from "../../_components/controls";
import { Tick, UploadStep } from "../../_components/UploadStep";
import {
  nf,
  plural,
  shortSummary,
  type HingeUploadSummary,
} from "../hinge-upload-summary";
import type { SubmitPhase } from "./useHingeSubmit";

function mediaLabel(summary: HingeUploadSummary) {
  const bits = [
    summary.photos > 0 ? plural(summary.photos, "photo") : null,
    summary.videos > 0 ? plural(summary.videos, "video") : null,
  ].filter(Boolean);
  return bits.join(", ");
}

function workLabel(summary: HingeUploadSummary) {
  const bits = [
    summary.hasJobTitle ? "job title" : null,
    summary.workplaces > 0 ? plural(summary.workplaces, "workplace") : null,
  ].filter(Boolean);
  return bits.join(", ");
}

export function HingeCheckStep({
  ready,
  notice,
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
  /** False until the export is read and the saved profile looked up. */
  ready: boolean;
  notice: ReactNode;
  summary: HingeUploadSummary | null;
  consent: HingeConsentState;
  onConsent: (consent: HingeConsentState) => void;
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
  const media = mediaLabel(summary);
  const work = workLabel(summary);

  return (
    <UploadStep n={3} state="active" title="Check and upload">
      <div className="flex flex-col gap-5">
        {notice}

        {(media || work) && (
          <Group
            title="Include"
            hint="Off means it's removed before upload. School is always included."
          >
            {media && (
              <SwitchRow
                label="Profile photos and videos"
                value={media}
                checked={consent.sharePhotos}
                onChange={(sharePhotos) =>
                  onConsent({ ...consent, sharePhotos })
                }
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
            {/* On phones the panel sits below the card, so say what's sent. */}
            <p className="text-muted-foreground text-[13px] lg:hidden">
              {shortSummary(summary)} · see details below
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
