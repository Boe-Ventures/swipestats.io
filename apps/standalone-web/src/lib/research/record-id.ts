import { createHmac } from "node:crypto";

export const RESEARCH_PROVIDERS = ["TINDER", "HINGE", "RAYA"] as const;
export type ResearchProvider = (typeof RESEARCH_PROVIDERS)[number];

/** Private ID for one person's record in research files. Stored profile IDs can
 * be derived from a birth date and open shared stats pages, so they stay out.
 * The same profile and secret always give the same ID. */
export function researchRecordId(
  provider: ResearchProvider,
  profileId: string,
  secret: string,
) {
  if (!secret) throw new Error("Research record IDs require a secret");
  const digest = createHmac("sha256", secret)
    .update(`research:${provider}:${profileId}`)
    .digest("hex");
  return `person_${digest.slice(0, 32)}`;
}
