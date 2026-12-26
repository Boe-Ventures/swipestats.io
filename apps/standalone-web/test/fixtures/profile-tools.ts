// Run in its own process. Database mocks must never affect other suites.
import "../setup";
import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { mock } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { eq } from "drizzle-orm";
import { z } from "zod";
import * as schema from "@/server/db/schema";
import { apiKeyPermissions, apiKeyScopes } from "@/lib/api-keys";

const pg = await PGlite.create();
const db = drizzle(pg, { schema, casing: "snake_case" });
await mock.module("server-only", () => ({}));
await mock.module("@/server/db", () => ({
  db,
  withTransaction: db.transaction.bind(db),
  withWsDb: undefined,
  sql: undefined,
  withAdvisoryLockTransaction: undefined,
}));
await mock.module("@/server/services/analytics.service", () => ({
  trackServerEvent: () => undefined,
  identifyServerUser: () => undefined,
  aliasServerUser: () => undefined,
  checkoutAttributionMetadata: async () => ({}),
}));
const { swipeStatsMcpHandler } = await import("@/server/mcp/server");
const { ProfileComparisonService } =
  await import("@/server/services/profile-comparison.service");
const permissions = apiKeyPermissions("none", "write");
const scopes = apiKeyScopes(permissions);
const call = async (
  name: string,
  args: Record<string, unknown> = {},
  userId = "owner",
  grant = scopes,
) => {
  const response = await swipeStatsMcpHandler.fetch(
    new Request("http://localhost/api/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: name ? "tools/call" : "tools/list",
        params: name ? { name, arguments: args } : {},
      }),
    }),
    {
      authInfo: {
        token: "fixture",
        clientId: "fixture",
        scopes: grant,
        extra: { userId, apiKeyId: userId },
      },
    },
  );
  const body = await response.text();
  assert.equal(response.status, 200, body);
  const data =
    body
      .split("\n")
      .find((line) => line.startsWith("data:"))
      ?.slice(5) ?? body;
  const reply = z
    .object({
      result: z.object({
        isError: z.boolean().optional(),
        structuredContent: z.object({ result: z.unknown() }).optional(),
        tools: z.array(z.object({ name: z.string() })).optional(),
      }),
    })
    .parse(JSON.parse(data));
  if (reply.result.isError) throw Error("Rejected tool " + name);
  return (
    reply.result.tools?.map((t) => t.name) ??
    reply.result.structuredContent?.result
  );
};
const id = z.object({ id: z.string() });
const comparison = z.object({
  columns: z.array(
    id.extend({
      bio: z.string().nullable(),
      city: z.string().nullable(),
      company: z.string().nullable(),
      content: z.array(id.extend({ attachmentId: z.string() })),
    }),
  ),
});
try {
  for (const f of (await readdir("drizzle"))
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await pg.exec(await Bun.file("drizzle/" + f).text());
  for (const user of ["owner", "other"]) {
    await db.insert(schema.userTable).values({
      id: user,
      name: user,
      email: user + "@example.invalid",
      emailVerified: true,
    });
    await db.insert(schema.apiKeyTable).values({
      id: user,
      referenceId: user,
      key: user,
      createdAt: new Date(),
      updatedAt: new Date(),
      permissions: JSON.stringify(permissions),
    });
  }
  const read = z
    .array(z.string())
    .parse(
      await call(
        "",
        {},
        "owner",
        apiKeyScopes(apiKeyPermissions("none", "read")),
      ),
    );
  assert.ok(
    read.includes("getProfileComparison") &&
      !read.includes("createProfileComparison"),
  );
  // An upload with photo consent and no work consent. The links can't be opened,
  // so the gallery keeps them as they are.
  await db.insert(schema.rayaProfileTable).values({
    rayaId: "fixture",
    userId: "owner",
    ageAtUpload: 30,
    birthDate: new Date("1995-01-01"),
    gender: "OTHER",
    genderStr: "other",
    instagramConnected: false,
    websiteConnected: false,
    residenceLocation: "Example",
    firstDayOnApp: new Date(),
    lastDayOnApp: new Date(),
    daysInProfilePeriod: 1,
  });
  await db.insert(schema.mediaTable).values(
    ["second", "first"].map((name) => ({
      id: name,
      type: "photo",
      url: `https://photos.invalid/${name}.jpeg`,
      position: name === "first" ? 0 : 1,
      rayaProfileId: "fixture",
    })),
  );
  const imported = await call("importUploadPhotos", { app: "RAYA" });
  const photos = z
    .object({ attachmentIds: z.array(z.string()) })
    .parse(imported)
    .attachmentIds.map((attachmentId) => ({ attachmentId }));
  assert.equal(photos.length, 2);
  assert.deepEqual(imported, await call("importUploadPhotos", { app: "RAYA" }));
  await assert.rejects(call("importUploadPhotos", { app: "RAYA" }, "other"));
  const foreignId = id.parse(
    await call("createProfileComparison", { columns: [] }, "other"),
  ).id;
  const foreignColumn = id.parse(
    await call(
      "addProfileColumn",
      { comparisonId: foreignId, dataProvider: "RAYA", prefill: false },
      "other",
    ),
  ).id;
  await assert.rejects(
    call(
      "addProfileContent",
      {
        columnId: foreignColumn,
        type: "photo",
        attachmentId: photos[0]?.attachmentId,
      },
      "other",
    ),
  );
  const created = await call("createProfileComparison", { columns: [] });
  assert.ok(!JSON.stringify(created).includes("shareKey"));
  const comparisonId = id.parse(created).id;
  const columnId = id.parse(
    await call("addProfileColumn", {
      comparisonId,
      dataProvider: "RAYA",
      prefill: false,
    }),
  ).id;
  await call("updateProfileColumn", { columnId, fields: { city: "Example" } });
  await call("addProfilePhotos", { columnId, photos });
  const draft = id.parse(await call("duplicateProfileColumn", { columnId })).id;
  await call("updateProfileColumn", { columnId: draft, bio: "A new option" });
  const result = comparison.parse(
    await call("getProfileComparison", { id: comparisonId }),
  );
  assert.equal(result.columns[0]?.bio, null);
  assert.equal(result.columns[1]?.bio, "A new option");
  assert.deepEqual(
    result.columns[1]?.content.map((c) => c.attachmentId),
    photos.map((p) => p.attachmentId),
  );
  await assert.rejects(
    call("getProfileComparison", { id: comparisonId }, "other"),
  );
  await assert.rejects(
    call(
      "createProfileComparison",
      {
        columns: [
          {
            dataProvider: "RAYA",
            photoAttachmentIds: photos.map((p) => p.attachmentId),
          },
        ],
      },
      "other",
    ),
  );
  assert.equal((await ProfileComparisonService.list("other")).length, 1);
  const saved = await ProfileComparisonService.get(comparisonId, "owner");
  assert.ok(saved.shareKey);
  assert.equal(
    (await ProfileComparisonService.getForFriendCreation(saved.shareKey)).photos
      .length,
    2,
  );
  // Starting on the website fills in the same details and photos.
  const web = await ProfileComparisonService.startFromApps({
    userId: "owner",
    apps: ["RAYA"],
  });
  const webColumn = comparison.parse(
    await call("getProfileComparison", { id: web.id }),
  ).columns[0];
  assert.equal(webColumn?.city, "Example");
  assert.equal(webColumn?.company, null);
  assert.deepEqual(
    webColumn?.content.map((c) => c.attachmentId),
    photos.map((p) => p.attachmentId),
  );
  await db
    .update(schema.apiKeyTable)
    .set({ permissions: JSON.stringify(apiKeyPermissions("none", "read")) })
    .where(eq(schema.apiKeyTable.id, "owner"));
  await assert.rejects(
    call("updateProfileColumn", { columnId, bio: "unauthorized" }),
  );
  assert.equal(
    comparison.parse(await call("getProfileComparison", { id: comparisonId }))
      .columns[0]?.bio,
    null,
  );
} finally {
  await pg.close();
}
