import { expect, mock } from "bun:test";
import { PgDialect } from "drizzle-orm/pg-core";
import { gunzipSync } from "node:zlib";
let state = "PENDING";
let uploads = 0;
let encoded = Buffer.alloc(0);
let selected = 0;
const profile = {
  tinderId: "preserved-id",
  bio: "Research bio",
  userId: "account-secret",
  futureResearchMetric: "new-metric",
};
const record = {
  id: "export-fixture",
  tier: "STARTER",
  recency: "MIXED",
  profileCount: 1,
};
await mock.module("@/server/db", () => ({
  db: {
    query: {
      datasetExportTable: {
        findFirst: async () => ({ ...record, status: state }),
      },
    },
    update: () => ({
      set: (values: { status: string }) => ({
        where: (condition: Parameters<PgDialect["sqlToQuery"]>[0]) => {
          if (values.status === "GENERATING")
            return {
              returning: async () => {
                const query = new PgDialect({
                  casing: "snake_case",
                }).sqlToQuery(condition);
                expect(query.sql).toContain('"status"');
                expect(query.params).toContain("PENDING");
                if (state !== "PENDING") return [];
                state = "GENERATING";
                return [{ id: record.id }];
              },
            };
          state = values.status;
          return Promise.resolve();
        },
      }),
    }),
  },
}));
await mock.module("@/server/services/research/dataset-profiles", () => ({
  countDatasetProfiles: async () => 1,
  pickDatasetProfiles: async () => {
    selected++;
    return [{ provider: "TINDER", id: profile.tinderId }];
  },
  loadDatasetProfiles: async () => [
    {
      provider: "TINDER",
      profile,
      meta: null,
      usage: [],
      matchCount: 2,
      conversationCount: 2,
    },
  ],
}));
await mock.module("@/server/services/lemonSqueezy.service", () => ({
  DATASET_PRODUCTS: {},
}));
await mock.module("@/server/services/analytics.service", () => ({
  trackServerEvent: () => undefined,
}));
await mock.module("@vercel/blob", () => ({
  put: async (_path: string, stream: AsyncIterable<Uint8Array>) => {
    uploads++;
    const parts: Uint8Array[] = [];
    for await (const part of stream) parts.push(part);
    encoded = Buffer.concat(parts);
    return {
      url: "https://fixture.public.blob.vercel-storage.com/datasets/fixture.jsonl.gz",
    };
  },
}));
const { generateDatasetForExport } =
  await import("@/server/services/datasetExport.service");
await Promise.all([
  generateDatasetForExport(record.id),
  generateDatasetForExport(record.id),
]);
expect(uploads).toBe(1);
expect(selected).toBe(1);
expect(state).toBe("READY");
const output = gunzipSync(encoded).toString("utf8");
expect(output).toContain('"tinderId":"person_');
expect(output).not.toContain("preserved-id");
expect(output).not.toContain("Research bio");
expect(output).not.toContain("account-secret");
expect(output).toContain("new-metric");
expect(output).toContain('"matchCount":2');
await generateDatasetForExport(record.id);
expect(uploads).toBe(1);
expect(state).toBe("READY");
console.log("Generation checks passed");
