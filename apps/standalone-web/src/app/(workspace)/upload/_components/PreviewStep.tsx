"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowRight, CircleAlert, Info } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/components/ui/lib/utils";

import { PhotoStrip, type UploadPhoto } from "./PhotoStrip";
import type { PhotoBlur } from "./photosDetail";
import { Tick, type TickState } from "./Tick";

const nf = new Intl.NumberFormat("en-US");

const PHASES = [
  "session",
  "uploading",
  "processing",
  "photos",
  "opening",
] as const;

export type UploadPhase = "idle" | (typeof PHASES)[number];

const card =
  "bg-card overflow-hidden rounded-[20px] border @4xl/main:rounded-3xl";

/** The last step: the preview gives way, so nothing can change underneath. */
function Uploading({
  phase,
  days,
  blurredCount,
  photos,
}: {
  phase: (typeof PHASES)[number];
  days: number;
  blurredCount: number;
  photos: ReactNode;
}) {
  // Closing the tab now can lose the upload.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  const at = PHASES.indexOf(phase);
  const state = (step: (typeof PHASES)[number]): TickState => {
    const own = PHASES.indexOf(step);
    return at > own ? "ok" : at === own ? "run" : "wait";
  };
  return (
    <div
      className={cn(
        card,
        "grid grid-cols-[minmax(0,1fr)] items-center gap-6 p-4.5 @2xl/main:p-6 @4xl/main:gap-12 @4xl/main:p-10",
        photos && "@4xl/main:grid-cols-2",
      )}
    >
      <ul
        aria-live="polite"
        className="flex flex-col gap-4 [&>li]:text-base [&>li]:leading-6 [&>li>svg]:mt-[3px] [&>li>svg]:size-4.5"
      >
        <Tick state={phase === "session" ? "run" : state("uploading")}>
          Sending your data
        </Tick>
        <Tick state={state("processing")}>
          Processing {nf.format(days)} {days === 1 ? "day" : "days"} of activity
        </Tick>
        {blurredCount > 0 && (
          <Tick state={state("photos")}>
            Saving {blurredCount} face-blurred{" "}
            {blurredCount === 1 ? "photo" : "photos"}
          </Tick>
        )}
        <Tick state={state("opening")}>Opening your insights</Tick>
      </ul>
      <div className="flex flex-col gap-3.5">
        {photos}
        <p className="text-muted-foreground text-sm">
          Keep this tab open. It usually takes under a minute.
        </p>
      </div>
    </div>
  );
}

/**
 * The steps after the file: what's in it and what of it to send, then the
 * upload.
 */
