"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { ConversionModal } from "@/app/app/dashboard/ConversionModal";
import { useAnalytics } from "@/contexts/AnalyticsProvider";
import { useDomain } from "@/domain/react";
import { env } from "@/env";
import { deriveApproximateHingeBirthDate } from "@/lib/hinge/age";
import { tryParseHingeTimestampToDate } from "@/lib/hinge/timestamp";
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
import { useBlurredPhotos } from "../_components/useBlurredPhotos";
import { PreviewStep } from "../_components/PreviewStep";
import { UploadFrame } from "../_components/UploadFrame";
import { HingeChoices } from "./components/HingeChoices";
import { HingeFileStep } from "./components/HingeFileStep";
import {
  HingeScenarioNotice,
  type SavedHistory,
} from "./components/HingeScenarioNotice";
import { HingePreview } from "./components/HingeSummaryPanel";
import { useHingeFileReader } from "./components/useHingeFileReader";
import { useHingeSubmit } from "./components/useHingeSubmit";
import {
  countNewDays,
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
  // Tied to the payload and profile it was given for: a new file resets it.
  const [replaceChoice, setReplaceChoice] = useState<{
    profileId: string;
    payload: SwipestatsHingeProfilePayload;
  } | null>(null);
  const [conversionOpen, setConversionOpen] = useState(false);

  const reader = useHingeFileReader((next) => {
    setPayload(next);
    setBrokenPhotos(new Set());
  });

  const timezone = useMemo(() => getBrowserTimezone(), []);
  const country = useMemo(() => getCountryFromTimezone(timezone), [timezone]);

  const hingeId = payload?.hingeId;
  const signupTime = payload?.anonymizedHingeJson.User.account.signup_time;
  // The server keeps this approximation as low-confidence debug context.
  const birthDate = useMemo(() => {
    if (!payload) return undefined;
    const { account, profile } = payload.anonymizedHingeJson.User;
    return deriveApproximateHingeBirthDate(
      profile.age,
      account.last_seen,
    ).toISOString();
  }, [payload]);
  const contextInput = { hingeId, birthDate, signupTime };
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
  const wantsHistory =
    !!savedHingeId &&
    (scenario === "same_hingeId" || scenario === "different_hingeId");
  const savedStats = useQuery({
    ...domain.hingeProfile.getWithStats.queryOptions({
      input: { hingeId: savedHingeId ?? "" },
    }),
    enabled: wantsHistory,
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
  // Dead links only matter when the originals go up: the blurred copies come
  // from the export's own files.
  const deadPhotos = consent.originals ? brokenPhotos : NO_PHOTOS;
  const finalPayload = useMemo(
    () => (payload ? withoutBrokenPhotos(payload, deadPhotos) : null),
    [payload, deadPhotos],
  );

  const fileRange = summary
    ? { first: summary.firstDay, last: summary.lastDay }
    : null;
  const history: SavedHistory | null = !wantsHistory
    ? null
    : savedStats.isError
      ? { state: "error" }
      : !savedStats.data
        ? { state: "loading" }
        : (() => {
            const savedDays = savedStats.data.insights.usage
              .map((day) => day.dateStampRaw)
              .sort();
            const first = savedDays[0];
            const last = savedDays[savedDays.length - 1];
            return {
              state: "ready",
              newDays: countNewDays(summary?.dayKeys ?? [], savedDays),
              range:
                first && last
                  ? {
                      first: new Date(`${first}T00:00:00Z`),
                      last: new Date(`${last}T00:00:00Z`),
                    }
                  : null,
            };
          })();

  const guestProfileId = uploadContext?.requiresGuestChoice
    ? (uploadContext.userProfile?.hingeId ?? undefined)
    : undefined;
  const replaceConfirmed =
    !!guestProfileId &&
    replaceChoice?.profileId === guestProfileId &&
    replaceChoice.payload === payload;

  const savedSignup = uploadContext?.userProfile?.createDate
    ? new Date(uploadContext.userProfile.createDate)
    : null;
  const fileSignup = signupTime
    ? tryParseHingeTimestampToDate(signupTime)
    : null;
  // Merges go from older to newer, by signup date.
  const isBackwardMerge =
    scenario === "different_hingeId" &&
    !guestProfileId &&
    !!savedSignup &&
    !!fileSignup &&
    fileSignup < savedSignup;
  const identityMismatch = uploadContext?.identityMismatch ?? false;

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
  const photos =
    finalPayload && includesPhotos(consent)
      ? photoList(finalPayload).filter(
          (photo) =>
            consent.originals ||
            !["failed", undefined].includes(blur.photos.get(photo.url)?.status),
        )
      : [];

  const submitter = useHingeSubmit({
    payload: finalPayload,
    consent,
    scenario,
    guestReplacementProfileId: replaceConfirmed ? guestProfileId : undefined,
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
        : guestProfileId && !replaceConfirmed && !consent.terms
          ? "Choose to replace your guest data and tick the terms to upload."
          : guestProfileId && !replaceConfirmed
            ? "Choose to replace your guest data, or create an account first."
            : !consent.terms
              ? "Tick the terms to upload."
              : // With the originals, the server blurs what isn't done here.
                blur.blurring > 0 && !consent.originals
                ? `Blurring faces, ${blur.done} of ${blur.total}.`
                : noneBlurred
                  ? "None of your photos could be blurred. Turn on originals, or turn both off."
                  : null;

  const submitLabel = guestProfileId
    ? "Replace"
    : scenario === "same_hingeId"
      ? "Add to my profile"
      : scenario === "different_hingeId"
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
        app="hinge"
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
              <HingePreview
                payload={payload}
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
            blurredCount={consent.originals ? blur.uploads.length : 0}
            originalsOnly={!consent.blurred}
          >
            {scenario && fileRange ? (
              <HingeScenarioNotice
                scenario={scenario}
                file={fileRange}
                history={history}
                savedHingeId={savedHingeId}
                savedSignup={savedSignup}
                fileSignup={fileSignup}
                isBackwardMerge={isBackwardMerge}
                identityMismatch={identityMismatch}
                guestChoice={
                  guestProfileId && payload
                    ? {
                        replace: replaceConfirmed,
                        onReplace: (replace) =>
                          setReplaceChoice(
                            replace
                              ? { profileId: guestProfileId, payload }
                              : null,
                          ),
                        onCreateAccount: () => setConversionOpen(true),
                        disabled: submitter.busy,
                      }
                    : null
                }
              />
            ) : null}
            <HingeChoices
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
            onChange={startOver}
          />
        )}
      </UploadFrame>
      {showDevTools &&
        uploadContext &&
        scenario !== "new_user" &&
        scenario !== "new_profile" && (
          <DevAdminPanel
            provider="hinge"
            uploadContext={uploadContext}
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

      <ConversionModal
        open={conversionOpen}
        onOpenChange={setConversionOpen}
        onConverted={async () => {
          setReplaceChoice(null);
          submitter.forgetUpload();
          await queryClient.invalidateQueries({
            queryKey: domain.hingeProfile.getUploadContext.key(),
          });
        }}
      />
    </>
  );
}
