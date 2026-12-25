"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { useDomain } from "@/domain/react";
import type { SwipestatsRayaProfilePayload } from "@/lib/interfaces/RayaDataJSON";
import { authClient } from "@/server/better-auth/client";

import { PreviewStep } from "../_components/PreviewStep";
import { UploadFrame } from "../_components/UploadFrame";
import { RayaChoices } from "./components/RayaChoices";
import { RayaFileStep } from "./components/RayaFileStep";
import {
  RayaScenarioNotice,
  type RayaScenario,
} from "./components/RayaScenarioNotice";
import { RayaPreview } from "./components/RayaSummaryPanel";
import { useRayaFileReader } from "./components/useRayaFileReader";
import { useRayaSubmit } from "./components/useRayaSubmit";
import {
  rayaDay,
  summarizeRayaPayload,
  type RayaConsent,
} from "./raya-upload-summary";

export function RayaUploadPage() {
  const domain = useDomain();
  const { data: session, isPending: sessionLoading } = authClient.useSession();

  const [payload, setPayload] = useState<SwipestatsRayaProfilePayload | null>(
    null,
  );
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
  // A guest submit starts a session, which starts this lookup again.
  const lookingUp = sessionLoading || (hasSession && profilesPending);
  const scenario: RayaScenario | null =
    !payload || lookingUp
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
                last: rayaDay(
                  new Date(savedProfile.lastDayOnApp).toISOString(),
                ),
              },
            }
          : { kind: "new" };

  const submitter = useRayaSubmit({ payload, consent, brokenPhotos });

  // Raya's export holds photo links, not files, and only their owner sees them.
  // So nothing is blurred: the preview shows the photos as they are kept.
  const photos =
    consent.photos && payload
      ? payload.anonymizedRayaJson.User.photos
          .filter((url) => !brokenPhotos.has(url))
          .map((url) => ({ url }))
      : [];

  const blockedReason = lookingUp
    ? "Checking your saved profile."
    : scenario?.kind === "other_account"
      ? "Your account already has a different Raya profile."
      : !consent.terms
        ? "Tick the terms to upload."
        : null;
  const submitLabel =
    scenario?.kind === "update" ? "Add to my profile" : "Upload";

  const ready = !!payload && !!summary;
  const startOver = () => {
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
          onChangeFile={startOver}
          photos={photos}
          blur={null}
          onBrokenPhoto={(url) =>
            setBrokenPhotos((prev) => new Set(prev).add(url))
          }
          preview={
            <RayaPreview
              payload={payload}
              summary={summary}
              consent={consent}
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
          {scenario && summary ? (
            <RayaScenarioNotice
              scenario={scenario}
              file={{ first: summary.firstDay, last: summary.lastDay }}
            />
          ) : null}
          <RayaChoices
            summary={summary}
            consent={consent}
            onConsent={setConsent}
          />
        </PreviewStep>
      ) : (
        <RayaFileStep
          phase={reader.phase}
          file={reader.file}
          error={reader.error}
          onFile={(file) => {
            setPayload(null);
            void reader.read(file);
          }}
        />
      )}
    </UploadFrame>
  );
}
