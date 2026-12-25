"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAnalytics } from "@/contexts/AnalyticsProvider";
import { useDomain } from "@/domain/react";
import { env } from "@/env";
import { includesPhotos } from "@/lib/interfaces/PhotoChoice";
import type { TinderConsentState } from "@/lib/interfaces/TinderConsent";
import { DEFAULT_TINDER_CONSENT } from "@/lib/interfaces/TinderConsent";
import type { SwipestatsProfilePayload } from "@/lib/interfaces/TinderDataJSON";
import {
  getBrowserTimezone,
  getCountryFromTimezone,
} from "@/lib/utils/timezone";
import { isGenderDataUnknown } from "@/lib/utils/gender";
import { authClient } from "@/server/better-auth/client";

import { DevAdminPanel } from "../_components/DevAdminPanel";
import { TinderChoices } from "./components/TinderChoices";
import { ScenarioNotice } from "./components/ScenarioNotice";
import { TinderFileStep } from "./components/TinderFileStep";
import { useBlurredPhotos } from "../_components/useBlurredPhotos";
import { PreviewStep } from "../_components/PreviewStep";
import { UploadFrame } from "../_components/UploadFrame";
import { TinderPreview } from "./components/UploadSummaryPanel";
import { useTinderFileReader } from "./components/useTinderFileReader";
import { useTinderSubmit } from "./components/useTinderSubmit";
import {
  applyGenderAnswer,
  needsGenderAnswer,
  photoList,
  summarizeTinderPayload,
  withoutBrokenPhotos,
  type GenderAnswer,
} from "./tinder-upload-summary";

const NO_PHOTOS: ReadonlySet<string> = new Set();

