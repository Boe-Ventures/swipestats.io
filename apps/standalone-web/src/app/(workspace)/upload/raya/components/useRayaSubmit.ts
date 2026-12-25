"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { upload } from "@vercel/blob/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { env } from "@/env";
import { useAnalytics } from "@/contexts/AnalyticsProvider";
import { useDomain } from "@/domain/react";
import type { SwipestatsRayaProfilePayload } from "@/lib/interfaces/RayaDataJSON";
import { authClient } from "@/server/better-auth/client";

import { filterRayaPayload, type RayaConsent } from "../raya-upload-summary";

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
  consent,
  brokenPhotos,
}: {
  /** Null until a file is read. */
  payload: SwipestatsRayaProfilePayload | null;
  consent: RayaConsent;
  brokenPhotos: ReadonlySet<string>;
}) {
  const { trackEvent } = useAnalytics();
  const router = useRouter();
  const domain = useDomain();
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const [phase, setPhase] = useState<SubmitPhase>("idle");
  const [error, setError] = useState<string | null>(null);

  const saveMutation = useMutation(
    domain.rayaProfile.saveProfile.mutationOptions({
      onSuccess: ({ rayaId }) => {
        setPhase("opening");
        void queryClient.invalidateQueries({
          queryKey: domain.user.getUploadedProfiles.key(),
        });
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

    const user = payload.anonymizedRayaJson.User;
    const photoCount = user.photos.length;
    trackEvent("upload_submit_clicked", {
      provider: "raya",
      rayaId: payload.rayaId,
      photoCount: consent.photos ? photoCount : 0,
      hasPhotos: photoCount > 0,
      hasPhotosConsent: consent.photos,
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
      const json = filterRayaPayload(payload, consent, brokenPhotos);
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
      saveMutation.mutate({
        rayaId: payload.rayaId,
        blobUrl,
        consentPhotos: consent.photos,
        consentWork: consent.work,
      });
    } catch (err) {
      console.error("Upload error:", err);
      setPhase("idle");
      setError("Saving your profile failed. Try again.");
    }
  };

  return { submit, phase, busy, error };
}
