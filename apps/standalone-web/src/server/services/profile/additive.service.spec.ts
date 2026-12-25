/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import type {
  MatchInsert,
  MediaInsert,
  Message,
  MessageInsert,
} from "@/server/db/schema";
process.env.SKIP_ENV_VALIDATION = "1";
process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/test";
const { planMediaReconciliation } = await import("./blurred-photo.service");
const { reconcileTinderMatches } = await import("./additive.service");
function media(id: string, url: string): MediaInsert {
  return {
    id,
    type: "photo",
    prompt: null,
    caption: null,
    url,
    originalUrl: null,
    fromSoMe: null,
    tinderProfileId: "profile",
    hingeProfileId: null,
  };
}
function newMessage(params: {
  id: string;
  matchId: string;
  at: string;
  content?: string;
  to?: number;
}): MessageInsert {
  const content = params.content ?? "hello";
  return {
    id: params.id,
    matchId: params.matchId,
    tinderProfileId: "profile",
    hingeProfileId: null,
    to: params.to ?? 1,
    sentDate: new Date(params.at),
    sentDateRaw: params.at,
    content,
    contentRaw: content,
    charCount: content.length,
    messageType: "TEXT",
    type: null,
    gifUrl: null,
    order: 0,
    language: null,
    timeSinceLastMessage: 0,
    timeSinceLastMessageRelative: null,
    emotionScore: null,
    contentSanitized: null,
  };
}
function existingMessage(params: {
  id: string;
  matchId: string;
  at: string;
  content?: string;
  to?: number;
}): Message {
  return newMessage(params) as Message;
}
function newMatch(id: string, tinderMatchId: string): MatchInsert {
  return {
    id,
    tinderMatchId,
    tinderProfileId: "profile",
    hingeProfileId: null,
    order: 0,
    totalMessageCount: 0,
    textCount: 0,
    gifCount: 0,
    gestureCount: 0,
    otherMessageTypeCount: 0,
    primaryLanguage: null,
    languages: [],
    initialMessageAt: null,
    lastMessageAt: null,
    engagementScore: null,
    responseTimeMedianSeconds: null,
    conversationDurationDays: null,
    messageImbalanceRatio: null,
    longestGapHours: null,
    didMatchReply: null,
    lastMessageFrom: null,
    outcome: null,
    weMet: null,
    like: null,
    match: null,
    likedAt: null,
    matchedAt: null,
  };
}
describe("reconcileTinderMatches", () => {
  test("is idempotent and never deletes rows absent from a later export", () => {
    const generatedMatch = newMatch("generated-match", "provider-match");
    const original = existingMessage({
      id: "existing-original",
      matchId: "existing-match",
      at: "2026-01-01T00:00:00.000Z",
      content: "first",
    });
    const retainedOnlyInDatabase = existingMessage({
      id: "existing-later",
      matchId: "existing-match",
      at: "2026-01-02T00:00:00.000Z",
      content: "later",
    });
    const exportedOriginal = newMessage({
      id: "generated-original",
      matchId: generatedMatch.id,
      at: "2026-01-01T00:00:00.000Z",
      content: "first",
    });
    const result = reconcileTinderMatches(
      [
        {
          id: "existing-match",
          tinderMatchId: "provider-match",
          order: 0,
          messages: [original, retainedOnlyInDatabase],
        },
      ],
      [generatedMatch],
      [exportedOriginal],
    );
    expect(result).toEqual({
      matchesToInsert: [],
      messagesToInsert: [],
      matchesToUpdate: [],
      messagesToUpdate: [],
      messageSenderUpdates: [],
      messageReactionUpdates: [],
    });
  });
  test("preserves the multiplicity of identical message occurrences", () => {
    const generatedMatch = newMatch("generated-match", "provider-match");
    const existing = existingMessage({
      id: "existing-message",
      matchId: "existing-match",
      at: "2026-01-01T00:00:00.000Z",
    });
    const occurrenceOne = newMessage({
      id: "generated-one",
      matchId: generatedMatch.id,
      at: "2026-01-01T00:00:00.000Z",
    });
    const occurrenceTwo = newMessage({
      id: "generated-two",
      matchId: generatedMatch.id,
      at: "2026-01-01T00:00:00.000Z",
    });
    const result = reconcileTinderMatches(
      [
        {
          id: "existing-match",
          tinderMatchId: "provider-match",
          order: 0,
          messages: [existing],
        },
      ],
      [generatedMatch],
      [occurrenceOne, occurrenceTwo],
    );
    expect(result.messagesToInsert).toHaveLength(1);
    expect(result.matchesToUpdate[0]?.metrics.totalMessageCount).toBe(2);
  });

  test("follows a conversation Tinder relabelled, never a reused label", () => {
    // The 2025 conversation was "Match 7" before and is "Match 2" now; the old
    // "Match 2" is an unrelated 2016 conversation.
    const relabelled = newMatch("generated-relabelled", "Match 2");
    const unrelatedReuse = newMatch("generated-reuse", "Match 7");
    const result = reconcileTinderMatches(
      [
        {
          id: "saved-2016",
          tinderMatchId: "Match 2",
          order: 0,
          messages: [
            existingMessage({
              id: "saved-2016-message",
              matchId: "saved-2016",
              at: "2016-05-01T00:00:00.000Z",
              content: "old conversation",
            }),
          ],
        },
        {
          id: "saved-2025",
          tinderMatchId: "Match 7",
          order: 1,
          messages: [
            existingMessage({
              id: "saved-2025-message",
              matchId: "saved-2025",
              at: "2025-04-01T00:00:00.000Z",
              content: "already saved",
            }),
          ],
        },
      ],
      [relabelled, unrelatedReuse],
      [
        newMessage({
          id: "export-known",
          matchId: relabelled.id,
          at: "2025-04-01T00:00:00.000Z",
          content: "already saved",
        }),
        newMessage({
          id: "export-new",
          matchId: relabelled.id,
          at: "2025-04-02T00:00:00.000Z",
          content: "new since last export",
        }),
        newMessage({
          id: "export-other-person",
          matchId: unrelatedReuse.id,
          at: "2026-02-01T00:00:00.000Z",
          content: "different person",
        }),
      ],
    );

    expect(result.messagesToInsert.map((m) => [m.id, m.matchId])).toEqual([
      ["export-new", "saved-2025"],
      ["export-other-person", "generated-reuse"],
    ]);
    expect(result.matchesToInsert.map((m) => m.id)).toEqual([
      "generated-reuse",
    ]);
    expect(result.matchesToUpdate.map((m) => m.id)).toEqual(["saved-2025"]);
  });
});
describe("planMediaReconciliation", () => {
  test("removes saved originals when the upload leaves them out", () => {
    const blurred = media(
      "blurred",
      "https://store.public.blob.vercel-storage.com/tinder-photos/blurred-only/user/photo-1.jpg",
    );
    expect(
      planMediaReconciliation(
        ["https://example.com/original.jpg"],
        [blurred],
        true,
      ),
    ).toEqual({
      removeExisting: true,
      rowsToInsert: [blurred],
      uploaded: [blurred],
      hasPhotosAfter: true,
    });
  });
  test("removes existing media when photo consent is withdrawn", () => {
    expect(
      planMediaReconciliation(
        ["https://example.com/old.jpg"],
        [media("new", "https://example.com/new.jpg")],
        false,
      ),
    ).toEqual({
      removeExisting: true,
      rowsToInsert: [],
      uploaded: [],
      hasPhotosAfter: false,
    });
  });
});
