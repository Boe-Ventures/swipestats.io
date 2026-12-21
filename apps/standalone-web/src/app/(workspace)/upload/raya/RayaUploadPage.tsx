"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { useDomain } from "@/domain/react";
import type { SwipestatsRayaProfilePayload } from "@/lib/interfaces/RayaDataJSON";
import { authClient } from "@/server/better-auth/client";

import { kicker } from "../_components/panel";
import { useBlurredPhotos } from "../_components/useBlurredPhotos";
import { UploadStep } from "../_components/UploadStep";
import { RayaCheckStep } from "./components/RayaCheckStep";
import { RayaFileStep } from "./components/RayaFileStep";
import {
  RayaScenarioNotice,
  type RayaScenario,
} from "./components/RayaScenarioNotice";
import { RayaSummaryPanel } from "./components/RayaSummaryPanel";
import { useRayaFileReader } from "./components/useRayaFileReader";
import { useRayaSubmit } from "./components/useRayaSubmit";
import {
  rayaDay,
  summarizeRayaPayload,
  type RayaConsent,
  type RayaLeftBehind,
} from "./raya-upload-summary";

function RequestStep({ done }: { done: boolean }) {
  return (
    <UploadStep
      n={1}
      state={done ? "done" : "active"}
      title="Get your export from Raya"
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
            Raya has no download page. Email{" "}
            <a
              href="mailto:members@rayatheapp.com?subject=Personal%20data%20request"
              className="text-primary font-semibold hover:underline"
            >
              members@rayatheapp.com
            </a>{" "}
            from the address on your Raya account and ask for a copy of your
            personal data.
          </p>
          <p>
            Their support team puts it together by hand, so timing varies. The
            zip comes back in the same email thread. Already have it? Go
            straight to step 2.
          </p>
        </div>
      )}
    </UploadStep>
  );
}

export function RayaUploadPage() {
  const domain = useDomain();
  const { data: session, isPending: sessionLoading } = authClient.useSession();

  const [payload, setPayload] = useState<SwipestatsRayaProfilePayload | null>(
    null,
  );
  const [leftBehind, setLeftBehind] = useState<RayaLeftBehind | null>(null);
  const [consent, setConsent] = useState<RayaConsent>({
    photos: true,
    work: true,
    terms: false,
  });
  const [brokenPhotos, setBrokenPhotos] = useState<ReadonlySet<string>>(
    new Set(),
  );

  const reader = useRayaFileReader((result) => {
    setPayload(result.payload);
    setLeftBehind(result.leftBehind);
    setBrokenPhotos(new Set());
  });

  const hasSession = !!session?.user;
  const { data: uploaded, isPending: profilesPending } = useQuery({
    ...domain.user.getUploadedProfiles.queryOptions({ input: undefined }),
    enabled: hasSession,
  });

  const summary = useMemo(
    () => (payload ? summarizeRayaPayload(payload) : null),
    [payload],
  );

  const savedProfile = hasSession ? (uploaded?.raya[0] ?? null) : null;
  const scenario: RayaScenario | null = !payload
    ? null
    : savedProfile && savedProfile.rayaId !== payload.rayaId
      ? { kind: "other_account" }
      : savedProfile
        ? {
            kind: "update",
            rayaId: savedProfile.rayaId,
            saved: {
              // Saved as UTC midnight of the Raya day; read back as that day.
              first: rayaDay(
                new Date(savedProfile.firstDayOnApp).toISOString(),
              ),
              last: rayaDay(new Date(savedProfile.lastDayOnApp).toISOString()),
            },
          }
        : {
            kind: "new",
            hasSession,
            isGuest: session?.user.isAnonymous ?? false,
          };

  const submitter = useRayaSubmit({ payload, consent, brokenPhotos });

  // Raya's export holds photo links only. Its photo server allows browser
  // reads, so faces are blurred here for the preview. Nothing shares Raya
  // photos, so no copies are stored; the links stay private to the owner.
  const blur = useBlurredPhotos(
    consent.photos && payload
      ? payload.anonymizedRayaJson.User.photos
          .filter((url) => !brokenPhotos.has(url))
          .map((url) => ({ key: url, file: url }))
      : [],
  );

  const blockedReason =
    scenario?.kind === "other_account"
      ? "Your account already has a different Raya profile."
      : !consent.terms
        ? "Tick the terms to upload."
        : null;
  const submitLabel =
    scenario?.kind === "update"
      ? "Update and open insights"
      : "Upload and open insights";

  // A guest submit starts a session, which starts the profile lookup: keep
  // the step open while sending so the progress stays on screen.
  const ready =
    !!payload &&
    (submitter.busy || (!sessionLoading && (!hasSession || !profilesPending)));

  return (
    <div className="flex flex-col gap-7">
      <header>
        <p className={kicker}>Raya</p>
        <h1 className="text-foreground mt-1.5 text-[clamp(30px,4vw,44px)] leading-[1.03] font-bold tracking-[-0.035em]">
          Add your Raya data
        </h1>
        <p className="text-muted-foreground mt-1.5 text-[15px]">
          Your export is read and cleaned in this browser. You check it before
          anything is sent.
        </p>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="bg-card overflow-hidden rounded-[18px] border">
          <RequestStep done={!!payload} />
          <RayaFileStep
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
              setLeftBehind(null);
              reader.reset();
            }}
          />
          <RayaCheckStep
            ready={ready}
            summary={summary}
            notice={
              scenario && summary ? (
                <RayaScenarioNotice
                  scenario={scenario}
                  file={{ first: summary.firstDay, last: summary.lastDay }}
                />
              ) : null
            }
            consent={consent}
            onConsent={setConsent}
            blockedReason={blockedReason}
            submitLabel={submitLabel}
            onSubmit={() => void submitter.submit()}
            phase={submitter.phase}
            error={submitter.error}
          />
        </div>

        <div className="flex flex-col gap-4 lg:sticky lg:top-6">
          <RayaSummaryPanel
            payload={payload}
            summary={summary}
            consent={consent}
            leftBehind={leftBehind}
            blur={blur}
            onBrokenPhoto={(url) =>
              setBrokenPhotos((prev) => new Set(prev).add(url))
            }
          />
        </div>
      </div>
    </div>
  );
}
