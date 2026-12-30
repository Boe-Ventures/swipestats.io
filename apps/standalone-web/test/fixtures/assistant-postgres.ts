// Real PostgreSQL catches cross-account access and free-reply mistakes that
// static checks and mocked route tests miss.
import "../setup";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mock } from "bun:test";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq, sql as sqlTag } from "drizzle-orm";
import { call } from "@orpc/server";
import type { UIMessage } from "ai";
import * as schema from "@/server/db/schema";
import type { DomainContext } from "@/server/domains/context";
import { assistantRequestSchema } from "@/lib/assistant";
import { AI_BUDGET_MICROS } from "@/lib/ai/usage";
import type { HingeCsvKind } from "@/lib/hinge/csv-activity";

const connectionString = process.env.ASSISTANT_TEST_DATABASE_URL;
assert.ok(connectionString);
assert.equal(new URL(connectionString).hostname, "127.0.0.1");
assert.equal(
  new URL(connectionString).pathname,
  "/swipestats_assistant_regression",
);
const sql = postgres(connectionString, { max: 3, onnotice: () => undefined });
const db = drizzle(sql, { schema, casing: "snake_case" });
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
await mock.module("@/server/db", () => ({
  db,
  withTransaction: (fn: (tx: Tx) => Promise<unknown>) => db.transaction(fn),
  withAdvisoryLockTransaction: (
    key: string,
    fn: (tx: Tx) => Promise<unknown>,
  ) =>
    db.transaction(async (tx) => {
      await tx.execute(
        sqlTag`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`,
      );
      return fn(tx);
    }),
}));
await mock.module("server-only", () => ({}));
const { assistantRouter } = await import("@/server/domains/assistant/router");
const { saveAssistantReply, startAssistantReply } =
  await import("@/server/services/assistant-history.service");