export function TinderUploadPage({ isDebug }: { isDebug: boolean }) {
  const { trackEvent } = useAnalytics();
  const domain = useDomain();
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const showDevTools = !env.NEXT_PUBLIC_IS_PRODUCTION;

  const [payload, setPayload] = useState<SwipestatsProfilePayload | null>(null);
  const [answer, setAnswer] = useState<GenderAnswer>({
    gender: null,
    seeking: null,
  });
  const [consent, setConsent] = useState<TinderConsentState>(
    DEFAULT_TINDER_CONSENT,
  );
  const [brokenPhotos, setBrokenPhotos] = useState<ReadonlySet<string>>(
    new Set(),
  );

  const [photoFiles, setPhotoFiles] = useState<ReadonlyMap<string, File>>(
    new Map(),
  );

  const reader = useTinderFileReader(({ payload, photoFiles }) => {
    setPayload(payload);
    setPhotoFiles(photoFiles);
    setAnswer({ gender: null, seeking: null });
    setBrokenPhotos(new Set());
  });

  const timezone = useMemo(() => getBrowserTimezone(), []);
  const country = useMemo(() => getCountryFromTimezone(timezone), [timezone]);

  const tinderId = payload?.tinderId;
  const birthDate = payload?.anonymizedTinderJson.User.birth_date;
  const createDate = payload?.anonymizedTinderJson.User.create_date;
  const contextInput = { tinderId, birthDate, createDate };
  const {
    data: uploadContext,
    isFetching: contextLoading,
    isError: contextFailed,
    refetch: refetchContext,
  } = useQuery({
    ...domain.profile.getUploadContext.queryOptions({ input: contextInput }),
    enabled: !!tinderId,
    staleTime: 60_000,
  });
  useEffect(() => {
    if (tinderId) void refetchContext();
  }, [session?.user.id, tinderId, refetchContext]);

  const deleteProfile = useMutation(
    domain.admin.deleteProfile.mutationOptions({
      onSuccess: () => {
        void queryClient.invalidateQueries(
          domain.profile.getUploadContext.queryOptions({ input: contextInput }),
        );
        setPayload(null);
        reader.reset();
      },
    }),
  );

  const summary = useMemo(
    () => (payload ? summarizeTinderPayload(payload) : null),
    [payload],
  );
  const askGender = payload ? needsGenderAnswer(payload) : false;
  const answered = !askGender || (!!answer.gender && !!answer.seeking);

  // Dead links only matter when the originals go up: the blurred copies come
  // from the export's own files.
  const deadPhotos = consent.originals ? brokenPhotos : NO_PHOTOS;
  // The payload that is sent: answered gender, no broken photos.
  const finalPayload = useMemo(
    () =>
      payload
        ? withoutBrokenPhotos(applyGenderAnswer(payload, answer), deadPhotos)
        : null,
    [payload, answer, deadPhotos],
  );

  const scenario = uploadContext?.scenario;
  const saved = uploadContext?.userProfile
    ? {
        first: new Date(uploadContext.userProfile.firstDayOnApp),
        last: new Date(uploadContext.userProfile.lastDayOnApp),
      }
    : null;
  const fileRange = summary
    ? { first: summary.firstDay, last: summary.lastDay }
    : null;
  // Days in this file outside the saved history: what an update adds.
  const newDays =
    saved && payload
      ? Object.keys(payload.anonymizedTinderJson.Usage.app_opens).filter(
          (day) => {
            const date = new Date(day);
            return date > saved.last || date < saved.first;
          },
        ).length
      : null;
  const isBackwardMerge =
    scenario === "different_tinderId" &&
    !!saved &&
    !!fileRange &&
    fileRange.last < saved.last;
  const identityMismatch = uploadContext?.identityMismatch ?? false;

  // The export's own photo files, matched to the payload by file name, are
  // face-blurred here; only those copies are shareable.
  const photoSources = finalPayload
    ? photoList(finalPayload.anonymizedTinderJson.Photos).flatMap((photo) => {
        const name = photo.url.split("?")[0]?.split("/").pop() ?? "";
        const file = photoFiles.get(name);
        return file ? [{ key: photo.url, file }] : [];
      })
    : [];
  const blur = useBlurredPhotos(photoSources, consent.blurred);

  const photos =
    finalPayload && includesPhotos(consent)
      ? photoList(finalPayload.anonymizedTinderJson.Photos).filter(
          (photo) =>
            consent.originals ||
            !["failed", undefined].includes(blur.photos.get(photo.url)?.status),
        )
      : [];

  const submitter = useTinderSubmit({
    payload: finalPayload,
    consent,
    scenario,
    timezone,
    country,
    blurredPhotos: blur.uploads,
  });

  const noneBlurred =
    consent.blurred &&
    !consent.originals &&
    !!summary?.photos &&
    blur.done === 0;
  const blockedReason = contextLoading
    ? "Checking your saved profile."
    : identityMismatch
      ? "This export can't be uploaded to this account."
      : isBackwardMerge
        ? "Older accounts can't be merged into newer ones."
        : !answered && !consent.terms
          ? "Answer the two questions and tick the terms to upload."
          : !answered
            ? "Answer the two questions to upload."
            : !consent.terms
              ? "Tick the terms to upload."
              : // With the originals, the server blurs what isn't done here.
                blur.blurring > 0 && !consent.originals
                ? `Blurring faces, ${blur.done} of ${blur.total}.`
                : noneBlurred
                  ? "None of your photos could be blurred. Turn on originals, or turn both off."
                  : null;

  const submitLabel =
    scenario === "same_tinderId"
      ? "Add to my profile"
      : scenario === "different_tinderId"
        ? "Merge"
        : "Upload";

  const ready = !!payload && !!summary && !!uploadContext;
  const startOver = () => {
    setPayload(null);
    reader.reset();
  };

  return (
    <>
      <UploadFrame
        app="tinder"
        step={!ready ? 1 : submitter.phase === "idle" ? 2 : 3}
      >
        {ready ? (
          <PreviewStep
            fileName={reader.file?.name}
            days={summary.days}
            onChangeFile={startOver}
            photos={photos}
            blur={blur}
            onBrokenPhoto={(url) =>
              setBrokenPhotos((prev) => new Set(prev).add(url))
            }
            preview={
              <TinderPreview
                payload={payload}
                summary={summary}
                consent={consent}
                blur={blur}
                gender={askGender ? answer.gender : null}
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
            blurredCount={consent.originals ? blur.uploads.length : 0}
            originalsOnly={!consent.blurred}
          >
            {scenario && fileRange ? (
              <ScenarioNotice
                scenario={scenario}
                saved={saved}
                file={fileRange}
                savedTinderId={uploadContext?.userProfile?.tinderId ?? null}
                newDays={newDays}
                isBackwardMerge={isBackwardMerge}
                identityMismatch={identityMismatch}
              />
            ) : null}
            <TinderChoices
              askGender={askGender}
              answer={answer}
              onAnswer={(next) => {
                const user = payload?.anonymizedTinderJson.User;
                // Once per answer set, as the old gender form tracked it.
                if (user && next.gender && next.seeking && !answered) {
                  trackEvent("upload_gender_corrected", {
                    hadUnknownGender: isGenderDataUnknown(user.gender),
                    hadUnknownInterestedIn: isGenderDataUnknown(
                      user.interested_in,
                    ),
                    hadUnknownGenderFilter: isGenderDataUnknown(
                      user.gender_filter,
                    ),
                  });
                }
                setAnswer(next);
              }}
              summary={summary}
              consent={consent}
              onConsent={(next) => {
                if (includesPhotos(next) !== includesPhotos(consent)) {
                  trackEvent("upload_consent_photos_toggled", {
                    provider: "tinder",
                    consentGiven: includesPhotos(next),
                  });
                }
                if (next.work !== consent.work) {
                  trackEvent("upload_consent_work_toggled", {
                    provider: "tinder",
                    consentGiven: next.work,
                  });
                }
                setConsent(next);
              }}
            />
          </PreviewStep>
        ) : (
          <TinderFileStep
            phase={reader.phase}
            file={reader.file}
            error={reader.error}
            checking={!!payload}
            onRetryCheck={
              contextFailed && !contextLoading
                ? () => void refetchContext()
                : undefined
            }
            onFile={(file) => {
              setPayload(null);
              void reader.read(file);
            }}
          />
        )}
      </UploadFrame>
      {showDevTools &&
        uploadContext &&
        scenario !== "new_user" &&
        scenario !== "new_profile" && (
          <DevAdminPanel
            provider="tinder"
            uploadContext={uploadContext}
            onDeleteProfile={(id) => deleteProfile.mutate({ tinderId: id })}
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
