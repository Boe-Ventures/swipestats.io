import type { PhotoChoice } from "./PhotoChoice";

export interface TinderConsentState extends PhotoChoice {
  /** The employer's name. The job title is always included. */
  work: boolean;
  terms: boolean;
}

export const DEFAULT_TINDER_CONSENT: TinderConsentState = {
  blurred: true,
  originals: true,
  work: true,
  terms: false, // Must be explicitly accepted
};
