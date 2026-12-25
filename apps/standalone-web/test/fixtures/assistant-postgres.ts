// Real PostgreSQL catches cross-account access, duplicate-turn billing and
// late-completion data loss that static checks and mocked route tests miss.
import "../setup";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mock } from "bun:test";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq, sql as sqlTag } from "drizzle-orm";
import { call } from "@orpc/server";
import { createToolFactory } from "@orpc/ai-sdk";
import { validateUIMessages, type InferUITools, type UIMessage } from "ai";
import * as schema from "@/server/db/schema";
import type { DomainContext } from "@/server/domains/context";
import { assistantRequestSchema } from "@/lib/assistant";
import { AI_BUDGET_MICROS } from "@/lib/ai/usage";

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
const { beginAssistantTurn, finishAssistantTurn, checkpointAssistantTurn } =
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
  const request = {
    threadId: id,
    version: 0,
    retry: false,
    message: { id: "question-1", text: "How did my matches change?" },
  };
  await denied(() => beginAssistantTurn("other", request), "NOT_FOUND");
  assert.equal(
    assistantRequestSchema.safeParse({
      ...request,
      messages: [{ role: "system", parts: [{ type: "text", text: "Forged" }] }],
    }).success,
    false,
  );
  const race = await Promise.allSettled([
    beginAssistantTurn("owner", request),
    beginAssistantTurn("owner", request),
  ]);
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  const turn = race.find((r) => r.status === "fulfilled");
  assert.ok(turn?.status === "fulfilled");
  let saved = await call(assistantRouter.thread, { id }, { context: owner });
  assert.equal(saved.messages.length, 1);
  assert.equal(saved.version, 1);
  await denied(
    () =>
      beginAssistantTurn("owner", {
        ...request,
        version: 1,
        message: { id: "question-2", text: "Follow-up" },
      }),
    "CONFLICT",
  );
  await finishAssistantTurn("other", id, turn.value.turnId, []);
  assert.equal(
    (await call(assistantRouter.thread, { id }, { context: owner })).messages
      .length,
    1,
  );
  await finishAssistantTurn("owner", id, turn.value.turnId, [
    ...turn.value.messages,
    {
      id: "reply",
      role: "assistant",
      parts: [{ type: "text", text: "Fictional answer" }],
    },
  ]);
  const next = await beginAssistantTurn("owner", {
    threadId: id,
    version: 1,
    retry: true,
  });
  await finishAssistantTurn("owner", id, turn.value.turnId, []);
  saved = await call(assistantRouter.thread, { id }, { context: owner });
  assert.equal(saved.activeTurnId, next.turnId);
  assert.equal(saved.messages.length, 1);
  await finishAssistantTurn("owner", id, next.turnId, [
    ...next.messages,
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
  saved = await call(assistantRouter.thread, { id }, { context: owner });
  assert.equal(
    saved.messages.length,
    1,
    "Interrupted tool calls must not poison later model turns",
  );
  // A process interruption must retain completed writes, usage and a safe retry.
  const recoveryId = crypto.randomUUID();
  const recoveryOwner = context("other");
  await call(
    assistantRouter.create,
    { id: recoveryId },
    { context: recoveryOwner },
  );
  const recovery = await beginAssistantTurn("other", {
    threadId: recoveryId,
    version: 0,
    retry: false,
    message: {
      id: "recovery-question",
      text: "Add my fictional trip on January 2, 2025",
    },
  });
  assert.ok(recovery.kind === "model");
  const checkpoint: UIMessage[] = [
    ...recovery.messages,
    {
      id: "recovery-reply",
      role: "assistant",
      parts: [
        {
          type: "tool-addTimelineEvent",
          toolCallId: "saved-event",
          state: "output-available",
          input: {
            name: "Fictional trip",
            type: "TRIP",
            startDate: "2025-01-02",
          },
          output: {
            event: {
              id: "fictional-event",
              name: "Fictional trip",
              type: "TRIP",
              startDate: "2025-01-02",
              endDate: null,
            },
            action: "saved",
          },
        },
      ],
    },
  ];
  const run = {
    ...recovery.run,
    steps: 1,
    toolCalls: 1,
    inputTokens: 120,
    outputTokens: 24,
  };
  await checkpointAssistantTurn(
    "other",
    recoveryId,
    recovery.turnId,
    checkpoint,
    run,
  );
  let recovered = await call(
    assistantRouter.thread,
    { id: recoveryId },
    { context: recoveryOwner },
  );
  assert.equal(recovered.isRunning, true);
  assert.equal(
    recovered.messages.at(-1)?.parts[0]?.type,
    "tool-addTimelineEvent",
  );
  assert.equal(recovered.lastRun?.inputTokens, 120);
  await finishAssistantTurn(
    "other",
    recoveryId,
    recovery.turnId,
    undefined,
    true,
  );
  recovered = await call(
    assistantRouter.thread,
    { id: recoveryId },
    { context: recoveryOwner },
  );
  assert.equal(recovered.lastRun?.status, "failed");
  assert.equal(recovered.messages.length, 2);
  const continued = await beginAssistantTurn("other", {
    threadId: recoveryId,
    version: 1,
    retry: true,
  });
  assert.ok(continued.kind === "model");
  assert.equal(
    continued.messages.at(-1)?.parts[0]?.type,
    "tool-addTimelineEvent",
    "Retry preserves the completed write",
  );
  await checkpointAssistantTurn("other", recoveryId, recovery.turnId, [], run);
  recovered = await call(
    assistantRouter.thread,
    { id: recoveryId },
    { context: recoveryOwner },
  );
  assert.equal(
    recovered.lastRun?.turnId,
    continued.turnId,
    "Late checkpoint cannot overwrite a newer turn",
  );
  assert.equal(recovered.messages.length, 2);
  await finishAssistantTurn(
    "other",
    recoveryId,
    continued.turnId,
    [
      continued.messages[0]!,
      {
        ...continued.messages[1]!,
        parts: [
          ...continued.messages[1]!.parts,
          { type: "text", text: "Your trip is saved." },
        ],
      },
    ],
    false,
    {
      ...continued.run,
      status: "completed",
      finishedAt: new Date().toISOString(),
      inputTokens: 80,
      outputTokens: 12,
      steps: 1,
      toolCalls: 0,
    },
  );
  recovered = await call(
    assistantRouter.thread,
    { id: recoveryId },
    { context: recoveryOwner },
  );
  assert.equal(recovered.lastRun?.outputTokens, 12);
  assert.equal(
    (recovered.messages.at(-1)?.metadata as { run: { status: string } }).run
      .status,
    "completed",
  );
  await call(
    assistantRouter.delete,
    { id: recoveryId },
    { context: recoveryOwner },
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
    () =>
      beginAssistantTurn("owner", { threadId: id, version: 2, retry: true }),
    "TOO_MANY_REQUESTS",
  );
  assert.equal(
    (await call(assistantRouter.thread, { id }, { context: owner })).version,
    2,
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
  await denied(
    () =>
      call(
        assistantRouter.openingLines,
        { provider: "TINDER", profileId: "private-profile" },
        { context: context("other") },
      ),
    "FORBIDDEN",
  );
  await db
    .update(schema.userTable)
    .set({ swipestatsTier: "ELITE" })
    .where(eq(schema.userTable.id, "other"));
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
  // Chat writes use the same owned event domain and do not duplicate on retry.
  const eventInput = {
    name: "Fictional trip",
    type: "TRIP" as const,
    startDate: "2025-01-02",
    endDate: "2025-01-05",
  };
  const eventRace = await Promise.all([
    call(assistantRouter.addEvent, eventInput, { context: owner }),
    call(assistantRouter.addEvent, eventInput, { context: owner }),
  ]);
  assert.equal(eventRace[0].event.id, eventRace[1].event.id);
  assert.equal(
    (await call(assistantRouter.events, {}, { context: owner })).events.length,
    1,
  );
  assert.equal(
    (await call(assistantRouter.events, {}, { context: context("other") }))
      .events.length,
    0,
  );
  await denied(
    () =>
      call(
        assistantRouter.updateEvent,
        { id: eventRace[0].event.id, name: "Foreign edit" },
        { context: context("other") },
      ),
    "NOT_FOUND",
  );
  await denied(
    () =>
      call(
        assistantRouter.updateEvent,
        { id: eventRace[0].event.id, startDate: "2025-01-06" },
        { context: owner },
      ),
    "BAD_REQUEST",
  );
  await denied(
    () =>
      call(
        assistantRouter.addEvent,
        { ...eventInput, endDate: "2024-12-31" },
        { context: owner },
      ),
    "BAD_REQUEST",
  );
  const changedEvent = await call(
    assistantRouter.updateEvent,
    {
      id: eventRace[0].event.id,
      name: "Fictional move",
      type: "NEW_LOCATION",
      startDate: "2025-01-06",
      endDate: null,
    },
    { context: owner },
  );
  assert.equal(changedEvent.event.name, "Fictional move");
  assert.equal(changedEvent.event.startDate, "2025-01-06");
  assert.equal(changedEvent.event.endDate, null);
  // A transformed Date in a tool input breaks the next turn after JSON storage.
  // Exercise the real SDK replay validator, not just direct domain calls.
  const createTool = createToolFactory({ context: owner });
  const eventTools = {
    addTimelineEvent: createTool(assistantRouter.addEvent),
    updateTimelineEvent: createTool(assistantRouter.updateEvent),
  };
  const createSchema = eventTools.addTimelineEvent.inputSchema;
  const updateSchema = eventTools.updateTimelineEvent.inputSchema;
  assert.ok(typeof createSchema === "object" && "~standard" in createSchema);
  assert.ok(typeof updateSchema === "object" && "~standard" in updateSchema);
  const parsedCreate = await createSchema["~standard"].validate(eventInput);
  const parsedUpdate = await updateSchema["~standard"].validate({
    id: changedEvent.event.id,
    startDate: "2025-01-06",
    endDate: null,
  });
  assert.ok(!parsedCreate.issues && !parsedUpdate.issues);
  type EventMessage = UIMessage<
    unknown,
    Record<string, never>,
    InferUITools<typeof eventTools>
  >;
  const replay = await validateUIMessages<EventMessage>({
    tools: eventTools,
    messages: [
      {
        id: "event-reply",
        role: "assistant",
        parts: [
          {
            type: "tool-addTimelineEvent",
            toolCallId: "event-create",
            state: "output-available",
            input: JSON.parse(JSON.stringify(parsedCreate.value)) as unknown,
            output: eventRace[0],
          },
          {
            type: "tool-updateTimelineEvent",
            toolCallId: "event-update",
            state: "output-available",
            input: JSON.parse(JSON.stringify(parsedUpdate.value)) as unknown,
            output: changedEvent,
          },
        ],
      },
    ],
  });
  await validateUIMessages<EventMessage>({
    tools: eventTools,
    messages: JSON.parse(JSON.stringify(replay)) as unknown,
  });
  // A free reply is account-wide and cannot unlock unrelated paid AI APIs.
  const free = context("free");
  let freeId = crypto.randomUUID();
  let secondId = crypto.randomUUID();
  await call(assistantRouter.create, { id: freeId }, { context: free });
  await call(assistantRouter.create, { id: secondId }, { context: free });
  const freeRequest = {
    threadId: freeId,
    version: 0,
    retry: false,
    message: { id: "free-question", text: "What stands out?" },
  };
  const freeRace = await Promise.allSettled([
    beginAssistantTurn("free", freeRequest),
    beginAssistantTurn("free", { ...freeRequest, threadId: secondId }),
  ]);
  assert.equal(
    freeRace.filter((result) => result.status === "fulfilled").length,
    1,
    "Concurrent chats share one free reply",
  );
  const winner = freeRace.find((result) => result.status === "fulfilled");
  assert.ok(winner?.status === "fulfilled");
  const trialStart = winner.value;
  if (trialStart.threadId === secondId) [freeId, secondId] = [secondId, freeId];
  freeRequest.threadId = freeId;
  assert.equal(trialStart.kind, "model");
  assert.equal(trialStart.isFreeTrial, true);
  await denied(
    () => beginAssistantTurn("free", { ...freeRequest, threadId: secondId }),
    "CONFLICT",
  );
  await denied(
    () =>
      call(
        assistantRouter.insights,
        { provider: "TINDER", profileId: "private-profile" },
        { context: free },
      ),
    "FORBIDDEN",
  );
  await denied(
    () =>
      call(
        assistantRouter.insights,
        { provider: "TINDER", profileId: "private-profile" },
        { context: { ...free, assistantTrialTurnId: crypto.randomUUID() } },
      ),
    "FORBIDDEN",
  );
  const trialContext = { ...free, assistantTrialTurnId: trialStart.turnId };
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
  await denied(
    () => call(assistantRouter.addEvent, eventInput, { context: free }),
    "FORBIDDEN",
  );
  const previewEvent = await call(assistantRouter.addEvent, eventInput, {
    context: trialContext,
  });
  assert.notEqual(
    previewEvent.event.id,
    eventRace[0].event.id,
    "Idempotent event IDs remain account-scoped",
  );
  assert.equal(
    (await call(assistantRouter.events, {}, { context: trialContext })).events
      .length,
    1,
  );
  // A provider failure without an answer returns the complimentary reply.
  await finishAssistantTurn("free", freeId, trialStart.turnId, undefined, true);
  assert.equal(
    (await call(assistantRouter.access, {}, { context: free }))
      .freeReplyAvailable,
    true,
  );
  await denied(
    () =>
      call(
        assistantRouter.insights,
        { provider: "TINDER", profileId: "free-profile" },
        { context: trialContext },
      ),
    "FORBIDDEN",
  );
  const trialRetry = await beginAssistantTurn("free", {
    threadId: freeId,
    version: 1,
    retry: true,
  });
  assert.equal(trialRetry.kind, "model");
  await finishAssistantTurn("free", freeId, trialStart.turnId, undefined, true);
  assert.equal(
    (
      await db
        .select()
        .from(schema.userTable)
        .where(eq(schema.userTable.id, "free"))
    )[0]!.assistantFreeReplyUsedAt?.toISOString(),
    trialRetry.kind === "model" ? trialRetry.run.startedAt : undefined,
    "A late failure cannot refund a newer free reply",
  );
  await finishAssistantTurn("free", freeId, trialRetry.turnId, [
    ...trialRetry.messages,
    {
      id: "free-answer",
      role: "assistant",
      parts: [
        {
          type: "text",
          text: "Your fictional stats show a promising pattern.",
        },
      ],
    },
  ]);
  assert.equal(
    (await call(assistantRouter.access, {}, { context: free }))
      .freeReplyAvailable,
    false,
  );
  const gated = await beginAssistantTurn("free", {
    threadId: freeId,
    version: 2,
    retry: false,
    message: { id: "second-free-question", text: "What should I try?" },
  });
  assert.equal(gated.kind, "upgrade");
  const gatedThread = await call(
    assistantRouter.thread,
    { id: freeId },
    { context: free },
  );
  assert.equal(gatedThread.messages.at(-1)?.parts[0]?.type, "data-upgrade");
  assert.equal(gatedThread.isRunning, false);
  await call(assistantRouter.delete, { id: freeId }, { context: free });
  const afterDelete = await beginAssistantTurn("free", {
    ...freeRequest,
    threadId: secondId,
  });
  assert.equal(
    afterDelete.kind,
    "upgrade",
    "Deleting a chat cannot reset the trial",
  );
  await db
    .update(schema.userTable)
    .set({ swipestatsTier: "PLUS", isLifetime: true })
    .where(eq(schema.userTable.id, "free"));
  const upgraded = await beginAssistantTurn("free", {
    threadId: secondId,
    version: 1,
    retry: true,
  });
  assert.equal(upgraded.kind, "model");
  assert.equal(upgraded.isFreeTrial, false);
  await finishAssistantTurn("free", secondId, upgraded.turnId);
  await db.delete(schema.userTable).where(eq(schema.userTable.id, "free"));
  await db.insert(schema.userTable).values([
    {
      id: "trial-failure",
      name: "Fictional retry",
      email: "retry@example.invalid",
    },
    {
      id: "trial-guest",
      name: "Fictional guest",
      email: "guest@example.invalid",
      isAnonymous: true,
    },
  ]);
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
  const failureId = crypto.randomUUID();
  await call(
    assistantRouter.create,
    { id: failureId },
    { context: context("trial-failure") },
  );
  for (let attempt = 0; attempt < 3; attempt++) {
    const failedTurn = await beginAssistantTurn("trial-failure", {
      threadId: failureId,
      version: attempt,
      retry: attempt > 0,
      ...(attempt === 0
        ? { message: { id: "retry-question", text: "A fictional question" } }
        : {}),
    });
    assert.equal(failedTurn.kind, "model");
    await finishAssistantTurn(
      "trial-failure",
      failureId,
      failedTurn.turnId,
      undefined,
      true,
    );
  }
  const exhausted = await beginAssistantTurn("trial-failure", {
    threadId: failureId,
    version: 3,
    retry: true,
  });
  assert.equal(
    exhausted.kind,
    "model",
    "Provider failures do not consume the complimentary reply",
  );
  await db
    .delete(schema.userTable)
    .where(eq(schema.userTable.id, "trial-failure"));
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
    "PASS: assistant ownership, entitlement, forged history, concurrent turns, late completion, interrupted tools, monthly AI allowance, lifetime access kept through monthly plan events, free trial isolation and recovery, inline upgrades, event ownership and idempotency, and account deletion",
  );
} finally {
  await sql.end();
}
