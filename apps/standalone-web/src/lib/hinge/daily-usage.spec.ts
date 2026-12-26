import { describe, expect, test } from "bun:test";
import type { HingeCsvActivity } from "./csv-activity";
import {
  buildHingeInsightsSeries,
  type HingeJsonInteractionInput,
} from "./daily-usage";

const hash = (n: number) => n.toString(16).padStart(64, "0");
const at = (iso: string) => new Date(iso);

// Fictional profile: a JSON export from spring and a later CSV export that
// covers part of the same month. The overlap must not be counted twice.
const csvActivity: HingeCsvActivity = {
  version: 1,
  tables: ["match_likes", "chat_message"],
  events: [
    { id: `${hash(1)}:0`, kind: "LIKE", timestamp: "2026-03-10T20:00:00Z" },
    {
      id: `${hash(2)}:0`,
      kind: "MESSAGE_SENT",
      timestamp: "2026-03-10T21:00:00Z",
      conversationId: hash(9),
    },
    {
      id: `${hash(3)}:0`,
      kind: "MESSAGE_RECEIVED",
      timestamp: "2026-03-12T08:00:00Z",
      conversationId: hash(9),
    },
  ],
};

const interaction = (
  type: HingeJsonInteractionInput["type"],
  timestamp: string,
  matchId: string | null = null,
): HingeJsonInteractionInput => ({
  type,
  timestamp: at(timestamp),
  matchId,
  threadOrigin: null,
  threadState: null,
});

const match = (id: string, matchedAt: string, sent: string[]) => ({
  id,
  matchedAt: at(matchedAt),
  likedAt: null,
  messages: sent.map((sentDate) => ({ sentDate: at(sentDate) })),
});

describe("buildHingeInsightsSeries", () => {
  test("takes CSV days inside its window and JSON days only outside it", () => {
    const series = buildHingeInsightsSeries({
      csvActivity,
      interactions: [
        // Same like seen in both exports: counted once, from CSV.
        interaction("LIKE_SENT", "2026-03-10T20:00:00Z"),
        // Before the CSV window: counted from JSON, and linked to match a.
        interaction("LIKE_SENT", "2026-02-01T19:00:00Z", "a"),
        interaction("MATCH", "2026-02-02T10:00:00Z", "a"),
        // A legacy match with no linked like: origin unknown, not theirs.
        interaction("MATCH", "2026-02-02T12:00:00Z", "b"),
      ],
      matches: [
        match("a", "2026-02-02T10:00:00Z", ["2026-02-02T11:00:00Z"]),
        match("b", "2026-02-02T12:00:00Z", []),
        // The CSV conversation again, from JSON: dropped.
        match("c", "2026-03-10T20:30:00Z", ["2026-03-10T21:00:00Z"]),
      ],
    });

    const total = (
      key: "swipeLikes" | "matches" | "likedMatches" | "conversations",
    ) => series.usage.reduce((sum, day) => sum + day[key], 0);
    expect(total("swipeLikes")).toBe(2);
    // The CSV conversation is a conversation, never a match.
    expect(total("matches")).toBe(2);
    expect(total("likedMatches")).toBe(1);
    expect(total("conversations")).toBe(2);
    expect(series.usage.map((day) => [day.dateStampRaw, day.source])).toEqual([
      ["2026-02-01", "json"],
      ["2026-02-02", "json"],
      ["2026-03-10", "csv"],
      ["2026-03-12", "csv"],
    ]);
    // One origin per match: the CSV conversation adds none.
    expect(series.origins).toEqual({
      yourLike: 1,
      theirLike: 0,
      notRecorded: 1,
    });
    expect(series.messagesReceivedFrom).toBe("2026-03-12");
  });
});
