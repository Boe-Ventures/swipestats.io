import { researchRecordId } from "./record-id";

/** Research-table columns flow through as the schema evolves. Application fields
 * attached to a research profile retain the established export exclusions.
 */
export const RESEARCH_DATASET_VERSION = "1.0";
type Row = Record<string, unknown>;
export function serializeResearchProfile(input: {
  profile: Row;
  meta: Row | null;
  usage: Row[];
  matchCount: number | string;
  idSecret: string;
}) {
  const sourceId = input.profile.tinderId;
  if (typeof sourceId !== "string" || !sourceId)
    throw new Error("Missing research profile ID");
  if (
    !Number.isInteger(Number(input.matchCount)) ||
    Number(input.matchCount) < 0
  )
    throw new Error("Invalid match count");
  const assertOwner = (row: Row) => {
    if (row.tinderProfileId !== sourceId || row.hingeProfileId != null)
      throw new Error(
        "Research row does not belong to the selected Tinder profile",
      );
  };
  if (input.meta) assertOwner(input.meta);
  const recordId = researchRecordId("TINDER", sourceId, input.idSecret);
  const {
    userId: _userId,
    computed: _computed,
    llmAnalyzedAt: _llmAnalyzedAt,
    // `bio` is the uploader's own text, decoded. Both copies stay out.
    bio: _bio,
    bioOriginal: _bioOriginal,
    // Together with city these could identify someone. Age, job title and
    // education level stay. The raw job and school lists repeat the names.
    birthDate: _birthDate,
    company: _company,
    companyDisplayed: _companyDisplayed,
    school: _school,
    schoolDisplayed: _schoolDisplayed,
    college: _college,
    jobsRaw: _jobsRaw,
    schoolsRaw: _schoolsRaw,
    ...profile
  } = input.profile;
  return {
    type: "profile" as const,
    profile: { ...profile, tinderId: recordId } as Row,
    meta: input.meta && ({ ...input.meta, tinderProfileId: recordId } as Row),
    usage: input.usage.map((row): Row => {
      assertOwner(row);
      // Daily age changes on the birthday, which gives away the birth date.
      const { userAgeThisDay: _userAgeThisDay, ...usage } = row;
      return { ...usage, tinderProfileId: recordId };
    }),
    matchCount: input.matchCount,
  };
}