function context(userId: string | null): DomainContext {
  return {
    db,
    headers: new Headers(),
    analyticsConsent: null,
    session: userId
      ? {
          user: { id: userId, swipestatsTier: "ELITE", isLifetime: true },
          session: { id: "fictional-session" },
        }
      : null,
  } as unknown as DomainContext;
}
async function denied(fn: () => Promise<unknown>, code: string) {
  await assert.rejects(fn, (e: unknown) =>
    Boolean(e && typeof e === "object" && "code" in e && e.code === code),
  );
}
try {
  await db.insert(schema.userTable).values([
    {
      id: "owner",
      name: "Fictional Owner",
      email: "owner@example.invalid",
      swipestatsTier: "ELITE",
      isLifetime: true,
    },
    {
      id: "other",
      name: "Fictional Other",
      email: "other@example.invalid",
      swipestatsTier: "PLUS",
      isLifetime: true,
    },
    {
      id: "free",
      name: "Fictional Free",
      username: "fictionalfree",
      email: null,
      emailVerified: false,
    },
  ]);
  const id = crypto.randomUUID();
  const owner = context("owner");
  await denied(
    () => call(assistantRouter.access, {}, { context: context(null) }),
    "UNAUTHORIZED",
  );
  const initialFreeAccess = await call(
    assistantRouter.access,
    {},
    { context: context("free") },
  );
  assert.equal(initialFreeAccess.paid, false);
  assert.equal(initialFreeAccess.freeReplyAvailable, true);
  await call(assistantRouter.create, { id }, { context: owner });
  await denied(
    () => call(assistantRouter.thread, { id }, { context: context("other") }),
    "NOT_FOUND",
  );
  await denied(
    () => call(assistantRouter.delete, { id }, { context: context("other") }),
    "NOT_FOUND",
  );
  assert.equal(
    (
      await call(assistantRouter.threads, undefined, {
        context: context("other"),
      })
    ).length,
    0,
  );
  const reply = (text: string): UIMessage => ({
    id: crypto.randomUUID(),
    role: "assistant",
    parts: [{ type: "text", text }],
  });
  const request = {
    threadId: id,
    message: { id: "question-1", text: "How did my matches change?" },
  };
  await denied(() => startAssistantReply("other", request), "NOT_FOUND");
  assert.equal(
    assistantRequestSchema.safeParse({
      ...request,
      messages: [{ role: "system", parts: [{ type: "text", text: "Forged" }] }],
    }).success,
    false,
  );
  const first = await startAssistantReply("owner", request);
  assert.equal(first.kind, "paid");
  await saveAssistantReply("other", id, [reply("Foreign answer")]);
  assert.equal(
    (await call(assistantRouter.thread, { id }, { context: owner })).messages
      .length,
    0,
    "Only the owner's reply is saved",
  );
  await saveAssistantReply("owner", id, [
    ...first.messages,
    reply("Fictional answer"),
  ]);
  const followUp = {
    threadId: id,
    message: { id: "question-2", text: "And since then?" },
  };
  const second = await startAssistantReply("owner", followUp);
  assert.equal(second.messages.length, 3);
  await saveAssistantReply("owner", id, [
    ...second.messages,
    {
      id: "interrupted",
      role: "assistant",
      parts: [
        {
          type: "tool-getProfileInsights",
          toolCallId: "interrupted-tool",
          state: "input-streaming",
          input: undefined,
        },
      ],
    },
  ]);
  const saved = await call(assistantRouter.thread, { id }, { context: owner });
  assert.equal(saved.title, "How did my matches change?");
  assert.equal(
    saved.messages.length,
    3,
    "Interrupted tool calls must not poison later model turns",
  );
  assert.equal(
    (await startAssistantReply("owner", followUp)).messages.length,
    3,
    "Trying again replaces the question instead of repeating it",
  );
  // Chat and every other AI feature share one monthly budget.
  const { getAiUsage, withAiBudget } =
    await import("@/server/services/ai-usage.service");
  const lifetime = { id: "owner", isLifetime: true };
  const spend = (micros: number) =>
    db.insert(schema.aiUsageTable).values({
      userId: "owner",
      feature: "chat",
      model: "test",
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      costMicros: micros,
    });
  await db
    .delete(schema.aiUsageTable)
    .where(eq(schema.aiUsageTable.userId, "owner"));
  assert.equal((await getAiUsage(db, lifetime)).percentLeft, 100);
  await spend(AI_BUDGET_MICROS.lifetime - 1);
  assert.equal((await getAiUsage(db, lifetime)).percentLeft, 1);
  // The last call may go over. A failed one still counts, because it cost us.
  await assert.rejects(
    withAiBudget(lifetime, "stats_roast", async (onUsage) => {
      await onUsage("claude-sonnet-4-6", {
        inputTokens: 10_000,
        inputTokenDetails: {
          noCacheTokens: 10_000,
          cacheReadTokens: 0,
          cacheWriteTokens: 0,
        },
        outputTokens: 1000,
        outputTokenDetails: { textTokens: 1000, reasoningTokens: 0 },
        totalTokens: 11_000,
      });
      throw new Error("Unusable output");
    }),
    /Unusable output/,
  );
  const [roastUsage] = await db
    .select()
    .from(schema.aiUsageTable)
    .where(eq(schema.aiUsageTable.feature, "stats_roast"));
  assert.equal(roastUsage?.costMicros, 45_000);
  assert.equal((await getAiUsage(db, lifetime)).percentLeft, 0);
  assert.equal(
    (await getAiUsage(db, { ...lifetime, isLifetime: false })).percentLeft,
    66,
    "Monthly Plus has the larger budget",
  );
  await denied(
    () => withAiBudget(lifetime, "compose_profile", () => Promise.resolve()),
    "TOO_MANY_REQUESTS",
  );
  await denied(
    () => startAssistantReply("owner", followUp),
    "TOO_MANY_REQUESTS",
  );
  const nextMonth = new Date();
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1, 1);
  assert.equal(
    (await getAiUsage(db, lifetime, nextMonth)).percentLeft,
    100,
    "The budget resets with the calendar month",
  );
  const date = new Date("2025-01-01");
  await db.insert(schema.tinderProfileTable).values({
    tinderId: "private-profile",
    userId: "owner",
    birthDate: new Date("1995-01-01"),
    ageAtUpload: 30,
    ageAtLastUsage: 30,
    createDate: date,
    gender: "MALE",
    genderStr: "M",
    interestedIn: "FEMALE",
    interestedInStr: "F",
    genderFilter: "FEMALE",
    genderFilterStr: "F",
    instagramConnected: false,
    spotifyConnected: false,
    swipestatsVersion: "SWIPESTATS_4",
    firstDayOnApp: date,
    lastDayOnApp: date,
    daysInProfilePeriod: 1,
  });
  await denied(
    () =>
      call(
        assistantRouter.insights,
        { provider: "TINDER", profileId: "private-profile" },
        { context: context("other") },
      ),
    "NOT_FOUND",
  );
  await denied(
    () =>
      call(
        assistantRouter.activity,
        { profileId: "private-profile", months: 12 },
        { context: context("other") },
      ),
    "NOT_FOUND",
  );
  const insight = await call(
    assistantRouter.insights,
    { provider: "TINDER", profileId: "private-profile" },
    { context: owner },
  );
  assert.equal(insight.metrics, null);
  // Plus includes opening lines, so only ownership stops this account.
  for (const provider of ["TINDER", "HINGE"] as const) {
    await denied(
      () =>
        call(
          assistantRouter.openingLines,
          { provider, profileId: "private-profile" },
          { context: context("other") },
        ),
      "NOT_FOUND",
    );
  }
  for (let i = 0; i < 4; i++) {
    const matchId = `opener-fixture-${i}`;
    await db.insert(schema.matchTable).values({
      id: matchId,
      order: i,
      tinderProfileId: "private-profile",
      totalMessageCount: 2,
      textCount: 2,
      gifCount: 0,
      gestureCount: 0,
      otherMessageTypeCount: 0,
    });
    await db.insert(schema.messageTable).values(
      [0, 1].map((order) => ({
        id: `${matchId}-${order}`,
        matchId,
        tinderProfileId: "private-profile",
        order,
        to: 1,
        sentDate: new Date(`2025-01-0${order + 1}T12:00:00Z`),
        sentDateRaw: `2025-01-0${order + 1}T12:00:00Z`,
        content:
          order === 0
            ? "Coffee or a walk?"
            : "PRIVATE LATER BODY MUST NOT REACH THE MODEL",
        contentRaw: "fixture",
        charCount: 17,
        messageType:
          i === 3 && order === 0 ? ("GIF" as const) : ("TEXT" as const),
      })),
    );
  }
  const openers = await call(
    assistantRouter.openingLines,
    { provider: "TINDER", profileId: "private-profile" },
    { context: owner },
  );
  assert.equal(openers.recurringCandidates[0]?.text, "Coffee or a walk?");
  assert.equal(openers.recurringCandidates[0]?.uses, 3);
  assert.equal(openers.recurringCandidates[0]?.sustainedConversations, 3);
  assert.equal(openers.excludedOpeners, 1);
  assert.equal(JSON.stringify(openers).includes("PRIVATE LATER BODY"), false);
  // Profile meta skips Hinge CSV exports, so its zeros must not reach the chat.
  const conversationId = "a".repeat(64);
  const csvEvent = (n: number, kind: HingeCsvKind) => ({
    id: `${String(n).repeat(64)}:0`,
    kind,
    timestamp: `2026-12-0${n}T12:00:00.000Z`,
    ...(kind === "LIKE" ? {} : { conversationId }),
  });
  await db.insert(schema.hingeProfileTable).values({
    hingeId: "csv-profile",
    userId: "owner",
    birthDate: new Date("1995-01-01"),
    ageAtUpload: 31,
    createDate: date,
    heightCentimeters: 180,
    gender: "MALE",
    genderStr: "M",
    genderIdentity: "Man",
    genderIdentityDisplayed: true,
    ethnicitiesDisplayed: false,
    religionsDisplayed: false,
    workplacesDisplayed: false,
    jobTitle: "",
    jobTitleDisplayed: false,
    schoolsDisplayed: false,
    hometownsDisplayed: false,
    smoking: false,
    smokingDisplayed: false,
    drinking: false,
    drinkingDisplayed: false,
    marijuana: false,
    marijuanaDisplayed: false,
    drugs: false,
    drugsDisplayed: false,
    children: "",
    childrenDisplayed: false,
    familyPlans: "",
    familyPlansDisplayed: false,
    educationAttained: "",
    politics: "",
    politicsDisplayed: false,
    instagramDisplayed: false,
    datingIntention: "",
    datingIntentionDisplayed: false,
    languagesSpoken: "",
    languagesSpokenDisplayed: false,
    relationshipType: "",
    relationshipTypeDisplayed: false,
    selfieVerified: false,
    distanceMilesMax: 50,
    ageMin: 25,
    ageMax: 35,
    ageDealbreaker: false,
    heightMin: 150,
    heightMax: 200,
    heightDealbreaker: false,
    genderPreference: "Women",
    ethnicityDealbreaker: false,
    religionDealbreaker: false,
    csvActivity: {
      version: 1,
      tables: ["user", "match_likes", "chat_message"],
      events: [
        csvEvent(1, "LIKE"),
        csvEvent(2, "MESSAGE_SENT"),
        csvEvent(3, "MESSAGE_RECEIVED"),
      ],
    },
  });
  await db.insert(schema.matchTable).values({
    id: "csv-match",
    order: 0,
    hingeProfileId: "csv-profile",
    hingeConversationId: conversationId,
    initialMessageAt: new Date("2026-12-02T12:00:00Z"),
    lastMessageAt: new Date("2026-12-03T12:00:00Z"),
    totalMessageCount: 2,
    userMessageCount: 1,
    matchMessageCount: 1,
    textCount: 2,
    gifCount: 0,
    gestureCount: 0,
    otherMessageTypeCount: 0,
  });
  const csvProfile = {
    provider: "HINGE" as const,
    profileId: "csv-profile",
  };
  const csvInsight = await call(assistantRouter.insights, csvProfile, {
    context: owner,
  });
  assert.equal(csvInsight.metrics, null);
  assert.deepEqual(csvInsight.csvMetrics, {
    activeDays: 3,
    likesSent: 1,
    rosesSent: null,
    skips: null,
    conversations: 1,
    messagesSent: 1,
    messagesReceived: 1,
  });
  assert.equal(csvInsight.available.matchRecords.firstStartedOn, "2026-12-02");
  // The basics are read up front, for the caller's own profiles only.
  const { createSwipeStatsAssistant, preloadAssistantData } =
    await import("@/server/services/assistant-agent");
  const preloaded = await preloadAssistantData(owner);
  assert.deepEqual(preloaded.stats.map(({ profileId }) => profileId).sort(), [
    "csv-profile",
    "private-profile",
  ]);
  assert.ok(JSON.stringify(preloaded).includes('"likesSent":1'));
  assert.deepEqual(await preloadAssistantData(context("other")), {
    stats: [],
  });
  // Chats saved before preloading hold calls to tools that no longer exist.
  const { tools } = createSwipeStatsAssistant(owner, preloaded);
  assert.equal("assistant_insights" in tools, false);
  const { convertToModelMessages, validateUIMessages } = await import("ai");
  const oldChat = await validateUIMessages({
    messages: [
      {
        id: "old-reply",
        role: "assistant",
        parts: [
          {
            type: "tool-assistant_insights",
            toolCallId: "old-call",
            state: "output-available",
            input: {},
            output: { provider: "HINGE" },
          },
          { type: "text", text: "Old fictional answer" },
        ],
      },
    ],
    tools: tools as never,
  });
  assert.deepEqual(
    (await convertToModelMessages(oldChat, { tools })).map(({ role }) => role),
    ["assistant", "tool"],
  );
  const inRange = await call(
    assistantRouter.matches,
    { ...csvProfile, from: "2026-12-02", to: "2026-12-02" },
    { context: owner },
  );
  assert.equal(inRange.total, 1);
  assert.equal(inRange.matches[0]?.startedOn, "2026-12-02");
  assert.equal(inRange.matches[0]?.received, 1);
  assert.equal(
    (
      await call(
        assistantRouter.matches,
        { ...csvProfile, from: "2026-12-03" },
        { context: owner },
      )
    ).total,
    0,
  );
  await db
    .delete(schema.matchTable)
    .where(eq(schema.matchTable.id, "csv-match"));
  // Timeline events belong to one account.
  const { eventRouter } = await import("@/server/domains/event/router");
  const other = { context: context("other") };
  const event = await call(
    eventRouter.create,
    {
      name: "Fictional trip",
      type: "TRIP",
      startDate: new Date("2025-01-02"),
      endDate: new Date("2025-01-05"),
    },
    { context: owner },
  );
  assert.equal((await call(eventRouter.list, undefined, other)).length, 0);
  await denied(
    () =>
      call(eventRouter.update, { id: event.id, name: "Foreign edit" }, other),
    "NOT_FOUND",
  );
  // A free reply is account-wide and cannot unlock unrelated paid AI APIs.
  const free = context("free");
  const freeId = crypto.randomUUID();
  const secondId = crypto.randomUUID();
  await call(assistantRouter.create, { id: freeId }, { context: free });
  await call(assistantRouter.create, { id: secondId }, { context: free });
  const freeRequest = {
    threadId: freeId,
    message: { id: "free-question", text: "What stands out?" },
  };
  const trial = await startAssistantReply("free", freeRequest);
  assert.equal(trial.kind, "free");
  await denied(
    () =>
      call(
        assistantRouter.insights,
        { provider: "TINDER", profileId: "private-profile" },
        { context: free },
      ),
    "FORBIDDEN",
  );
  const trialContext = { ...free, assistantFreeReply: true };
  await denied(
    () =>
      call(
        assistantRouter.insights,
        { provider: "TINDER", profileId: "private-profile" },
        { context: trialContext },
      ),
    "NOT_FOUND",
  );
  const { aiProcedure } = await import("@/server/domains/procedure");
  await denied(
    () =>
      call(
        aiProcedure.handler(() => true),
        undefined,
        { context: trialContext },
      ),
    "FORBIDDEN",
  );
  const [sourceProfile] = await db
    .select()
    .from(schema.tinderProfileTable)
    .where(eq(schema.tinderProfileTable.tinderId, "private-profile"));
  await db
    .insert(schema.tinderProfileTable)
    .values({ ...sourceProfile!, tinderId: "free-profile", userId: "free" });
  const trialInsights = await call(
    assistantRouter.insights,
    { provider: "TINDER", profileId: "free-profile" },
    { context: trialContext },
  );
  assert.equal(trialInsights.provider, "TINDER");
  const trialOpeners = await call(
    assistantRouter.openingLines,
    { provider: "TINDER", profileId: "free-profile" },
    { context: trialContext },
  );
  assert.equal(trialOpeners.eligibleTextOpeners, 0);
  // A reply that failed without an answer leaves the free one, but a stopped
  // or finished answer uses it.
  await saveAssistantReply("free", freeId, trial.messages, true);
  assert.equal(
    (await call(assistantRouter.access, {}, { context: free }))
      .freeReplyAvailable,
    true,
  );
  await saveAssistantReply(
    "free",
    freeId,
    [...trial.messages, reply("Your fictional stats look promising.")],
    true,
  );
  assert.equal(
    (await call(assistantRouter.access, {}, { context: free }))
      .freeReplyAvailable,
    false,
  );
  const retried = await startAssistantReply("free", freeRequest);
  assert.equal(retried.kind, "upgrade");
  assert.equal(
    retried.messages.length,
    2,
    "Retrying must not replace the free answer with the upgrade card",
  );
  await call(assistantRouter.delete, { id: freeId }, { context: free });
  const afterDelete = { ...freeRequest, threadId: secondId };
  assert.equal(
    (await startAssistantReply("free", afterDelete)).kind,
    "upgrade",
    "Deleting a chat cannot bring the free reply back",
  );
  await db
    .update(schema.userTable)
    .set({ swipestatsTier: "PLUS", isLifetime: true })
    .where(eq(schema.userTable.id, "free"));
  assert.equal((await startAssistantReply("free", afterDelete)).kind, "paid");
  await db.delete(schema.userTable).where(eq(schema.userTable.id, "free"));
  await db.insert(schema.userTable).values({
    id: "trial-guest",
    name: "Fictional guest",
    email: "guest@example.invalid",
    isAnonymous: true,
  });
  await denied(
    () =>
      call(
        assistantRouter.create,
        { id: crypto.randomUUID() },
        { context: context("trial-guest") },
      ),
    "FORBIDDEN",
  );
  for (const operation of [
    () => call(assistantRouter.access, {}, { context: context("trial-guest") }),
    () =>
      call(assistantRouter.threads, undefined, {
        context: context("trial-guest"),
      }),
    () =>
      call(assistantRouter.thread, { id }, { context: context("trial-guest") }),
    () =>
      call(assistantRouter.delete, { id }, { context: context("trial-guest") }),
  ])
    await denied(operation, "FORBIDDEN");
  await db
    .delete(schema.userTable)
    .where(eq(schema.userTable.id, "trial-guest"));
  // Match deletion restricts messages; remove the fictional messages before account cleanup.
  await db
    .delete(schema.messageTable)
    .where(eq(schema.messageTable.tinderProfileId, "private-profile"));
  await db.delete(schema.userTable).where(eq(schema.userTable.id, "owner"));
  assert.equal((await db.select().from(schema.assistantThreadTable)).length, 0);
  assert.equal(
    (
      await db
        .select()
        .from(schema.aiUsageTable)
        .where(eq(schema.aiUsageTable.userId, "owner"))
    ).length,
    0,
  );
  // Monthly plan events must never replace or end lifetime access.
  const { POST } = await import("@/app/api/webhooks/lemon-squeezy/route");
  const later = new Date(Date.now() + 20 * 86_400_000).toISOString();
  async function monthlyEvent(userId: string, event: string) {
    const body = JSON.stringify({
      meta: { event_name: event, custom_data: { user_id: userId } },
      data: {
        id: "fictional-subscription",
        attributes: {
          variant_id: 624661, // The test-mode $9 plan.
          renews_at: later,
          ends_at: event === "subscription_cancelled" ? later : null,
        },
      },
    });
    const response = await POST(
      new Request("http://localhost/webhook", {
        method: "POST",
        body,
        headers: {
          "X-Signature": createHmac(
            "sha256",
            process.env.LEMON_SQUEEZY_WEBHOOK_SECRET!,
          )
            .update(body)
            .digest("hex"),
          "X-Event-Name": event,
        },
      }),
    );
    assert.equal(response.status, 200);
    const [user] = await db
      .select()
      .from(schema.userTable)
      .where(eq(schema.userTable.id, userId));
    assert.ok(user);
    return user;
  }
  await db.insert(schema.userTable).values([
    {
      id: "lifetime-buyer",
      name: "Fictional Lifetime",
      email: "lifetime@example.invalid",
      swipestatsTier: "ELITE",
      isLifetime: true,
    },
    {
      id: "monthly-buyer",
      name: "Fictional Monthly",
      email: "monthly@example.invalid",
    },
  ]);
  for (const event of [
    "subscription_created",
    "subscription_updated",
    "subscription_cancelled",
    "subscription_expired",
  ]) {
    const user = await monthlyEvent("lifetime-buyer", event);
    assert.equal(user.isLifetime, true, event);
    assert.equal(user.swipestatsTier, "ELITE", event);
  }
  const monthly = await monthlyEvent("monthly-buyer", "subscription_created");
  assert.equal(monthly.swipestatsTier, "PLUS");
  assert.equal(monthly.subscriptionProviderId, "fictional-subscription");
  console.log(
    "PASS: assistant ownership, entitlement, forged history, interrupted tools, retry, monthly AI allowance, lifetime access kept through monthly plan events, one free reply, inline upgrades, event ownership, and account deletion",
  );
} finally {
  await sql.end();
}
