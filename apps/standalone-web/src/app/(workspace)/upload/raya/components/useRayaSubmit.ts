"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { upload } from "@vercel/blob/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { env } from "@/env";
import { useAnalytics } from "@/contexts/AnalyticsProvider";
import { useDomain } from "@/domain/react";
import { includesPhotos } from "@/lib/interfaces/PhotoChoice";
import type { SwipestatsRayaProfilePayload } from "@/lib/interfaces/RayaDataJSON";
import {
  getBrowserTimezone,
  getCountryFromTimezone,
} from "@/lib/utils/timezone";
import { authClient } from "@/server/better-auth/client";

import {
  storeBlurredPhotos,
  type BlurredUpload,
} from "../../_components/storeBlurredPhotos";
import type { RayaConsent } from "../raya-upload-summary";

export type SubmitPhase =
  | "idle"
  | "session"
  | "uploading"
  | "processing"
  | "opening";

/**
 * Sends the cleaned export: starts a guest session when there is none,
 * uploads the consent-filtered JSON to Vercel Blob, then asks the server to
 * save the profile. Errors come back as text for the page to show.
 */
export function useRayaSubmit({
  payload,
  photoCount,
  consent,
  startOver,
  blurredPhotos,
}: {
  /** The choices applied. Null until a file is read. */
  payload: SwipestatsRayaProfilePayload | null;
  /** How many photos the file holds, before the choices. */
  photoCount: number;
  consent: RayaConsent;
  startOver: boolean;
  /** The copies made in this browser, stored before the profile is saved. */
  blurredPhotos: BlurredUpload[];
}) {
  const { trackEvent } = useAnalytics();
  const router = useRouter();
  const domain = useDomain();
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const [phase, setPhase] = useState<SubmitPhase>("idle");
  const [error, setError] = useState<string | null>(null);
  // Blurred files already stored, so a retry doesn't store them twice.
  const storedCopies = useRef(new Map<File, string>());

  const saveMutation = useMutation(
    domain.rayaProfile.saveProfile.mutationOptions({
      onSuccess: ({ rayaId }) => {
        setPhase("opening");
        // Other pages load the new data when they open.
        void queryClient.invalidateQueries({ refetchType: "none" });
        router.push(`/app/insights/raya/${rayaId}`);
      },
      onError: (mutationError) => {
        console.error("Error saving Raya profile:", mutationError);
        setPhase("idle");
        setError(
          mutationError.message || "Saving your profile failed. Try again.",
        );
      },
    }),
  );

  const busy = phase !== "idle" || saveMutation.isPending;

  const submit = async () => {
    if (busy || !payload || !consent.terms) return;
    setError(null);

    let json = payload.anonymizedRayaJson;
    const user = json.User;
    trackEvent("upload_submit_clicked", {
      provider: "raya",
      rayaId: payload.rayaId,
      photoCount: includesPhotos(consent) ? photoCount : 0,
      hasPhotos: photoCount > 0,
      hasPhotosConsent: includesPhotos(consent),
      hasWork: !!user.occupation || !!user.company,
      hasWorkConsent: consent.work,
      matchCount: payload.anonymizedRayaJson.Summary.matches,
      scenario: "create_or_refresh",
    });

    try {
      if (!session) {
        setPhase("session");
        const { error: sessionError } = await authClient.signIn.anonymous({
          fetchOptions: { headers: { "X-Anonymous-Source": "upload_flow" } },
        });
        if (sessionError) {
          setPhase("idle");
          setError("Starting a guest account failed. Try again.");
          return;
        }
      }

      setPhase("uploading");
      let everyCopyFailed = false;
      if (consent.blurred) {
        const photos = await storeBlurredPhotos(
          user.photos,
          blurredPhotos,
          consent.originals,
          storedCopies.current,
        );
        everyCopyFailed =
          !consent.originals && photoCount > 0 && photos.length === 0;
        json = { ...json, User: { ...user, photos } };
      }
      const date = new Date().toISOString().slice(0, 10);
      let blobUrl: string;
      try {
        const blob = await upload(
          `raya-data/${payload.rayaId}/${date}/data.json`,
          new Blob([JSON.stringify(json)], { type: "application/json" }),
          {
            access: env.NEXT_PUBLIC_UPLOAD_DATA_ACCESS,
            handleUploadUrl: "/api/blob/client-upload",
            clientPayload: JSON.stringify({
              resourceType: "raya_data",
              rayaId: payload.rayaId,
            }),
          },
        );
        blobUrl = blob.url;
      } catch (uploadError) {
        console.error("Upload error:", uploadError);
        setPhase("idle");
        setError("Uploading failed. Check your connection and try again.");
        return;
      }

      setPhase("processing");
      const timezone = getBrowserTimezone();
      saveMutation.mutate({
        blobUrl,
        timezone,
        country: getCountryFromTimezone(timezone),
        // Without originals and without a single copy, nothing is left to share,
        // and originals from an earlier upload have to go too.
        consentPhotos: includesPhotos(consent) && !everyCopyFailed,
        // A file without photos asked nothing about them.
        consentBlurred: photoCount > 0 ? consent.blurred : undefined,
        consentWork: consent.work,
        startOver,
      });
    } catch (err) {
      console.error("Upload error:", err);
      setPhase("idle");
      setError("Saving your profile failed. Try again.");
    }
  };

  return { submit, phase, busy, error };
}
