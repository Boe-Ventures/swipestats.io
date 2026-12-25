"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { upload } from "@vercel/blob/client";

import { env } from "@/env";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useAnalytics } from "@/contexts/AnalyticsProvider";
import { useDomain } from "@/domain/react";
import { transientDataBlobPath } from "@/lib/blob-paths";
import { includesPhotos } from "@/lib/interfaces/PhotoChoice";
import type { TinderConsentState } from "@/lib/interfaces/TinderConsent";
import type { SwipestatsProfilePayload } from "@/lib/interfaces/TinderDataJSON";
import { shouldReuseTransientUpload } from "@/lib/upload/transient-upload";
import { filterPayloadByConsent } from "@/lib/utils/filterTinderPayload";
import { authClient } from "@/server/better-auth/client";

import {
  saveBlurredPhotos,
  storeBlurredPhotos,
  type BlurredUpload,
} from "../../_components/saveBlurredPhotos";

export type UploadScenario =
  | "new_profile"
  | "new_user"
  | "same_tinderId"
  | "different_tinderId";

export type SubmitPhase =
  | "idle"
  | "session"
  | "uploading"
  | "processing"
  | "photos"
  | "opening";

interface SubmitOptions {
  /** Null until a file is read. */
  payload: SwipestatsProfilePayload | null;
  consent: TinderConsentState;
  scenario: UploadScenario | undefined;
  timezone?: string;
  country?: string;
  /** Sent after the profile is saved, when photos are included. */
  blurredPhotos: BlurredUpload[];
}

/**
 * Sends the cleaned export: starts a guest account when there is none,
 * uploads the consent-filtered JSON to a transient blob, then asks the
 * server to create, update or merge the profile. Errors come back as text for
 * the page to show; nothing uses `alert`.
 */
export function useTinderSubmit({
  payload,
  consent,
  scenario,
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
    serializedPayload: string;
  } | null>(null);
  // Blurred files already stored, so a retry doesn't store them twice.
  const storedCopies = useRef(new Map<File, string>());

  const mutationOptions = {
    onSuccess: async (data: { tinderId: string }) => {
      if (consent.originals && blurredPhotos.length > 0) {
        setPhase("photos");
        await saveBlurredPhotos("tinder", data.tinderId, blurredPhotos);
      }
      setPhase("opening");
      router.push(`/app/insights/tinder/${data.tinderId}`);
    },
    onError: (err: { message?: string; code?: string }) => {
      console.error("Error uploading profile:", err);
      // Another tab or an account conversion may have changed our upload target.
      void queryClient.invalidateQueries({
        queryKey: domain.profile.getUploadContext.key(),
      });
      // The owner-bound lease makes a pre-commit processing retry safe.
      if (!shouldReuseTransientUpload(err)) setUploadedBlob(null);
      setPhase("idle");
      setError(err.message || "Saving your profile failed. Try again.");
    },
  };
  const createMutation = useMutation(
    domain.profile.createProfile.mutationOptions(mutationOptions),
  );
  const updateMutation = useMutation(
    domain.profile.updateProfile.mutationOptions(mutationOptions),
  );
  const mergeMutation = useMutation(
    domain.profile.mergeAccounts.mutationOptions(mutationOptions),
  );

  const busy =
    phase !== "idle" ||
    createMutation.isPending ||
    updateMutation.isPending ||
    mergeMutation.isPending;

  const submit = async () => {
    if (busy || !scenario || !payload) return;
    setError(null);

    const json = payload.anonymizedTinderJson;
    const photoCount = Array.isArray(json.Photos) ? json.Photos.length : 0;
    trackEvent("upload_submit_clicked", {
      provider: "tinder",
      tinderId: payload.tinderId,
      photoCount: includesPhotos(consent) ? photoCount : 0,
      hasPhotos: photoCount > 0,
      hasPhotosConsent: includesPhotos(consent),
      hasWork: !!json.User.jobs?.[0],
      hasWorkConsent: consent.work,
      matchCount: json.Messages.length,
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

      // Reuse a transport blob only when it holds the exact allowlisted
      // payload shown now: consent and answers can change after a failure.
      const filtered = filterPayloadByConsent(payload, consent);
      if (consent.blurred && !consent.originals) {
        setPhase("uploading");
        try {
          filtered.anonymizedTinderJson.Photos = await storeBlurredPhotos(
            filtered.anonymizedTinderJson.Photos.map((photo) =>
              typeof photo === "string" ? { url: photo } : photo,
            ),
            blurredPhotos,
            storedCopies.current,
          );
        } catch (storeError) {
          console.error("Storing a blurred photo failed:", storeError);
          setPhase("idle");
          setError("Uploading your photos failed. Try again.");
          return;
        }
      }
      const serializedPayload = JSON.stringify(filtered.anonymizedTinderJson);
      const reusable =
        uploadedBlob?.serializedPayload === serializedPayload
          ? uploadedBlob
          : null;
      let blobUrl = reusable?.url ?? null;
      const uploadId = reusable?.uploadId ?? crypto.randomUUID();
      if (!blobUrl) {
        setPhase("uploading");
        try {
          const result = await upload(
            transientDataBlobPath("tinder", filtered.tinderId, uploadId),
            new Blob([serializedPayload], { type: "application/json" }),
            {
              access: env.NEXT_PUBLIC_UPLOAD_DATA_ACCESS,
              handleUploadUrl: "/api/blob/client-upload",
              clientPayload: JSON.stringify({
                resourceType: "tinder_data",
                tinderId: filtered.tinderId,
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
        setUploadedBlob({ uploadId, url: blobUrl, serializedPayload });
      }

      setPhase("processing");
      const uploadData = {
        tinderId: payload.tinderId,
        uploadId,
        blobUrl,
        timezone,
        country,
        consentPhotos: includesPhotos(consent),
        // A file without photos asked nothing about them.
        consentBlurred: photoCount > 0 ? consent.blurred : undefined,
        consentWork: consent.work,
      };
      if (scenario === "new_profile" || scenario === "new_user") {
        createMutation.mutate(uploadData);
      } else if (scenario === "same_tinderId") {
        updateMutation.mutate(uploadData);
      } else {
        mergeMutation.mutate(uploadData);
      }
    } catch (err) {
      console.error("Upload error:", err);
      setPhase("idle");
      setError("Saving your profile failed. Try again.");
    }
  };

  return { submit, phase, busy, error };
}
