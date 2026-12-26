"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { upload } from "@vercel/blob/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { env } from "@/env";
import { useAnalytics } from "@/contexts/AnalyticsProvider";
import { useDomain } from "@/domain/react";
import { transientDataBlobPath } from "@/lib/blob-paths";
import { includesPhotos } from "@/lib/interfaces/PhotoChoice";
import type { HingeConsentState } from "@/lib/interfaces/HingeConsent";
import type { SwipestatsHingeProfilePayload } from "@/lib/interfaces/HingeDataJSON";
import {
  canReuseHingeTransientUpload,
  prepareHingeTransientUpload,
} from "@/lib/upload/hinge-transient-upload";
import { shouldReuseTransientUpload } from "@/lib/upload/transient-upload";
import { authClient } from "@/server/better-auth/client";

import type { SaveChoice } from "../../_components/Notice";
import {
  storeBlurredPhotos,
  type BlurredUpload,
} from "../../_components/storeBlurredPhotos";

export type SubmitPhase =
  | "idle"
  | "session"
  | "uploading"
  | "processing"
  | "opening";

interface SubmitOptions {
  /** Null until the export is read. */
  payload: SwipestatsHingeProfilePayload | null;
  consent: HingeConsentState;
  /** Set once the saved profile is looked up. */
  scenario: string | undefined;
  choice: SaveChoice;
  timezone?: string;
  country?: string;
  /** The copies made in this browser, stored before the profile is saved. */
  blurredPhotos: BlurredUpload[];
}

/**
 * Sends the cleaned export: starts a guest session when there is none,
 * uploads the consent-filtered JSON to a transient blob, then asks the server
 * to save the profile. Errors come back as text for the
 * page to show; nothing uses `alert`.
 */
export function useHingeSubmit({
  payload,
  consent,
  scenario,
  choice,
  timezone,
  country,
  blurredPhotos,
}: SubmitOptions) {
  const { trackEvent } = useAnalytics();
  const router = useRouter();
  const domain = useDomain();
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const [phase, setPhase] = useState<SubmitPhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [uploadedBlob, setUploadedBlob] = useState<{
    uploadId: string;
    url: string;
    payloadKey: string;
  } | null>(null);

  // Blurred files already stored, so a retry doesn't store them twice.
  const storedCopies = useRef(new Map<File, string>());

  const saveMutation = useMutation(
    domain.hingeProfile.saveProfile.mutationOptions({
      onSuccess: (data) => {
        setPhase("opening");
        // Other pages load the new data when they open.
        void queryClient.invalidateQueries({ refetchType: "none" });
        router.push(`/app/insights/hinge/${data.hingeId}`);
      },
      onError: (err) => {
        console.error("Error uploading profile:", err);
        // The owner-bound lease makes a pre-commit processing retry safe.
        if (!shouldReuseTransientUpload(err)) setUploadedBlob(null);
        // Another tab or an account conversion may have changed what is saved.
        void queryClient.invalidateQueries({
          queryKey: domain.hingeProfile.getUploadContext.key(),
        });
        setPhase("idle");
        setError(err.message || "Saving your profile failed. Try again.");
      },
    }),
  );

  const busy = phase !== "idle" || saveMutation.isPending;

  const submit = async () => {
    // Never start a session or a transport blob without a target.
    if (busy || !scenario || !payload) return;
    setError(null);

    const json = payload.anonymizedHingeJson;
    const photoCount = json.Media?.length ?? 0;
    trackEvent("upload_submit_clicked", {
      provider: "hinge",
      hingeId: payload.hingeId,
      photoCount: includesPhotos(consent) ? photoCount : 0,
      hasPhotos: photoCount > 0,
      hasPhotosConsent: includesPhotos(consent),
      matchCount: json.CsvActivity ? null : json.Matches.length,
      scenario,
    });

    try {
      if (!session) {
        setPhase("session");
        const { error: signInError } = await authClient.signIn.anonymous({
          fetchOptions: { headers: { "X-Anonymous-Source": "upload_flow" } },
        });
        if (signInError) {
          setPhase("idle");
          setError("Starting a guest account failed. Try again.");
          return;
        }
      }

      // Reuse a transport blob only for the exact consent-filtered payload:
      // switches can change after a failure.
      let sent = payload;
      let everyCopyFailed = false;
      if (consent.blurred && json.Media) {
        setPhase("uploading");
        const Media = await storeBlurredPhotos(
          json.Media,
          blurredPhotos,
          consent.originals,
          storedCopies.current,
        );
        everyCopyFailed =
          !consent.originals && photoCount > 0 && Media.length === 0;
        sent = { ...payload, anonymizedHingeJson: { ...json, Media } };
      }
      const prepared = prepareHingeTransientUpload(sent, consent);
      const reusable =
        uploadedBlob &&
        canReuseHingeTransientUpload(
          uploadedBlob.payloadKey,
          prepared.payloadKey,
        )
          ? uploadedBlob
          : null;
      let blobUrl = reusable?.url ?? null;
      const uploadId = reusable?.uploadId ?? crypto.randomUUID();
      if (!blobUrl) {
        setPhase("uploading");
        try {
          const result = await upload(
            transientDataBlobPath("hinge", prepared.hingeId, uploadId),
            new Blob([prepared.blobBody], { type: "application/json" }),
            {
              access: env.NEXT_PUBLIC_UPLOAD_DATA_ACCESS,
              handleUploadUrl: "/api/blob/client-upload",
              clientPayload: JSON.stringify({
                resourceType: "hinge_data",
                hingeId: prepared.hingeId,
                uploadId,
              }),
            },
          );
          blobUrl = result.url;
        } catch (uploadError) {
          console.error("Upload error:", uploadError);
          setUploadedBlob(null);
          setPhase("idle");
          setError("Uploading failed. Check your connection and try again.");
          return;
        }
        setUploadedBlob({
          uploadId,
          url: blobUrl,
          payloadKey: prepared.payloadKey,
        });
      }

      setPhase("processing");
      saveMutation.mutate({
        hingeId: payload.hingeId,
        uploadId,
        blobUrl,
        timezone,
        country,
        // Without originals and without a single copy, nothing is left to share,
        // and originals from an earlier upload have to go too.
        consentPhotos: includesPhotos(consent) && !everyCopyFailed,
        // A file without photos asked nothing about them.
        consentBlurred: photoCount > 0 ? consent.blurred : undefined,
        consentWork: consent.shareWorkInfo,
        ...choice,
      });
    } catch (err) {
      console.error("Upload error:", err);
      setPhase("idle");
      setError("Saving your profile failed. Try again.");
    }
  };

  return { submit, phase, busy, error };
}
