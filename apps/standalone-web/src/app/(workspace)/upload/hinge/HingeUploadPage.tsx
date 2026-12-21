"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { ConversionModal } from "@/app/app/dashboard/ConversionModal";
import { useAnalytics } from "@/contexts/AnalyticsProvider";
import { useDomain } from "@/domain/react";
import { env } from "@/env";
import { deriveApproximateHingeBirthDate } from "@/lib/hinge/age";
import { tryParseHingeTimestampToDate } from "@/lib/hinge/timestamp";
import type { HingeConsentState } from "@/lib/interfaces/HingeConsent";
import { DEFAULT_HINGE_CONSENT } from "@/lib/interfaces/HingeConsent";
import type { SwipestatsHingeProfilePayload } from "@/lib/interfaces/HingeDataJSON";
import {
  getBrowserTimezone,
  getCountryFromTimezone,
} from "@/lib/utils/timezone";
import { authClient } from "@/server/better-auth/client";

import { DevAdminPanel } from "../../../(marketing)/upload/_components/DevAdminPanel";
import { kicker } from "../_components/panel";
import { useBlurredPhotos } from "../_components/useBlurredPhotos";
import { UploadStep } from "../_components/UploadStep";
import { HingeCheckStep } from "./components/HingeCheckStep";
import { HingeFileStep } from "./components/HingeFileStep";
import {
  HingeScenarioNotice,
  type SavedHistory,
} from "./components/HingeScenarioNotice";
import { HingeSummaryPanel } from "./components/HingeSummaryPanel";
import { useHingeFileReader } from "./components/useHingeFileReader";
import { useHingeSubmit } from "./components/useHingeSubmit";
import {
  countNewDays,
  photoList,
  summarizeHingePayload,
  withoutBrokenPhotos,
} from "./hinge-upload-summary";

function RequestStep({ done }: { done: boolean }) {
  return (
    <UploadStep
      n={1}
      state={done ? "done" : "active"}
      title="Get your export from Hinge"
      aside={
        done ? (
          <span className="text-muted-foreground font-mono text-[11.5px]">
            Done
          </span>
        ) : undefined
      }
    >
      {!done && (
        <div className="text-muted-foreground flex flex-col gap-2 text-sm leading-[21px]">
          <p>
            In the Hinge app, tap your photo, then Account Settings, then
            Download My Data. Hinge emails a download link, usually within 24 to
            48 hours. Already have the zip? Go straight to step 2.
          </p>
          <p>
            Deleted your account? Ask Hinge for it through their{" "}
            <a
              href="https://help.hinge.co/hc/en-us"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary font-semibold hover:underline"
            >
              help center
            </a>
            .
          </p>
        </div>
      )}
    </UploadStep>
  );
}

export function HingeUploadPage({
  isUpdate,
  isDebug,
}: {
  isUpdate: boolean;
  isDebug: boolean;
}) {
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
    refetch: refetchContext,
  } = useQuery({
    ...domain.hingeProfile.getUploadContext.queryOptions({
      input: contextInput,
    }),
    enabled: !!hingeId,
    retry: false,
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
  const finalPayload = useMemo(
    () => (payload ? withoutBrokenPhotos(payload, brokenPhotos) : null),
    [payload, brokenPhotos],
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
  const blur = useBlurredPhotos(consent.sharePhotos ? photoSources : []);

  const submitter = useHingeSubmit({
    payload: finalPayload,
    consent,
    scenario,
    guestReplacementProfileId: replaceConfirmed ? guestProfileId : undefined,
    timezone,
    country,
    blurredPhotos: blur.uploads,
  });

  const blockedReason = identityMismatch
    ? "This export can't be uploaded to this account."
    : isBackwardMerge
      ? "Older accounts can't be merged into newer ones."
      : guestProfileId && !replaceConfirmed && !consent.terms
        ? "Choose to replace your guest data and tick the terms to upload."
        : guestProfileId && !replaceConfirmed
          ? "Choose to replace your guest data, or create an account first."
          : !consent.terms
            ? "Tick the terms to upload."
            : null;

  const submitLabel = guestProfileId
    ? "Replace and open insights"
    : scenario === "same_hingeId"
      ? "Add to my profile"
      : scenario === "different_hingeId"
        ? "Merge and open insights"
        : "Upload and open insights";

  const ready = !!payload && !!uploadContext && !contextLoading;
  const hasSession = !!session?.user;
  const startOver = () => {
    setPayload(null);
    reader.reset();
  };

  return (
    <div className="flex flex-col gap-7">
      <header>
        <p className={kicker}>Hinge</p>
        <h1 className="text-foreground mt-1.5 text-[clamp(30px,4vw,44px)] leading-[1.03] font-bold tracking-[-0.035em]">
          {isUpdate ? "Update your Hinge data" : "Add your Hinge data"}
        </h1>
        <p className="text-muted-foreground mt-1.5 text-[15px]">
          {isUpdate
            ? "Choose your newest export. New days are added to your saved history."
            : "Your export is read and cleaned in this browser. You check it before anything is sent."}
        </p>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="bg-card overflow-hidden rounded-[18px] border">
          <RequestStep done={!!payload || isUpdate} />
          <HingeFileStep
            phase={reader.phase}
            file={reader.file}
            error={reader.error}
            format={reader.format}
            names={reader.names}
            summary={summary}
            checking={!!payload && !ready}
            onFiles={(files) => {
              setPayload(null);
              void reader.read(files);
            }}
            onChange={startOver}
          />
          <HingeCheckStep
            ready={ready}
            summary={summary}
            notice={
              scenario && fileRange ? (
                <HingeScenarioNotice
                  scenario={scenario}
                  hasSession={hasSession}
                  isGuest={session?.user.isAnonymous ?? false}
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
              ) : null
            }
            consent={consent}
            onConsent={(next) => {
              if (next.sharePhotos !== consent.sharePhotos) {
                trackEvent("upload_consent_photos_toggled", {
                  provider: "hinge",
                  consentGiven: next.sharePhotos,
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
            blockedReason={blockedReason}
            submitLabel={submitLabel}
            onSubmit={() => void submitter.submit()}
            phase={submitter.phase}
            error={submitter.error}
            blurredCount={blur.uploads.length}
          />
        </div>

        <div className="flex flex-col gap-4 lg:sticky lg:top-6">
          <HingeSummaryPanel
            payload={payload}
            summary={summary}
            consent={consent}
            blur={blur}
            onBrokenPhoto={(url) =>
              setBrokenPhotos((prev) => new Set(prev).add(url))
            }
          />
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
        </div>
      </div>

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
    </div>
  );
}
