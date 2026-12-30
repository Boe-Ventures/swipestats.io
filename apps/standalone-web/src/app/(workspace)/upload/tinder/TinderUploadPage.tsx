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
import { isPhotoFileLink } from "@/lib/upload/tinder-photo-files";
import { isGenderDataUnknown } from "@/lib/utils/gender";
import { authClient } from "@/server/better-auth/client";

import { DevAdminPanel } from "../_components/DevAdminPanel";
import { TinderChoices } from "./components/TinderChoices";
import { TinderFileStep } from "./components/TinderFileStep";
import {
  NO_GENDER_ANSWER,
  type GenderAnswer,
} from "../_components/GenderQuestion";
import {
  NO_SAVE_CHOICE,
  Notice,
  saveBlockedReason,
  SavedProfileNotice,
} from "../_components/Notice";
import { useBlurredPhotos } from "../_components/useBlurredPhotos";
import { photosBlockedReason, photosToSend } from "../_components/photosDetail";
import { PreviewStep } from "../_components/PreviewStep";
import { UploadFrame } from "../_components/UploadFrame";
import { TinderPreview } from "./components/UploadSummaryPanel";
import { useTinderFileReader } from "./components/useTinderFileReader";
import { useTinderSubmit } from "./components/useTinderSubmit";
import {
  applyGenderAnswer,
  needsGenderAnswer,
  photoList,
  plural,
  summarizeTinderPayload,
  withoutBrokenPhotos,
} from "./tinder-upload-summary";

const NO_PHOTOS: ReadonlySet<string> = new Set();

export function TinderUploadPage({ isDebug }: { isDebug: boolean }) {
  const { trackEvent } = useAnalytics();
  const domain = useDomain();
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const showDevTools = !env.NEXT_PUBLIC_IS_PRODUCTION;

  const [payload, setPayload] = useState<SwipestatsProfilePayload | null>(null);
  const [answer, setAnswer] = useState<GenderAnswer>(NO_GENDER_ANSWER);
  const [choice, setChoice] = useState(NO_SAVE_CHOICE);
  const [consent, setConsent] = useState<TinderConsentState>(
    DEFAULT_TINDER_CONSENT,
  );
  const [brokenPhotos, setBrokenPhotos] = useState<ReadonlySet<string>>(
    new Set(),
  );

  const [photoFiles, setPhotoFiles] = useState<ReadonlyMap<string, File>>(
    new Map(),
  );

  const [missingPhotos, setMissingPhotos] = useState(0);

  const reader = useTinderFileReader((result) => {
    const { payload, photoFiles } = result;
    setPayload(payload);
    setMissingPhotos(result.missingPhotos);
    setPhotoFiles(photoFiles);
    setAnswer(NO_GENDER_ANSWER);
    setChoice(NO_SAVE_CHOICE);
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
  const savedProfile = uploadContext?.userProfile ?? null;
  const match = !savedProfile
    ? null
    : uploadContext?.identityMismatch
      ? "other_person"
      : // An older account that was added before is in the saved history.
        scenario === "same_tinderId" || newDays === 0
        ? "same_account"
        : "other_account";

  // The export's own photo files, matched to the payload by file name, are
  // face-blurred here; only those copies are shareable.
  const photoSources = finalPayload
    ? photoList(finalPayload.anonymizedTinderJson.Photos).flatMap((photo) => {
        const name = photo.url.split("?")[0]?.split("/").pop() ?? "";
        const file = photoFiles.get(name);
        return file || isPhotoFileLink(photo.url)
          ? [{ key: photo.url, file }]
          : [];
      })
    : [];
  const blur = useBlurredPhotos(photoSources, consent.blurred);

  const photos = finalPayload
    ? photosToSend(
        photoList(finalPayload.anonymizedTinderJson.Photos),
        blur,
        consent,
      )
    : [];

  const submitter = useTinderSubmit({
    payload: finalPayload,
    consent,
    ready: !!uploadContext,
    startOver: choice.startOver,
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

  const submitLabel = !savedProfile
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
        app="tinder"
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
          >
            {savedProfile && match && fileRange ? (
              <SavedProfileNotice
                app="tinder"
                profileId={savedProfile.tinderId}
                match={match}
                saved={saved}
                file={fileRange}
                newDays={newDays}
                choice={choice}
                onChoice={setChoice}
                disabled={submitter.busy}
              />
            ) : null}
            {missingPhotos > 0 && (
              <Notice
                tone="soft"
                title={`${plural(missingPhotos, "photo")} left out`}
              >
                <p className="text-muted-foreground">
                  This file only has their names. Add the whole zip to include
                  them.
                </p>
              </Notice>
            )}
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
            onFiles={(files) => {
              setPayload(null);
              void reader.read(files);
            }}
          />
        )}
      </UploadFrame>
      {showDevTools && scenario && savedProfile && (
        <DevAdminPanel
          provider="tinder"
          scenario={scenario}
          profileId={savedProfile.tinderId}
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