export function PreviewStep({
  fileName,
  days,
  onChangeFile,
  photos,
  blur,
  onBrokenPhoto,
  preview,
  children,
  terms,
  onTerms,
  blockedReason,
  submitLabel,
  onSubmit,
  phase,
  error,
  blurredCount = 0,
  originalsOnly = false,
}: {
  fileName: string | undefined;
  days: number;
  onChangeFile: () => void;
  /** The photos that go up with the current choices. */
  photos: UploadPhoto[];
  blur: PhotoBlur;
  onBrokenPhoto: (url: string) => void;
  /** What else the file holds. */
  preview: ReactNode;
  /** The app's notices, questions and choices, above the terms. */
  children: ReactNode;
  terms: boolean;
  onTerms: (terms: boolean) => void;
  /** Why the button is off, or null when it can be pressed. */
  blockedReason: string | null;
  submitLabel: string;
  onSubmit: () => void;
  phase: UploadPhase;
  error: string | null;
  /** Face-blurred photo copies that go up after the profile is saved. */
  blurredCount?: number;
  /** No blurred copies go up, so the preview shows the photos as they are. */
  originalsOnly?: boolean;
}) {
  const strip = photos.length > 0 && (
    <PhotoStrip
      photos={photos}
      onBroken={onBrokenPhoto}
      blurred={originalsOnly ? null : blur.photos}
    />
  );

  if (phase !== "idle") {
    return (
      <Uploading
        phase={phase}
        days={days}
        blurredCount={blurredCount}
        photos={strip}
      />
    );
  }

  return (
    <div
      className={cn(
        card,
        "grid grid-cols-[minmax(0,1fr)] @4xl/main:grid-cols-[minmax(0,1fr)_380px] @4xl/main:grid-rows-[auto_1fr]",
      )}
    >
      <div className="flex items-center justify-between gap-3 px-4.5 pt-4.5 text-sm @2xl/main:px-6 @2xl/main:pt-6 @4xl/main:col-start-2 @4xl/main:mx-7 @4xl/main:border-b @4xl/main:px-0 @4xl/main:pt-7 @4xl/main:pb-5">
        <span className="text-muted-foreground min-w-0 truncate">
          {fileName}
        </span>
        <button
          type="button"
          onClick={onChangeFile}
          className="text-primary shrink-0 font-semibold hover:underline"
        >
          Change file
        </button>
      </div>
      <div className="@container flex min-w-0 flex-col gap-5 p-4.5 @2xl/main:p-6 @4xl/main:col-start-1 @4xl/main:row-span-2 @4xl/main:row-start-1 @4xl/main:border-r @4xl/main:px-8 @4xl/main:py-7">
        {strip}
        {preview}
      </div>
      <div className="flex min-w-0 flex-col gap-6 border-t p-4.5 @2xl/main:p-6 @4xl/main:col-start-2 @4xl/main:border-t-0 @4xl/main:p-7 @4xl/main:pt-6">
        {children}
        <label className="flex cursor-pointer items-start gap-2.5 text-sm">
          <Checkbox
            className="mt-0.5"
            checked={terms}
            onCheckedChange={(checked) => onTerms(checked === true)}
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
        <div className="flex flex-col gap-2">
          <Button
            size="lg"
            className="w-full"
            disabled={!!blockedReason}
            onClick={onSubmit}
          >
            {submitLabel}
            <ArrowRight />
          </Button>
          {blockedReason && (
            <p className="text-muted-foreground flex items-start gap-1.5 text-[13px] leading-[18px]">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              {blockedReason}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/** Who the file is about: the headline of the preview. */
export function PreviewProfile({
  who,
  since,
  work,
}: {
  who: string;
  since?: string;
  work?: string | null;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p className="text-foreground text-[26px] leading-8 font-bold tracking-[-0.03em]">
          {who}
        </p>
        {since && (
          <p className="text-muted-foreground font-mono text-xs">{since}</p>
        )}
      </div>
      {work && <p className="text-muted-foreground text-sm">{work}</p>}
    </div>
  );
}

/** The file's main counts, side by side. */
export function PreviewFigures({
  items,
}: {
  items: { one: string; many: string; value: number }[];
}) {
  return (
    <dl className="grid grid-cols-4 gap-2 border-y py-3.5 @md:py-4.5">
      {items.map(({ one, many, value }) => (
        <div key={many} className="flex min-w-0 flex-col-reverse">
          <dt className="text-muted-foreground text-[13px] @md:text-sm">
            {value === 1 ? one : many}
          </dt>
          <dd className="text-foreground text-xl leading-7 font-bold tracking-[-0.035em] tabular-nums @md:text-[28px] @md:leading-[34px]">
            {nf.format(value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** The rest of the file, one line per kind of data. */
export function PreviewLines({
  lines,
}: {
  lines: ({ title: string; detail: string } | null | false)[];
}) {
  return (
    <dl className="-my-3 divide-y text-sm leading-5">
      {lines.map(
        (line) =>
          line && (
            <div
              key={line.title}
              className="flex flex-col gap-x-6 py-3 @md:flex-row @md:justify-between"
            >
              <dt className="text-foreground shrink-0 font-semibold">
                {line.title}
              </dt>
              <dd className="text-muted-foreground text-pretty @md:text-right">
                {line.detail}
              </dd>
            </div>
          ),
      )}
    </dl>
  );
}
