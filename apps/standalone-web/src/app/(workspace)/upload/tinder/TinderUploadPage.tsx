"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAnalytics } from "@/contexts/AnalyticsProvider";
import { useDomain } from "@/domain/react";
import { env } from "@/env";
import type { TinderConsentState } from "@/lib/interfaces/TinderConsent";
import { DEFAULT_TINDER_CONSENT } from "@/lib/interfaces/TinderConsent";
import type { SwipestatsProfilePayload } from "@/lib/interfaces/TinderDataJSON";
import {
  getBrowserTimezone,
  getCountryFromTimezone,
} from "@/lib/utils/timezone";
import { isGenderDataUnknown } from "@/lib/utils/gender";
import { authClient } from "@/server/better-auth/client";

import { DevAdminPanel } from "../../../(marketing)/upload/_components/DevAdminPanel";
import { CheckStep } from "./components/CheckStep";
import { ScenarioNotice } from "./components/ScenarioNotice";
import { TinderFileStep } from "./components/TinderFileStep";
import { useBlurredPhotos } from "../_components/useBlurredPhotos";
import { UploadStep } from "../_components/UploadStep";
import { UploadSummaryPanel } from "./components/UploadSummaryPanel";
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

const kicker =
  "text-muted-foreground font-mono text-[10.5px] font-medium tracking-[0.07em] uppercase";

function RequestStep({ done }: { done: boolean }) {
  return (
    <UploadStep
      n={1}
      state={done ? "done" : "active"}
      title="Get your export from Tinder"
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
            Request it at{" "}
            <a
              href="https://account.gotinder.com/data"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary font-semibold hover:underline"
            >
              account.gotinder.com/data
            </a>
            . Tinder emails a download link, usually within 24 to 48 hours.
            Already have the zip? Go straight to step 2.
          </p>
          <p>
            Deleted your account? Ask Tinder for it through their{" "}
            <a
              href="https://www.help.tinder.com/hc/en-us/requests/new"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary font-semibold hover:underline"
            >
              contact form
            </a>
            .
          </p>
        </div>
      )}
    </UploadStep>
  );
}

export function TinderUploadPage({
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

  const [payload, setPayload] = useState<SwipestatsProfilePayload | null>(null);
  const [matchMessages, setMatchMessages] = useState<number | null>(null);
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

  const reader = useTinderFileReader(
    ({ payload, matchMessagesRemoved, photoFiles }) => {
      setPayload(payload);
      setMatchMessages(matchMessagesRemoved);
      setPhotoFiles(photoFiles);
      setAnswer({ gender: null, seeking: null });
      setBrokenPhotos(new Set());
    },
  );

  const timezone = useMemo(() => getBrowserTimezone(), []);
  const country = useMemo(() => getCountryFromTimezone(timezone), [timezone]);

  const tinderId = payload?.tinderId;
  const birthDate = payload?.anonymizedTinderJson.User.birth_date;
  const createDate = payload?.anonymizedTinderJson.User.create_date;
  const contextInput = { tinderId, birthDate, createDate };
  const {
    data: uploadContext,
    isFetching: contextLoading,
    refetch: refetchContext,
  } = useQuery({
    ...domain.profile.getUploadContext.queryOptions({ input: contextInput }),
    enabled: !!tinderId,
    retry: false,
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

  // The payload that is sent: answered gender, no broken photos.
  const finalPayload = useMemo(
    () =>
      payload
        ? withoutBrokenPhotos(applyGenderAnswer(payload, answer), brokenPhotos)
        : null,
    [payload, answer, brokenPhotos],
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
  const blur = useBlurredPhotos(consent.photos ? photoSources : []);

  const submitter = useTinderSubmit({
    payload: finalPayload,
    consent,
    scenario,
    timezone,
    country,
    blurredPhotos: blur.uploads,
  });

  const blockedReason = identityMismatch
    ? "This export can't be uploaded to this account."
    : isBackwardMerge
      ? "Older accounts can't be merged into newer ones."
      : !answered && !consent.terms
        ? "Answer the two questions and tick the terms to upload."
        : !answered
          ? "Answer the two questions to upload."
          : !consent.terms
            ? "Tick the terms to upload."
            : null;

  const submitLabel =
    scenario === "same_tinderId"
      ? "Add to my profile"
      : scenario === "different_tinderId"
        ? "Merge and open insights"
        : "Upload and open insights";

  const ready = !!payload && !!uploadContext && !contextLoading;
  const hasSession = !!session?.user;

  return (
    <div className="flex flex-col gap-7">
      <header>
        <p className={kicker}>Tinder</p>
        <h1 className="text-foreground mt-1.5 text-[clamp(30px,4vw,44px)] leading-[1.03] font-bold tracking-[-0.035em]">
          {isUpdate ? "Update your Tinder data" : "Add your Tinder data"}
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
          <TinderFileStep
            phase={reader.phase}
            file={reader.file}
            error={reader.error}
            summary={summary}
            checking={!!payload && !ready}
            onFile={(file) => {
              setPayload(null);
              void reader.read(file);
            }}
            onChange={() => {
              setPayload(null);
              reader.reset();
            }}
          />
          <CheckStep
            ready={ready}
            summary={summary}
            notice={
              scenario && fileRange ? (
                <ScenarioNotice
                  scenario={scenario}
                  hasSession={hasSession}
                  isGuest={session?.user.isAnonymous ?? false}
                  saved={saved}
                  file={fileRange}
                  savedTinderId={uploadContext?.userProfile?.tinderId ?? null}
                  newDays={newDays}
                  isBackwardMerge={isBackwardMerge}
                  identityMismatch={identityMismatch}
                />
              ) : null
            }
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
            consent={consent}
            onConsent={(next) => {
              if (next.photos !== consent.photos) {
                trackEvent("upload_consent_photos_toggled", {
                  provider: "tinder",
                  consentGiven: next.photos,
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
            blockedReason={blockedReason}
            submitLabel={submitLabel}
            onSubmit={() => void submitter.submit()}
            phase={submitter.phase}
            error={submitter.error}
            blurredCount={blur.uploads.length}
          />
        </div>

        <div className="flex flex-col gap-4 lg:sticky lg:top-6">
          <UploadSummaryPanel
            payload={payload}
            summary={summary}
            consent={consent}
            matchMessages={matchMessages}
            blur={{
              previews: blur.previews,
              done: blur.done,
              blurring: blur.blurring,
              failed: blur.failed,
            }}
            gender={askGender ? answer.gender : null}
            onBrokenPhoto={(url) =>
              setBrokenPhotos((prev) => new Set(prev).add(url))
            }
          />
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
    </div>
  );
}
