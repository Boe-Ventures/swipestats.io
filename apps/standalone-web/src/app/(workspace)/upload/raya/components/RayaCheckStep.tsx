"use client";

import Link from "next/link";
import { CircleAlert, Info } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

import { Group, SwitchRow } from "../../_components/controls";
import { Tick, UploadStep } from "../../_components/UploadStep";
import {
  nf,
  plural,
  type RayaConsent,
  type RayaUploadSummary,
} from "../raya-upload-summary";
import type { SubmitPhase } from "./useRayaSubmit";

export function RayaCheckStep({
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
}: {
  /** False until the file is read and the saved profile looked up. */
  ready: boolean;
  notice: ReactNode;
  summary: RayaUploadSummary | null;
  consent: RayaConsent;
  onConsent: (consent: RayaConsent) => void;
  /** Why the button is off, or null when it can be pressed. */
  blockedReason: string | null;
  submitLabel: string;
  onSubmit: () => void;
  phase: SubmitPhase;
  error: string | null;
}) {
  if (!ready || !summary) {
    return <UploadStep n={3} state="todo" title="Check and upload" />;
  }

  const sending = phase !== "idle";
  // On phones the panel sits below the card, so the button gets a recap.
  const recap = [
    plural(summary.days, "day"),
    `${nf.format(summary.matches)} ${summary.matches === 1 ? "match" : "matches"}`,
    consent.photos && summary.photos > 0
      ? plural(summary.photos, "photo")
      : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <UploadStep n={3} state="active" title="Check and upload">
      <div className="flex flex-col gap-5">
        {notice}

        {(summary.photos > 0 || summary.workFields > 0) && (
          <Group
            title="Include"
            hint="Off means it's removed before upload. Your city and Raya status are always included."
          >
            {summary.photos > 0 && (
              <SwitchRow
                label="Profile photos"
                value={plural(summary.photos, "photo")}
                checked={consent.photos}
                onChange={(photos) => onConsent({ ...consent, photos })}
              />
            )}
            {summary.workFields > 0 && (
              <SwitchRow
                label="Occupation and company"
                value={plural(summary.workFields, "field")}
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
                    : phase === "opening"
                      ? "ok"
                      : "wait"
                }
              >
                Processing {nf.format(summary.days)} days of activity
              </Tick>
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
            <p className="text-muted-foreground text-[13px] lg:hidden">
              Sends {recap}.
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
