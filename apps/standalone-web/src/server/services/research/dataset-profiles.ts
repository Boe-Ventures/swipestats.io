import { eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";

import { buildHingeInsightsSeries } from "@/lib/hinge/daily-usage";
import type { ResearchProfileInput } from "@/lib/research/dataset-contract";
import {
  RESEARCH_PROVIDERS,
  type ResearchProvider,
} from "@/lib/research/record-id";
import { db } from "@/server/db";
import {
  hingeProfileTable,
  matchTable,
  profileMetaTable,
  rayaProfileTable,
  rayaUsageTable,
  tinderProfileTable,
  tinderUsageTable,
} from "@/server/db/schema";

export type DatasetMember = { provider: ResearchProvider; id: string };

/** Every real profile, one row per app someone uploaded. */
const datasetProfiles = sql`(
  SELECT 'TINDER' AS provider, tinder_id AS id, created_at
  FROM tinder_profile WHERE NOT computed
  UNION ALL SELECT 'HINGE', hinge_id, created_at FROM hinge_profile
  UNION ALL SELECT 'RAYA', raya_id, created_at FROM raya_profile
) p`;

export async function countDatasetProfiles() {
  const { rows } = await db.execute(
    sql`SELECT count(*)::int AS count FROM ${datasetProfiles}`,
  );
  return z.object({ count: z.number() }).parse(rows[0]).count;
}

/** RECENT means the newest uploads, however far back that reaches. */
export async function pickDatasetProfiles(
  count: number,
  recency: "MIXED" | "RECENT",
): Promise<DatasetMember[]> {
  const { rows } = await db.execute(
    sql`SELECT provider, id FROM ${datasetProfiles}
      ORDER BY ${recency === "RECENT" ? sql`created_at DESC` : sql`random()`}
      LIMIT ${count}`,
  );
  return z
    .array(z.object({ provider: z.enum(RESEARCH_PROVIDERS), id: z.string() }))
    .parse(rows);
}

function groupBy<T>(rows: T[], key: (row: T) => string | null) {
  const groups = new Map<string | null, T[]>();
  for (const row of rows) {
    const group = groups.get(key(row));
    if (group) group.push(row);
    else groups.set(key(row), [row]);
  }
  return (id: string) => groups.get(id) ?? [];
}

async function countChats(
  owner: typeof matchTable.tinderProfileId | typeof matchTable.rayaProfileId,
  ids: string[],
) {
  const rows = await db
    .select({ id: owner, count: sql<number>`count(*)::int` })
    .from(matchTable)
    .where(inArray(owner, ids))
    .groupBy(owner);
  return new Map(rows.map((row) => [row.id, row.count]));
}

async function loadTinder(ids: string[]): Promise<ResearchProfileInput[]> {
  const [profiles, metas, usageRows, counts] = await Promise.all([
    db
      .select()
      .from(tinderProfileTable)
      .where(inArray(tinderProfileTable.tinderId, ids)),
    db
      .select()
      .from(profileMetaTable)
      .where(inArray(profileMetaTable.tinderProfileId, ids)),
    db
      .select()
      .from(tinderUsageTable)
      .where(inArray(tinderUsageTable.tinderProfileId, ids))
      .orderBy(tinderUsageTable.dateStamp),
    countChats(matchTable.tinderProfileId, ids),
  ]);
  const metaOf = groupBy(metas, (row) => row.tinderProfileId);
  const usageOf = groupBy(usageRows, (row) => row.tinderProfileId);
  return profiles.map((profile) => {
    const matches = counts.get(profile.tinderId) ?? 0;
    return {
      provider: "TINDER",
      profile,
      meta: metaOf(profile.tinderId)[0] ?? null,
      usage: usageOf(profile.tinderId),
      matchCount: matches,
      conversationCount: matches,
    };
  });
}

async function loadHinge(ids: string[]): Promise<ResearchProfileInput[]> {
  return (await Promise.all(ids.map(loadHingeProfile))).flat();
}

/** One query each: a single CSV export can be over 20 MB, and the database
 * driver refuses responses over 64 MB. */
async function loadHingeProfile(id: string): Promise<ResearchProfileInput[]> {
  const rows = await db.query.hingeProfileTable.findMany({
    where: eq(hingeProfileTable.hingeId, id),
    with: {
      profileMeta: true,
      interactions: {
        columns: {
          type: true,
          timestamp: true,
          matchId: true,
          threadOrigin: true,
          threadState: true,
        },
      },
      matches: {
        columns: {
          id: true,
          matchedAt: true,
          likedAt: true,
          hingeConversationId: true,
        },
        with: { messages: { columns: { sentDate: true } } },
      },
    },
  });
  return rows.map(({ profileMeta, interactions, matches, ...profile }) => {
    // CSV conversations have no match event (docs/ops/hinge-csv-exports.md).
    const matched = matches.filter((match) => !match.hingeConversationId);
    return {
      provider: "HINGE",
      profile,
      meta: profileMeta[0] ?? null,
      usage: buildHingeInsightsSeries({
        matches: matched,
        interactions,
        csvActivity: profile.csvActivity,
      }).usage.map((day) => ({ ...day, hingeProfileId: profile.hingeId })),
      matchCount: matched.length,
      conversationCount: matches.length,
    };
  });
}

async function loadRaya(ids: string[]): Promise<ResearchProfileInput[]> {
  const [rows, counts] = await Promise.all([
    db.query.rayaProfileTable.findMany({
      where: inArray(rayaProfileTable.rayaId, ids),
      with: { usage: { orderBy: rayaUsageTable.dateStamp } },
    }),
    countChats(matchTable.rayaProfileId, ids),
  ]);
  return rows.map(({ usage, ...profile }) => ({
    provider: "RAYA",
    profile,
    meta: null,
    usage,
    matchCount: usage.reduce((sum, day) => sum + day.matches, 0),
    conversationCount: counts.get(profile.rayaId) ?? 0,
  }));
}

const LOADERS = { TINDER: loadTinder, HINGE: loadHinge, RAYA: loadRaya };

/** The members' data, in the order asked for. */
export async function loadDatasetProfiles(
  members: DatasetMember[],
): Promise<ResearchProfileInput[]> {
  const loaded = new Map<string, ResearchProfileInput>();
  await Promise.all(
    RESEARCH_PROVIDERS.map(async (provider) => {
      const ids = members.flatMap((m) => (m.provider === provider ? m.id : []));
      if (ids.length === 0) return;
      for (const row of await LOADERS[provider](ids)) {
        const { tinderId, hingeId, rayaId } = row.profile;
        loaded.set(`${provider}:${String(tinderId ?? hingeId ?? rayaId)}`, row);
      }
    }),
  );
  return members.map(({ provider, id }) => {
    const row = loaded.get(`${provider}:${id}`);
    if (!row) throw new Error("A selected profile was deleted. Run it again.");
    return row;
  });
}
