"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAnalytics } from "@/contexts/AnalyticsProvider";
import { useDomain } from "@/domain/react";
import { env } from "@/env";
import { includesPhotos } from "@/lib/interfaces/PhotoChoice";
import type { HingeConsentState } from "@/lib/interfaces/HingeConsent";
import { DEFAULT_HINGE_CONSENT } from "@/lib/interfaces/HingeConsent";
import type { SwipestatsHingeProfilePayload } from "@/lib/interfaces/HingeDataJSON";
import {
  getBrowserTimezone,
  getCountryFromTimezone,
} from "@/lib/utils/timezone";
import { authClient } from "@/server/better-auth/client";

import { DevAdminPanel } from "../_components/DevAdminPanel";
import {
  NO_GENDER_ANSWER,
  type GenderAnswer,
} from "../_components/GenderQuestion";
import {
  NO_SAVE_CHOICE,
  saveBlockedReason,
  SavedProfileNotice,
  type Range,
} from "../_components/Notice";
import { useBlurredPhotos } from "../_components/useBlurredPhotos";
import { photosBlockedReason, photosToSend } from "../_components/photosDetail";
import { PreviewStep } from "../_components/PreviewStep";
import { UploadFrame } from "../_components/UploadFrame";
import { HingeChoices } from "./components/HingeChoices";
import { HingeFileStep } from "./components/HingeFileStep";
import { HingePreview } from "./components/HingeSummaryPanel";
import { useHingeFileReader } from "./components/useHingeFileReader";
import { useHingeSubmit } from "./components/useHingeSubmit";
import {
  applyGenderAnswer,
  countNewDays,
  needsGenderAnswer,
  photoList,
  summarizeHingePayload,
  withoutBrokenPhotos,
} from "./hinge-upload-summary";

const NO_PHOTOS: ReadonlySet<string> = new Set();

