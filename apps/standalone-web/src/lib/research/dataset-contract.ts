import { researchRecordId, type ResearchProvider } from "./record-id";

/** 1.1 added Hinge and Raya, `provider` and `conversationCount`. */
export const RESEARCH_DATASET_VERSION = "1.1";
type Row = Record<string, unknown>;

/** The profile's own ID, and the column other rows point at it with. */
const ID_FIELDS = {
  TINDER: { id: "tinderId", owner: "tinderProfileId" },
  HINGE: { id: "hingeId", owner: "hingeProfileId" },
  RAYA: { id: "rayaId", owner: "rayaProfileId" },
};
const OWNER_FIELDS = Object.values(ID_FIELDS).map(({ owner }) => owner);

/** Every other profile column flows through as the schema evolves. */
const EXCLUDED_PROFILE_FIELDS = new Set([
  "userId",
  "computed",
  "llmAnalyzedAt",
  "archiveConsent",
  // The uploader's own text and photos.
  "bio",
  "bioOriginal",
  "photoUrls",
  // Together with city these could identify someone. Age, job title and
  // education level stay. The raw job and school lists repeat the names.
  "birthDate",
  "company",
  "companyDisplayed",
  "school",
  "schoolDisplayed",
  "college",
  "jobsRaw",
  "schoolsRaw",
  "workplaces",
  "workplacesDisplayed",
  "schools",
  "schoolsDisplayed",
  "hometowns",
  "hometownsDisplayed",
  "deviceOsVersions",
  "appVersions",
  // Every like with its time and comment. The daily rows count them.
  "csvActivity",
]);
/** Hinge's own answers. Anything else is text the person wrote themselves. */
const DATING_INTENTIONS = new Set([
  "",
  "Life partner",
  "Long-term relationship",
  "Long-term relationship, open to short",
  "Long-term, open to short",
  "Short-term relationship, open to long",
  "Short-term relationship",
  "Figuring out my dating goals",
  "Prefer Not to Say",
]);
/** Daily age changes on the birthday, which gives away the birth date. */
const EXCLUDED_USAGE_FIELDS = new Set(["userAgeThisDay", "likeTimes"]);

const without = (row: Row, fields: Set<string>): Row =>
  Object.fromEntries(Object.entries(row).filter(([key]) => !fields.has(key)));

/** Employers typed as a job title and answers in the person's own words go too. */
function withoutOwnWords(profile: Row): Row {
  const employers = [profile.company, profile.workplaces]
    .flat()
    .filter((name): name is string => typeof name === "string" && name !== "")
    .map((name) => name.toLowerCase());
  const safe = (title: unknown) =>
    typeof title === "string" &&
    employers.some((name) => title.toLowerCase().includes(name))
      ? null
      : title;
  return {
    ...profile,
    ...("jobTitle" in profile && { jobTitle: safe(profile.jobTitle) }),
    ...("occupation" in profile && { occupation: safe(profile.occupation) }),
    ...(typeof profile.datingIntention === "string" &&
      !DATING_INTENTIONS.has(profile.datingIntention) && {
        datingIntention: null,
      }),
  };
}

export type ResearchProfileInput = {
  provider: ResearchProvider;
  profile: Row;
  meta: Row | null;
  usage: Row[];
  matchCount: number | string;
  /** Chats on record. In Raya, days with messages: its file has no chats. */
  conversationCount: number;
};

export function serializeResearchProfile(
  input: ResearchProfileInput & { idSecret: string },
) {
  const { id, owner } = ID_FIELDS[input.provider];
  const sourceId = input.profile[id];
  if (typeof sourceId !== "string" || !sourceId)
    throw new Error("Missing research profile ID");
  for (const count of [input.matchCount, input.conversationCount])
    if (!Number.isInteger(Number(count)) || Number(count) < 0)
      throw new Error("Invalid match count");
  const recordId = researchRecordId(input.provider, sourceId, input.idSecret);
  const owned = (row: Row): Row => {
    if (
      row[owner] !== sourceId ||
      OWNER_FIELDS.some((field) => field !== owner && row[field] != null)
    )
      throw new Error("Research row does not belong to the selected profile");
    return { ...row, [owner]: recordId };
  };
  return {
    type: "profile" as const,
    provider: input.provider,
    profile: {
      ...without(withoutOwnWords(input.profile), EXCLUDED_PROFILE_FIELDS),
      [id]: recordId,
    },
    meta: input.meta && owned(input.meta),
    usage: input.usage.map((row) => owned(without(row, EXCLUDED_USAGE_FIELDS))),
    matchCount: input.matchCount,
    conversationCount: input.conversationCount,
  };
}
