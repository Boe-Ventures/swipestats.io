export interface TinderConsentState {
  photos: boolean;
  /** Also keep the unblurred originals, which only the owner sees. */
  originals: boolean;
  work: boolean;
  terms: boolean;
}

export const DEFAULT_TINDER_CONSENT: TinderConsentState = {
  photos: true,
  originals: true,
  work: true,
  terms: false, // Must be explicitly accepted
};
