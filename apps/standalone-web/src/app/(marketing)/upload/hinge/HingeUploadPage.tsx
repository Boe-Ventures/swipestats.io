"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useDomain } from "@/domain/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { UploadLayout } from "../_components/UploadLayout";
import { DevAdminPanel } from "../_components/DevAdminPanel";
import { HingeGuidedUpload } from "./components/HingeGuidedUpload";
import { HingeProfilePreview } from "./components/HingeProfilePreview";
import { HingeSubmitButton } from "./components/HingeSubmitButton";
import { HingeEnhancement } from "./components/HingeEnhancement";
import { HingeTermsCheckbox } from "./components/HingeTermsCheckbox";
import type { SwipestatsHingeProfilePayload } from "@/lib/interfaces/HingeDataJSON";
import type { HingeConsentState } from "@/lib/interfaces/HingeConsent";
import { DEFAULT_HINGE_CONSENT } from "@/lib/interfaces/HingeConsent";
import { env } from "@/env";
import { deriveApproximateHingeBirthDate } from "@/lib/hinge/age";
import { parseHingeTimestampToDate } from "@/lib/hinge/timestamp";

interface HingeUploadPageProps {
  isUpdate: boolean;
  isDebug: boolean;
}

export function HingeUploadPage({ isUpdate, isDebug }: HingeUploadPageProps) {
  const [payload, setPayload] = useState<SwipestatsHingeProfilePayload | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [consent, setConsent] = useState<HingeConsentState>(
    DEFAULT_HINGE_CONSENT,
  );
  const [brokenImageUrls, setBrokenImageUrls] = useState<string[]>([]);

  // Fetch profile data after drag-and-drop to check if updating vs creating
  const domain = useDomain();
  const queryClient = useQueryClient();
  const hingeId = payload?.hingeId;
  const signupTime = payload?.anonymizedHingeJson.User.account.signup_time;
  const showDevTools = !env.NEXT_PUBLIC_IS_PRODUCTION;

  // Keep the server's approximation for low-confidence diagnostic context only.
  const birthDate = useMemo(() => {
    if (!payload) return undefined;
    const { account, profile } = payload.anonymizedHingeJson.User;
    return deriveApproximateHingeBirthDate(
      profile.age,
      account.last_seen,
    ).toISOString();
  }, [payload]);

  // Fetch upload context to determine scenario (new/additive/merge)
  const { data: uploadContext } = useQuery({
    ...domain.hingeProfile.getUploadContext.queryOptions({
      input: {
        hingeId,
        birthDate,
        signupTime,
      },
    }),
    enabled: !!hingeId,
    retry: false,
    staleTime: 60000, // Cache for 1 minute to avoid repeated calls
  });

  const deleteProfileMutation = useMutation(
    domain.admin.deleteHingeProfile.mutationOptions({
      onSuccess: () => {
        // Invalidate queries so they refetch with updated data
        void queryClient.invalidateQueries(
          domain.hingeProfile.get.queryOptions({
            input: { hingeId: hingeId ?? "" },
          }),
        );
        void queryClient.invalidateQueries(
          domain.hingeProfile.getUploadContext.queryOptions({
            input: {
              hingeId,
              birthDate,
              signupTime,
            },
          }),
        );
        alert("Profile deleted successfully!");
        setPayload(null); // Reset to upload state
      },
      onError: (error) => {
        alert(`Failed to delete profile: ${error.message}`);
      },
    }),
  );

  // Detect backward merge attempt (uploading older account after already having newer one)
  // For Hinge, we use createDate (signup time) to determine chronological order
  const isBackwardMerge = useMemo(() => {
    if (
      !payload ||
      uploadContext?.requiresGuestChoice ||
      uploadContext?.scenario !== "different_hingeId" ||
      !uploadContext?.userProfile?.createDate
    ) {
      return false;
    }
    const newSignupTime = parseHingeTimestampToDate(
      payload.anonymizedHingeJson.User.account.signup_time,
    );
    const existingCreateDate = new Date(uploadContext.userProfile.createDate);
    return newSignupTime < existingCreateDate;
  }, [uploadContext, payload]);

  // Filter out broken images from payload
  const getFilteredPayload = (
    payload: SwipestatsHingeProfilePayload,
  ): SwipestatsHingeProfilePayload => {
    if (brokenImageUrls.length === 0) {
      return payload;
    }

    const brokenUrlsSet = new Set(brokenImageUrls);
    const filteredMedia = Array.isArray(payload.anonymizedHingeJson.Media)
      ? payload.anonymizedHingeJson.Media.filter((mediaItem) => {
          return !brokenUrlsSet.has(mediaItem.url);
        })
      : [];

    return {
      ...payload,
      anonymizedHingeJson: {
        ...payload.anonymizedHingeJson,
        Media: filteredMedia,
      },
    };
  };

  // Before extraction: show centered upload layout
  if (!payload) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center justify-center">
          {/* Header */}
          <div className="mb-6 text-center">
            <h1 className="dark:text-foreground text-2xl font-bold text-gray-900 sm:text-3xl">
              {isUpdate ? "Update Your Hinge Data" : "Upload Your Hinge Data"}
            </h1>
            <p className="dark:text-muted-foreground mt-2 text-sm text-gray-600 sm:text-base">
              {isUpdate
                ? "Upload new data to update your profile and insights"
                : "Upload your Hinge data files to get personalized insights"}
            </p>
          </div>

          {/* File Upload - Centered */}
          <div className="w-full">
            <HingeGuidedUpload
              onComplete={setPayload}
              onUploadStart={() => setError(null)}
            />
          </div>
        </div>
      </div>
    );
  }

  // After extraction: show two-column layout with success state
  return (
    <UploadLayout
      leftColumn={
        <>
          {/* Header */}
          <div className="mb-6">
            <h1 className="dark:text-foreground text-2xl font-bold text-gray-900 sm:text-3xl">
              {isUpdate ? "Update Your Hinge Data" : "Upload Your Hinge Data"}
            </h1>
            <p className="dark:text-muted-foreground mt-2 text-sm text-gray-600 sm:text-base">
              {isUpdate
                ? "Upload new data to update your profile and insights"
                : "Upload your Hinge data files to get personalized insights"}
            </p>
          </div>

          {/* Enhancement Forms */}
          <HingeEnhancement
            payload={payload}
            consent={consent}
            onConsentChange={setConsent}
          />

          {/* Terms and Conditions */}
          <div className="mt-4">
            <HingeTermsCheckbox
              checked={consent.terms}
              onCheckedChange={(checked) =>
                setConsent({ ...consent, terms: checked })
              }
            />
          </div>

          {/* Submit button */}
          <div className="mt-6">
            <HingeSubmitButton
              payload={getFilteredPayload(payload)}
              isUpdate={isUpdate}
              disabled={
                !!error ||
                isBackwardMerge ||
                (uploadContext?.identityMismatch ?? false)
              }
              consent={consent}
              uploadContext={uploadContext}
            />
          </div>

          {/* User-facing notification - scenario-based */}
          {uploadContext?.scenario === "same_hingeId" &&
            !uploadContext.requiresGuestChoice && (
              <div className="mt-6 rounded-lg border-2 border-green-300 bg-green-50 p-4 dark:border-green-800 dark:bg-green-950/40">
                <h3 className="mb-1 text-sm font-semibold text-green-900 dark:text-green-200">
                  Adding to Existing Profile
                </h3>
                <p className="text-xs text-green-700 dark:text-green-400">
                  Your data will be merged with your existing profile. New
                  matches and interactions will be added. Nothing will be lost.
                </p>
                {uploadContext.userProfile && (
                  <p className="mt-1 text-xs text-green-600 dark:text-green-400">
                    Existing profile created:{" "}
                    {new Date(
                      uploadContext.userProfile.createDate,
                    ).toLocaleDateString()}
                  </p>
                )}
                {uploadContext.userProfile && (
                  <a
                    href={`/insights/hinge/${uploadContext.userProfile.hingeId}`}
                    className="mt-2 inline-block text-xs font-semibold text-green-800 underline underline-offset-4 hover:no-underline dark:text-green-200"
                  >
                    Already uploaded? View your insights instead →
                  </a>
                )}
              </div>
            )}

          {uploadContext?.scenario === "different_hingeId" &&
            !uploadContext.requiresGuestChoice &&
            !isBackwardMerge &&
            !uploadContext?.identityMismatch && (
              <div className="mt-6 rounded-lg border-2 border-amber-300 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/40">
                <h3 className="mb-1 text-sm font-semibold text-amber-900 dark:text-amber-200">
                  Merging Accounts
                </h3>
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  You have an existing profile with a different Hinge ID. This
                  upload will merge your old account data into your new account.
                </p>
                {uploadContext.userProfile && (
                  <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                    Old: {uploadContext.userProfile.hingeId.slice(0, 8)}... →
                    New: {hingeId?.slice(0, 8)}...
                  </p>
                )}
              </div>
            )}

          {uploadContext?.scenario === "different_hingeId" &&
            !uploadContext.requiresGuestChoice &&
            isBackwardMerge && (
              <div className="mt-6 rounded-lg border-2 border-red-300 bg-red-50 p-4 dark:border-red-800 dark:bg-red-950/40">
                <h3 className="mb-1 text-sm font-semibold text-red-900 dark:text-red-200">
                  Wrong Order - Older Account Detected
                </h3>
                <p className="text-xs text-red-700 dark:text-red-400">
                  This file is from an older Hinge account than your current
                  profile. Account merges must go from older to newer to avoid
                  data issues.
                </p>
                <p className="mt-2 text-xs text-red-600 dark:text-red-400">
                  <strong>To fix:</strong> Delete your current profile first,
                  then upload this older file, then upload your newer account.
                </p>
                {uploadContext.userProfile && (
                  <p className="mt-2 text-xs text-red-500">
                    Your profile created:{" "}
                    {new Date(
                      uploadContext.userProfile.createDate,
                    ).toLocaleDateString()}
                    <br />
                    This file created:{" "}
                    {parseHingeTimestampToDate(
                      payload.anonymizedHingeJson.User.account.signup_time,
                    ).toLocaleDateString()}
                  </p>
                )}
              </div>
            )}

          {uploadContext?.scenario === "different_hingeId" &&
            !uploadContext.requiresGuestChoice &&
            uploadContext?.identityMismatch && (
              <div className="mt-6 rounded-lg border-2 border-red-300 bg-red-50 p-4 dark:border-red-800 dark:bg-red-950/40">
                <h3 className="mb-1 text-sm font-semibold text-red-900 dark:text-red-200">
                  Identity Mismatch Detected
                </h3>
                <p className="text-xs text-red-700 dark:text-red-400">
                  These profiles appear to be from different people
                  (age/birthdate mismatch). This usually happens when testing
                  with different users&apos; data.
                </p>
                <p className="mt-2 text-xs text-red-600 dark:text-red-400">
                  <strong>To fix:</strong> Delete your current profile first
                  before uploading test data.
                </p>
              </div>
            )}

          {(uploadContext?.scenario === "new_user" ||
            uploadContext?.scenario === "new_profile") && (
            <div className="mt-6 rounded-lg border border-blue-200 bg-blue-50 p-4 dark:border-blue-800 dark:bg-blue-950/40">
              <h3 className="mb-1 text-sm font-semibold">Uploaded before?</h3>
              <p className="text-xs">
                Sign in to the SwipeStats account you used before to keep your
                existing insights and purchases together. If you uploaded as a
                guest, open the original browser and sign in there first.
              </p>
              <p className="mt-2 text-xs">
                You can also continue here to import a separate copy from these
                files. This will not recover earlier uploads or purchases from
                another session. Contact support if you need help recovering
                them.
              </p>
              <Link
                href="/signin"
                className="mt-3 inline-block text-xs font-medium underline"
              >
                Sign in
              </Link>
            </div>
          )}

          {/* Dev Admin Card - visible on localhost and preview deployments, hidden on production */}
          {showDevTools &&
            uploadContext &&
            uploadContext.scenario !== "new_user" &&
            uploadContext.scenario !== "new_profile" && (
              <DevAdminPanel
                provider="hinge"
                uploadContext={uploadContext}
                onDeleteProfile={(hingeId) =>
                  deleteProfileMutation.mutate({ hingeId })
                }
                isDeletingProfile={deleteProfileMutation.isPending}
              />
            )}

          {/* Debug Info */}
          {isDebug && (
            <details className="dark:border-border dark:bg-background rounded-lg border border-gray-200 bg-gray-50 p-4">
              <summary className="cursor-pointer font-mono text-xs">
                Debug: Raw Payload
              </summary>
              <pre className="mt-2 overflow-auto text-xs">
                {JSON.stringify(payload, null, 2)}
              </pre>
            </details>
          )}
        </>
      }
      rightColumn={
        <HingeProfilePreview
          payload={payload}
          consent={consent}
          onBrokenImagesDetected={setBrokenImageUrls}
        />
      }
    />
  );
}
