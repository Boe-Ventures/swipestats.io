export const RESEARCH_PROVIDERS = ["TINDER", "HINGE", "RAYA"] as const;
export type ResearchProvider = (typeof RESEARCH_PROVIDERS)[number];

/** The profile's own ID, and the column other rows point at it with. */
export const ID_FIELDS = {
  TINDER: { id: "tinderId", owner: "tinderProfileId" },
  HINGE: { id: "hingeId", owner: "hingeProfileId" },
  RAYA: { id: "rayaId", owner: "rayaProfileId" },
} as const;