export function HingeUploadPage({ isDebug }: { isDebug: boolean }) {
  const { trackEvent } = useAnalytics();
  const domain = useDomain();
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const showDevTools = !env.NEXT_PUBLIC_IS_PRODUCTION;

  const [payload, setPayload] = useState<SwipestatsHingeProfilePayload | null>(
    null,
  );
  const [consent, setConsent] = useState<HingeConsentState>(
    DEFAULT_HINGE_CONSENT,
  );
  const [brokenPhotos, setBrokenPhotos] = useState<ReadonlySet<string>>(
    new Set(),
  );
  const [answer, setAnswer] = useState<GenderAnswer>(NO_GENDER_ANSWER);
  const [choice, setChoice] = useState(NO_SAVE_CHOICE);

  const reader = useHingeFileReader((next) => {
    setPayload(next);
    setAnswer(NO_GENDER_ANSWER);
    setChoice(NO_SAVE_CHOICE);
    setBrokenPhotos(new Set());
  });

  const timezone = useMemo(() => getBrowserTimezone(), []);
  const country = useMemo(() => getCountryFromTimezone(timezone), [timezone]);

  const hingeId = payload?.hingeId;
  const signupTime = payload?.anonymizedHingeJson.User.account.signup_time;
  const contextInput = { hingeId, signupTime };
  const {
    data: uploadContext,
    isFetching: contextLoading,
    isError: contextFailed,
    refetch: refetchContext,
  } = useQuery({
    ...domain.hingeProfile.getUploadContext.queryOptions({
      input: contextInput,
    }),
    enabled: !!hingeId,
    staleTime: 60_000,
  });
  useEffect(() => {
    if (hingeId) void refetchContext();
  }, [session?.user.id, hingeId, refetchContext]);

  const scenario = uploadContext?.scenario;
  const savedHingeId = uploadContext?.userProfile?.hingeId ?? null;
  const savedStats = useQuery({
    ...domain.hingeProfile.getWithStats.queryOptions({
      input: { hingeId: savedHingeId ?? "" },
    }),
    enabled: !!savedHingeId,
    retry: false,
    staleTime: 60_000,
  });

  const deleteProfile = useMutation(
    domain.admin.deleteHingeProfile.mutationOptions({
      onSuccess: () => {
        void queryClient.invalidateQueries(
          domain.hingeProfile.getUploadContext.queryOptions({
            input: contextInput,
          }),
        );
        setPayload(null);
        reader.reset();
      },
    }),
  );

  const summary = useMemo(
    () => (payload ? summarizeHingePayload(payload) : null),
    [payload],
  );
  const askGender = payload ? needsGenderAnswer(payload) : false;
  const answered = !askGender || (!!answer.gender && !!answer.seeking);
  // Dead links only matter when the originals go up: the blurred copies come
  // from the export's own files.
  const deadPhotos = consent.originals ? brokenPhotos : NO_PHOTOS;
  const finalPayload = useMemo(
    () =>
      payload
        ? withoutBrokenPhotos(applyGenderAnswer(payload, answer), deadPhotos)
        : null,
    [payload, answer, deadPhotos],
  );

  const fileRange = summary
    ? { first: summary.firstDay, last: summary.lastDay }
    : null;
  const savedDays = savedStats.data?.insights.usage
    .map((day) => day.dateStampRaw)
    .sort();
  const firstSaved = savedDays?.[0];
  const lastSaved = savedDays?.at(-1);
  const savedRange: Range | null =
    firstSaved && lastSaved
      ? {
          first: new Date(`${firstSaved}T00:00:00Z`),
          last: new Date(`${lastSaved}T00:00:00Z`),
        }
      : null;
  const newDays = savedDays
    ? countNewDays(summary?.dayKeys ?? [], savedDays)
    : null;
  // Hinge exports an age but no birth date, so only the person can say whose
  // the other account is.
  const match = !savedHingeId
    ? null
    : scenario === "same_hingeId"
      ? "same_account"
      : "other_account_unsure";

  // The zip's own photo files, matched to the payload by file name (Hinge
  // can give the same photo a .jpeg link and a .jpg file), are face-blurred
  // here; only those copies are shareable.
  const photoSources = finalPayload
    ? photoList(finalPayload).flatMap((photo) => {
        const name = photo.url.split("?")[0]?.split("/").pop() ?? "";
        const file = reader.photoFiles.get(name.replace(/\.[^.]+$/, ""));
        return file ? [{ key: photo.url, file }] : [];
      })
    : [];
  const blur = useBlurredPhotos(photoSources, consent.blurred);
  const photos = finalPayload
    ? photosToSend(photoList(finalPayload), blur, consent)
    : [];

  const submitter = useHingeSubmit({
    payload: finalPayload,
    consent,
    scenario,
    choice,
    timezone,
    country,
    blurredPhotos: blur.uploads,
  });

  const blockedReason = contextLoading
    ? "Checking your saved profile."
    : (saveBlockedReason(match, choice) ??
      (!answered && !consent.terms
        ? "Answer the two questions and tick the terms to upload."
        : !answered
          ? "Answer the two questions to upload."
          : !consent.terms
            ? "Tick the terms to upload."
            : photosBlockedReason(blur, consent, !!summary?.photos)));

  const submitLabel = !savedHingeId
    ? "Upload"
    : choice.startOver
      ? "Start over"
      : "Add to my profile";

  const ready = !!payload && !!summary && !!uploadContext;
  const changeFile = () => {
    setPayload(null);
    reader.reset();
  };

  return (
    <>
      <UploadFrame
        app="hinge"
        step={!ready ? 1 : submitter.phase === "idle" ? 2 : 3}
      >
        {ready ? (
          <PreviewStep
            fileName={reader.file?.name}
            days={summary.days}
            onChangeFile={changeFile}
            photos={photos}
            blur={consent.blurred ? blur : null}
            onBrokenPhoto={(url) =>
              setBrokenPhotos((prev) => new Set(prev).add(url))
            }
            preview={
              <HingePreview
                payload={finalPayload ?? payload}
                summary={summary}
                consent={consent}
                blur={blur}
                hasPhotos={photos.length > 0}
              />
            }
            terms={consent.terms}
            onTerms={(terms) => setConsent({ ...consent, terms })}
            blockedReason={blockedReason}
            submitLabel={submitLabel}
            onSubmit={() => void submitter.submit()}
            phase={submitter.phase}
            error={submitter.error}
          >
            {savedHingeId && match && fileRange ? (
              <SavedProfileNotice
                app="hinge"
                profileId={savedHingeId}
                match={match}
                saved={savedRange}
                file={fileRange}
                newDays={newDays}
                checking={savedStats.isLoading}
                choice={choice}
                onChoice={setChoice}
                disabled={submitter.busy}
              />
            ) : null}
            <HingeChoices
              askGender={askGender}
              answer={answer}
              onAnswer={setAnswer}
              summary={summary}
              consent={consent}
              onConsent={(next) => {
                if (includesPhotos(next) !== includesPhotos(consent)) {
                  trackEvent("upload_consent_photos_toggled", {
                    provider: "hinge",
                    consentGiven: includesPhotos(next),
                  });
                }
                if (next.shareWorkInfo !== consent.shareWorkInfo) {
                  trackEvent("upload_consent_work_toggled", {
                    provider: "hinge",
                    consentGiven: next.shareWorkInfo,
                  });
                }
                setConsent(next);
              }}
            />
          </PreviewStep>
        ) : (
          <HingeFileStep
            phase={reader.phase}
            file={reader.file}
            error={reader.error}
            format={reader.format}
            names={reader.names}
            checking={!!payload}
            onRetryCheck={
              contextFailed && !contextLoading
                ? () => void refetchContext()
                : undefined
            }
            onFiles={(files) => {
              setPayload(null);
              void reader.read(files);
            }}
            onChange={changeFile}
          />
        )}
      </UploadFrame>
      {showDevTools && scenario && savedHingeId && (
        <DevAdminPanel
          provider="hinge"
          scenario={scenario}
          profileId={savedHingeId}
          onDeleteProfile={(id) => deleteProfile.mutate({ hingeId: id })}
          isDeletingProfile={deleteProfile.isPending}
        />
      )}

      {isDebug && payload && (
        <details className="bg-muted rounded-lg border p-4">
          <summary className="cursor-pointer font-mono text-xs">
            Debug: payload as sent
          </summary>
          <pre className="mt-2 overflow-auto text-xs">
            {JSON.stringify(finalPayload, null, 2)}
          </pre>
        </details>
      )}
    </>
  );
}
