import type { PhotoChoice } from "./PhotoChoice";

export interface HingeConsentState extends PhotoChoice {
  terms: boolean;
  /** The employer's name. The job title is always included. */
  shareWorkInfo: boolean;
}

export const DEFAULT_HINGE_CONSENT: HingeConsentState = {
  terms: false,
  blurred: true,
  originals: true,
  shareWorkInfo: true,
};
