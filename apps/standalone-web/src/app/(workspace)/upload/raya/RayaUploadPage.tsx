"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { useAnalytics } from "@/contexts/AnalyticsProvider";
import { useDomain } from "@/domain/react";
import { includesPhotos } from "@/lib/interfaces/PhotoChoice";
import type { SwipestatsRayaProfilePayload } from "@/lib/interfaces/RayaDataJSON";
import { authClient } from "@/server/better-auth/client";

import {
  NO_GENDER_ANSWER,
  type GenderAnswer,
} from "../_components/GenderQuestion";
import {
  NO_SAVE_CHOICE,
  saveBlockedReason,
  SavedProfileNotice,
} from "../_components/Notice";
import { photosBlockedReason, photosToSend } from "../_components/photosDetail";
import { PreviewStep } from "../_components/PreviewStep";
import { UploadFrame } from "../_components/UploadFrame";
import { useBlurredPhotos } from "../_components/useBlurredPhotos";
import { RayaChoices } from "./components/RayaChoices";
import { RayaFileStep } from "./components/RayaFileStep";
import { RayaPreview } from "./components/RayaSummaryPanel";
import { useRayaFileReader } from "./components/useRayaFileReader";
import { useRayaSubmit } from "./components/useRayaSubmit";
import {
  applyGenderAnswer,
  DEFAULT_RAYA_CONSENT,
  filterRayaPayload,
  needsGenderAnswer,
  rayaDay,
  summarizeRayaPayload,
  type RayaConsent,
} from "./raya-upload-summary";

const NO_PHOTOS: ReadonlySet<string> = new Set();

export function RayaUploadPage() {
  const { trackEvent } = useAnalytics();
  const domain = useDomain();
  const { data: session, isPending: sessionLoading } = authClient.useSession();

  const [payload, setPayload] = useState<SwipestatsRayaProfilePayload | null>(
    null,
  );
  const [consent, setConsent] = useState<RayaConsent>(DEFAULT_RAYA_CONSENT);
  const [brokenPhotos, setBrokenPhotos] = useState<ReadonlySet<string>>(
    new Set(),
  );

  const [answer, setAnswer] = useState<GenderAnswer>(NO_GENDER_ANSWER);
  const [choice, setChoice] = useState(NO_SAVE_CHOICE);

  const reader = useRayaFileReader((result) => {
    setPayload(result.payload);
    setAnswer(NO_GENDER_ANSWER);
    setChoice(NO_SAVE_CHOICE);
    setBrokenPhotos(new Set());
  });

  const hasSession = !!session?.user;
  const {
    data: uploaded,
    isFetching: profilesLoading,
    isError: profilesFailed,
    refetch: refetchProfiles,
  } = useQuery({
    ...domain.user.getUploadedProfiles.queryOptions({ input: undefined }),
    enabled: hasSession,
  });

  const summary = useMemo(
    () => (payload ? summarizeRayaPayload(payload) : null),
    [payload],
  );

  const savedProfile = hasSession ? (uploaded?.raya[0] ?? null) : null;
  // Saved as UTC midnight of the Raya day; read back as that day.
  const isoDay = (date: Date | undefined) =>
    date ? new Date(date).toISOString().slice(0, 10) : "";
  const savedFirst = isoDay(savedProfile?.firstDayOnApp);
  const savedLast = isoDay(savedProfile?.lastDayOnApp);
  // A guest submit starts a session, which starts this lookup again.
  const lookingUp = sessionLoading || (hasSession && !uploaded);
  const match =
    !payload || !savedProfile
      ? null
      : isoDay(savedProfile.birthDate) ===
          isoDay(new Date(payload.anonymizedRayaJson.User.birth_date))
        ? "same_account"
        : "other_person";
  const newDays =
    payload && savedProfile
      ? payload.anonymizedRayaJson.Usage.filter(
          ({ date }) => date < savedFirst || date > savedLast,
        ).length
      : null;
  const askGender = payload ? needsGenderAnswer(payload) : false;
  const answered = !askGender || !!answer.gender;

  // Dead links only matter when the originals go up, as on Tinder and Hinge.
  const deadPhotos = consent.originals ? brokenPhotos : NO_PHOTOS;
  const answeredPayload = payload && applyGenderAnswer(payload, answer);
  const json =
    answeredPayload && filterRayaPayload(answeredPayload, consent, deadPhotos);
  // Raya's export holds photo links, not files, so the blurring opens those.
  const blur = useBlurredPhotos(
    payload?.anonymizedRayaJson.User.photos.map(({ url }) => ({ key: url })) ??
      [],
    consent.blurred,
  );
  const photos = json ? photosToSend(json.User.photos, blur, consent) : [];

  const submitter = useRayaSubmit({
    payload: payload && json && { ...payload, anonymizedRayaJson: json },
    photoCount: summary?.photos ?? 0,
    consent,
    startOver: choice.startOver,
    blurredPhotos: blur.uploads,
  });

  const blockedReason = lookingUp
    ? "Checking your saved profile."
    : (saveBlockedReason(match, choice) ??
      (!answered && !consent.terms
        ? "Answer the question and tick the terms to upload."
        : !answered
          ? "Answer the question to upload."
          : !consent.terms
            ? "Tick the terms to upload."
            : photosBlockedReason(blur, consent, !!summary?.photos)));
  const submitLabel = !savedProfile
    ? "Upload"
    : choice.startOver
      ? "Start over"
      : "Add to my profile";

  // A guest's own submit starts a session, and must not leave the page.
  const ready =
    !!payload && !!summary && (!lookingUp || submitter.phase !== "idle");
  const changeFile = () => {
    setPayload(null);
    reader.reset();
  };

  return (
    <UploadFrame
      app="raya"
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
            <RayaPreview
              payload={answeredPayload ?? payload}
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
          {savedProfile && match ? (
            <SavedProfileNotice
              app="raya"
              profileId={savedProfile.rayaId}
              match={match}
              saved={{ first: rayaDay(savedFirst), last: rayaDay(savedLast) }}
              file={{ first: summary.firstDay, last: summary.lastDay }}
              newDays={newDays}
              choice={choice}
              onChoice={setChoice}
              disabled={submitter.busy}
            />
          ) : null}
          <RayaChoices
            askGender={askGender}
            answer={answer}
            onAnswer={setAnswer}
            summary={summary}
            consent={consent}
            onConsent={(next) => {
              if (includesPhotos(next) !== includesPhotos(consent)) {
                trackEvent("upload_consent_photos_toggled", {
                  provider: "raya",
                  consentGiven: includesPhotos(next),
                });
              }
              if (next.work !== consent.work) {
                trackEvent("upload_consent_work_toggled", {
                  provider: "raya",
                  consentGiven: next.work,
                });
              }
              setConsent(next);
            }}
          />
        </PreviewStep>
      ) : (
        <RayaFileStep
          phase={reader.phase}
          file={reader.file}
          error={reader.error}
          checking={!!payload}
          onRetryCheck={
            profilesFailed && !profilesLoading
              ? () => void refetchProfiles()
              : undefined
          }
          onFiles={(files) => {
            setPayload(null);
            void reader.read(files);
          }}
        />
      )}
    </UploadFrame>
  );
}
