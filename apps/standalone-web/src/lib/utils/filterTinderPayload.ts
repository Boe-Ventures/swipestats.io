import type { SwipestatsProfilePayload } from "@/lib/interfaces/TinderDataJSON";
import { includesPhotos } from "@/lib/interfaces/PhotoChoice";
import type { TinderConsentState } from "@/lib/interfaces/TinderConsent";

/**
 * Filters the Tinder payload based on user consent.
 * Returns a new payload with filtered data without mutating the original.
 * Note: The job title and education are always included, as neither is specific
 * enough to point at one person.
 */
export function filterPayloadByConsent(
  payload: SwipestatsProfilePayload,
  consent: TinderConsentState,
): SwipestatsProfilePayload {
  const filtered: SwipestatsProfilePayload = {
    ...payload,
    anonymizedTinderJson: {
      ...payload.anonymizedTinderJson,
      User: {
        ...payload.anonymizedTinderJson.User,
      },
    },
  };

  // Remove photos if not consented
  if (!includesPhotos(consent)) {
    filtered.anonymizedTinderJson.Photos = [];
  }

  // Remove the employer if not consented. The job title stays.
  if (!consent.work) {
    filtered.anonymizedTinderJson.User.jobs =
      payload.anonymizedTinderJson.User.jobs?.flatMap(({ title }) =>
        title ? [{ title }] : [],
      );
  }

  // Education is always included (not filtered)

  return filtered;
}
