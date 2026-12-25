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
import type { HingeConsentState } from "@/lib/interfaces/HingeConsent";
import type { SwipestatsHingeProfilePayload } from "@/lib/interfaces/HingeDataJSON";
import {
  canReuseHingeTransientUpload,
  prepareHingeTransientUpload,
} from "@/lib/upload/hinge-transient-upload";
import { shouldReuseTransientUpload } from "@/lib/upload/transient-upload";
import { authClient } from "@/server/better-auth/client";

import {
  saveBlurredPhotos,
  storeBlurredPhotos,
  type BlurredUpload,
} from "../../_components/saveBlurredPhotos";

export type HingeUploadScenario =
  | "new_profile"
  | "new_user"
  | "same_hingeId"
  | "different_hingeId";

export type SubmitPhase =
  | "idle"
  | "session"
  | "uploading"
  | "processing"
  | "photos"
  | "opening";

interface SubmitOptions {
  /** Null until the export is read. */
  payload: SwipestatsHingeProfilePayload | null;
  consent: HingeConsentState;
  scenario: HingeUploadScenario | undefined;
  /** The guest profile this upload replaces, once the guest has agreed. */
  guestReplacementProfileId: string | undefined;
  timezone?: string;
  country?: string;
  /** Sent after the profile is saved, when photos are included. */
  blurredPhotos: BlurredUpload[];
}

/**
 * Sends the cleaned export: starts a guest session when there is none,
 * uploads the consent-filtered JSON to a transient blob, then asks the server
 * to create, update or merge the profile. Errors come back as text for the
 * page to show; nothing uses `alert`.
 */
export function useHingeSubmit({
  payload,
  consent,
  scenario,
  guestReplacementProfileId,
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

  const mutationOptions = {
    onSuccess: async (data: { hingeId: string }) => {
      if (consent.originals && blurredPhotos.length > 0) {
        setPhase("photos");
        await saveBlurredPhotos("hinge", data.hingeId, blurredPhotos);
      }
      setPhase("opening");
      await Promise.all([
        queryClient.invalidateQueries(
          domain.event.list.queryOptions({ input: undefined }),
        ),
        queryClient.invalidateQueries(
          domain.hingeProfile.getWithStats.queryOptions({
            input: { hingeId: data.hingeId },
          }),
        ),
      ]);
      router.push(`/app/insights/hinge/${data.hingeId}`);
    },
    onError: (err: { message?: string; code?: string }) => {
      console.error("Error uploading profile:", err);
      // The owner-bound lease makes a pre-commit processing retry safe.
      if (!shouldReuseTransientUpload(err)) setUploadedBlob(null);
      // The target changed, for example after a guest made an account.
      if (
        ["PRECONDITION_FAILED", "CONFLICT", "NOT_FOUND"].includes(
          err.code ?? "",
        )
      ) {
        void queryClient.invalidateQueries({
          queryKey: domain.hingeProfile.getUploadContext.key(),
        });
      }
      setPhase("idle");
      setError(err.message || "Saving your profile failed. Try again.");
    },
  };
  const createMutation = useMutation(
    domain.hingeProfile.createProfile.mutationOptions(mutationOptions),
  );
  const updateMutation = useMutation(
    domain.hingeProfile.updateProfile.mutationOptions(mutationOptions),
  );
  const mergeMutation = useMutation(
    domain.hingeProfile.mergeAccounts.mutationOptions(mutationOptions),
  );

  const busy =
    phase !== "idle" ||
    createMutation.isPending ||
    updateMutation.isPending ||
    mergeMutation.isPending;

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
          setError("Starting a guest session failed. Try again.");
          return;
        }
      }

      // Reuse a transport blob only for the exact consent-filtered payload:
      // switches can change after a failure.
      let sent = payload;
      if (consent.blurred && !consent.originals) {
        setPhase("uploading");
        try {
          // Videos and photos without a file here can't be blurred, so they
          // are left out.
          const Media = await storeBlurredPhotos(
            json.Media ?? [],
            blurredPhotos,
            storedCopies.current,
          );
          sent = { ...payload, anonymizedHingeJson: { ...json, Media } };
        } catch (storeError) {
          console.error("Storing a blurred photo failed:", storeError);
          setPhase("idle");
          setError("Uploading your photos failed. Try again.");
          return;
        }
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
      const uploadData = {
        hingeId: payload.hingeId,
        uploadId,
        blobUrl,
        timezone,
        country,
        consentPhotos: includesPhotos(consent),
        // A file without photos asked nothing about them.
        consentBlurred: photoCount > 0 ? consent.blurred : undefined,
        consentWork: consent.shareWorkInfo,
        guestReplacementProfileId,
      };
      if (scenario === "new_profile" || scenario === "new_user") {
        createMutation.mutate(uploadData);
      } else if (scenario === "same_hingeId") {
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

  const forgetUpload = () => setUploadedBlob(null);

  return { submit, phase, busy, error, forgetUpload };
}
