import { expect, test } from "bun:test";
import { serializeResearchProfile } from "./dataset-contract";
import { researchRecordId } from "./record-id";
import { isResearchLicenseValid, isExportExpired } from "./access-policy";
test("research columns flow through while established internal fields stay excluded", () => {
  const profile = {
    tinderId: "stable-id",
    bio: "internal",
    birthDate: "internal",
    company: "internal",
    school: "internal",
    college: ["internal"],
    jobsRaw: [{ company: { name: "internal" } }],
    schoolsRaw: [{ name: "internal" }],
    jobTitle: "Engineer",
    interests: ["music"],
    userId: "account-secret",
    computed: true,
    createdAt: "2026-01-01",
    updatedAt: "2026-01-02",
    llmAnalyzedAt: "internal",
    bioOriginal: "internal",
    swipestatsVersion: "V4",
    futureResearchMetric: 42,
  };
  const meta = {
    id: "meta-id",
    tinderProfileId: "stable-id",
    messagesSentTotal: 20,
    futureResearchMetric: 42,
  };
  const usage = [
    {
      tinderProfileId: "stable-id",
      messagesSent: 2,
      userAgeThisDay: 30,
      futureResearchMetric: 42,
    },
  ];
  const result = serializeResearchProfile({
    provider: "TINDER",
    conversationCount: 3,
    profile,
    meta,
    usage,
    matchCount: 3,
    idSecret: "test-key",
  });
  const recordId = researchRecordId("TINDER", "stable-id", "test-key");
  expect(result.profile).toEqual({
    tinderId: recordId,
    interests: ["music"],
    jobTitle: "Engineer",
    futureResearchMetric: 42,
    createdAt: "2026-01-01",
    updatedAt: "2026-01-02",
    swipestatsVersion: "V4",
  });
  expect(result.meta?.id).toBe("meta-id");
  expect(result.meta?.tinderProfileId).toBe(recordId);
  expect(result.usage[0]?.tinderProfileId).toBe(recordId);
  expect(result.usage[0]).not.toHaveProperty("userAgeThisDay");
  expect(JSON.stringify(result)).not.toContain("stable-id");
  expect(JSON.stringify(result)).not.toContain("secret");
  expect(JSON.stringify(result)).not.toContain("internal");
  expect(result.meta?.futureResearchMetric).toBe(42);
  expect(result.usage[0]?.futureResearchMetric).toBe(42);
  expect(() =>
    serializeResearchProfile({
      provider: "TINDER",
      conversationCount: 3,
      profile,
      meta,
      usage: [{ tinderProfileId: "other" }],
      matchCount: 3,
      idSecret: "test-key",
    }),
  ).toThrow();
  expect(() =>
    serializeResearchProfile({
      provider: "TINDER",
      conversationCount: 3,
      profile,
      meta: { ...meta, hingeProfileId: "hinge" },
      usage,
      matchCount: 3,
      idSecret: "test-key",
    }),
  ).toThrow();
});
// Hinge and Raya name the same private facts differently, so a new column name
// there could let one through that the Tinder list already covers.
test("Hinge and Raya rows leave out names, places of work and exact times", () => {
  const hinge = serializeResearchProfile({
    provider: "HINGE",
    profile: {
      hingeId: "stable-id",
      userId: "internal",
      birthDate: "internal",
      workplaces: ["internal"],
      schools: ["internal"],
      hometowns: ["internal"],
      archiveConsent: { latestSourceId: "internal" },
      csvActivity: { events: [{ comment: "internal" }] },
      jobTitle: "Engineer",
      datingIntention: "internal, my own words",
    },
    meta: { hingeProfileId: "stable-id", matchesTotal: 2 },
    usage: [{ hingeProfileId: "stable-id", swipeLikes: 4 }],
    matchCount: 2,
    conversationCount: 3,
    idSecret: "test-key",
  });
  const raya = serializeResearchProfile({
    provider: "RAYA",
    profile: {
      rayaId: "stable-id",
      birthDate: "internal",
      company: "internal",
      photoUrls: ["internal"],
      occupation: "Actor at Internal",
    },
    meta: null,
    usage: [
      { rayaProfileId: "stable-id", swipeLikes: 4, likeTimes: ["internal"] },
    ],
    matchCount: 2,
    conversationCount: 5,
    idSecret: "test-key",
  });
  expect(raya.profile.occupation).toBeNull();
  for (const row of [hinge, raya]) {
    expect(JSON.stringify(row)).not.toContain("internal");
    expect(JSON.stringify(row)).not.toContain("stable-id");
    expect(row.usage[0]?.swipeLikes).toBe(4);
  }
  expect(hinge.profile).toEqual({
    hingeId: researchRecordId("HINGE", "stable-id", "test-key"),
    jobTitle: "Engineer",
    datingIntention: null,
  });
  // One person's rows in two apps can't be matched to each other.
  expect(hinge.profile.hingeId).not.toBe(raya.profile.rayaId);
});
const evidence = {
  valid: true,
  license_key: {
    status: "active",
    expires_at: null as string | null,
    test_mode: false,
  },
  meta: { store_id: 97795, variant_id: 456562 },
};
const expected = {
  storeId: "97795",
  variantIds: ["470938", "456562", "470945", "1783971"],
  production: true,
};
test("every purchased product requires valid same-store live entitlement", () => {
  for (const id of expected.variantIds)
    expect(
      isResearchLicenseValid(
        { ...evidence, meta: { ...evidence.meta, variant_id: Number(id) } },
        expected,
      ),
    ).toBe(true);
  expect(isResearchLicenseValid({ ...evidence, valid: false }, expected)).toBe(
    false,
  );
  expect(
    isResearchLicenseValid(
      { ...evidence, meta: { ...evidence.meta, store_id: 1 } },
      expected,
    ),
  ).toBe(false);
  expect(
    isResearchLicenseValid(
      { ...evidence, meta: { ...evidence.meta, variant_id: 624630 } },
      expected,
    ),
  ).toBe(false);
  for (const status of ["disabled", "expired"])
    expect(
      isResearchLicenseValid(
        { ...evidence, license_key: { ...evidence.license_key, status } },
        expected,
      ),
    ).toBe(false);
  expect(
    isResearchLicenseValid(
      {
        ...evidence,
        license_key: { ...evidence.license_key, test_mode: true },
      },
      expected,
    ),
  ).toBe(false);
  for (const expires_at of ["invalid", "2000-01-01"])
    expect(
      isResearchLicenseValid(
        { ...evidence, license_key: { ...evidence.license_key, expires_at } },
        expected,
      ),
    ).toBe(false);
  expect(isExportExpired(new Date("invalid"))).toBe(true);
});
