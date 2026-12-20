# Agent tool payload sizes

Measured 2026-12-20 on the experiment Neon branch, on one long-lived real
account: one Tinder profile (3,854 days of activity from 2014-12 to 2026-12,
1,486 match records, 1,412 with messages) and one Hinge profile (126 matches).
Love Stories holds 148 people, 155 encounters and 33 entries.

Re-run with `bun src/scripts/measure-tool-payloads.ts > report.json`. The
script calls each tool through the same serialisation the MCP server and the
in-app assistant use, and records sizes, row counts and field shares only,
never values.

Tokens are bytes / 4. Surfaces:

- **MCP**: `/api/mcp`, `src/server/mcp/server.ts`. A result is sent twice,
  as `content` text and as `structuredContent`, so a client that keeps both
  pays double.
- **Assistant**: Ask SwipeStats, `src/server/services/assistant-tools.ts`.
  Results drop nulls and bookkeeping fields, then are capped at 24,000
  characters.

## Before

Everything under 2,000 tokens is left out except where it matters for the
redesign.

| Tool                         | Surface   | Input                |     Bytes | ~Tokens | Top fields by share                                                                    |
| ---------------------------- | --------- | -------------------- | --------: | ------: | -------------------------------------------------------------------------------------- |
| `profile_getUsage`           | Assistant | tinderId             | 1,558,738 | 389,685 | 3,854 daily rows; `tinderProfileId` 16%, `dateStamp` 6%, `dateStampRaw` 3%             |
| `profile_getWithUsage`       | Assistant | tinderIds            | 1,559,904 | 389,976 | `usage[]` 100% (same 3,854 rows)                                                       |
| `match_listMatches`          | Assistant | tinderId             | 1,068,737 | 267,184 | 1,486 full match rows; `tinderProfileId` 9%, timestamps 6%                             |
| `exportLoveStories`          | MCP       | none                 |   584,890 | 146,223 | `people[]` 44%, `encounters[]` 27%, `entries[]` 21% (body and originalBody repeat)     |
| `hingeProfile_getWithStats`  | Assistant | hingeId              |   262,881 |  65,720 | `interactions[]` 66% (1,402 rows), `insights.usage[]` 18%                              |
| `match_getMessages`          | Assistant | busiest matchId      |    80,574 |  20,144 | 133 rows; `tinderProfileId` 11%, `contentRaw` 9% beside `content` 9%, `sentDateRaw` 5% |
| `getProfileComparison`       | MCP       | id                   |    64,843 |  16,211 | `columns[].content[].attachment` 60% (`metadata` 21%, `url` 11%)                       |
| `hingeProfile_getComparison` | Assistant | hingeIds             |    13,917 |   3,479 | `profiles[].daily[]` 95%                                                               |
| `listProfileComparisons`     | MCP       | none                 |    12,761 |   3,190 | `columns[]` 96%, unbounded list of full comparisons                                    |
| `listLoveStoryPeople`        | MCP       | default page         |    11,260 |   2,815 | 50 people, paged                                                                       |
| `blob_getUserUploads`        | Assistant | default limit 20     |    10,597 |   2,649 | `url` 21%, `metadata` 19%                                                              |
| `getMySwipeRankSummary`      | MCP       | tinderId             |     9,453 |   2,363 | `periods[]` 87% (25 periods)                                                           |
| `swipeRank_availablePeriods` | Assistant | tinderId             |     8,377 |   2,094 | `periods[]` 98%                                                                        |
| `assistant_activity`         | Assistant | profileId, 12 months |     1,638 |     410 | `months[]` 76%; reads at most the last 750 days                                        |
| `assistant_insights`         | Assistant | provider, profileId  |       681 |     170 | totals only, no shape of what exists                                                   |

The assistant cap hid the problem rather than solving it: the four largest
results came back as `{ truncated, preview }`, where `preview` was the first
24,000 characters of cut-off JSON (about 6,600 tokens of unusable rows), and
there was no narrower tool to call instead.

## Redesign

The first call returns an overview; follow-up calls page through detail.

- **Overview first.** `assistant_insights` now also returns `available`: the
  daily activity range and observed days, and the count and date range of
  match records (with and without messages). It loads on every turn.
  `getLoveStoryOverview` (MCP) returns section counts, date ranges, whether a
  self profile exists, and the 10 most recently updated people with IDs.
- **Drill-down primitives** (assistant, `src/server/domains/assistant/data.ts`):
  - `assistant_activity` takes `until` (YYYY-MM) and returns `firstMonth` and
    `lastMonth`, so all 12 years are reachable. It reads by date range instead
    of the last 750 rows.
  - `assistant_days`: Tinder daily rows for one window of at most 92 days.
  - `assistant_matches`: Tinder or Hinge matches, filtered by `from`/`to`,
    sorted `longest`, `recent` or `oldest`, `limit` (default 20, max 100) and
    `cursor`; returns `total` and `nextCursor`. Compact rows: id, dates,
    message counts, duration, reply timing, language.
  - `assistant_messages`: one match's messages, oldest first, `limit`
    (default 50, max 200) and `cursor`; only date, type and text.
- **Paged export.** `exportLoveStories` (MCP) takes a `section` (people,
  encounters, entries, personLinks or encounterLinks), `limit` and `offset`,
  and returns `total` and `nextOffset`. Entries default to 10 per page (at
  most 20) and omit `originalBody` when it equals `body`.
- **Page loaders leave the assistant.** `profile.getUsage`,
  `profile.getWithUsage`, `match.listMatches`, `match.getMessages` and
  `hingeProfile.getWithStats` still serve the insights pages unchanged, but
  are no longer assistant tools.
- **Oversized results explain themselves.** Instead of a cut-off preview, the
  assistant now returns the result's shape (keys and list lengths) and names
  the paged tools.
- **The overview and drill-down tools load every turn.** Ask SwipeStats
  defers most tools behind BM25 `tool_search`, which missed
  `assistant_openingLines` for "opening lines". Any tool the system prompt
  names now sits in `ALWAYS_LOADED`.
- **Descriptions** say where to start: `listMyProfiles` and
  `assistant_profiles` say "start here", detail tools name the overview they
  follow, and the assistant prompt walks profiles, insights, then activity,
  days, matches or messages.

## After

| Tool                          | Surface   | Input                     |  Bytes | ~Tokens |
| ----------------------------- | --------- | ------------------------- | -----: | ------: |
| `assistant_insights` (Tinder) | Assistant | provider, profileId       |    889 |     222 |
| `assistant_insights` (Hinge)  | Assistant | provider, profileId       |    792 |     198 |
| `assistant_activity`          | Assistant | 12 months                 |  1,640 |     410 |
| `assistant_activity`          | Assistant | 24 months                 |  2,889 |     722 |
| `assistant_days`              | Assistant | default (last 31 days)    |  3,117 |     779 |
| `assistant_days`              | Assistant | 92-day window             |  4,938 |   1,235 |
| `assistant_matches` (Tinder)  | Assistant | default page of 20        |  4,190 |   1,048 |
| `assistant_matches` (Tinder)  | Assistant | limit 100                 | 20,171 |   5,043 |
| `assistant_matches` (Hinge)   | Assistant | default page of 20        |  4,140 |   1,035 |
| `assistant_messages`          | Assistant | busiest match, page of 50 |  6,069 |   1,517 |
| `assistant_messages`          | Assistant | busiest match, limit 200  | 14,643 |   3,661 |
| `getLoveStoryOverview`        | MCP       | none                      |  1,495 |     374 |
| `exportLoveStories`           | MCP       | people, page of 20        | 37,254 |   9,314 |
| `exportLoveStories`           | MCP       | encounters, page of 20    | 21,200 |   5,300 |
| `exportLoveStories`           | MCP       | entries, page of 10       | 42,806 |  10,702 |

Assistant byte counts are before its compaction, which removes a further
5 to 45% (for example 2,350 bytes for a default `assistant_matches` page).

Before and after for the same question:

| Question              |                     Before |                                        After |
| --------------------- | -------------------------: | -------------------------------------------: |
| Daily Tinder activity | 389,685 tokens (truncated) |                       779 tokens per 31 days |
| Tinder matches        | 267,184 tokens (truncated) |                          1,048 tokens per 20 |
| Busiest conversation  |  20,144 tokens (truncated) |                 1,517 tokens per 50 messages |
| Hinge detail          |  65,720 tokens (truncated) |          198 overview + 1,035 per 20 matches |
| Love Stories export   |             146,223 tokens | 374 overview + at most about 11,000 per page |

Paging was checked end to end: all 1,486 Tinder matches came back over 15
pages of 100 with no duplicates, the busiest match's 133 messages over 3
pages in order, and every export section's pages add up to its total.

## Left as is

- `getProfileComparison` (16,211 tokens) is under the threshold; attachment
  `metadata` and `url` are a third of it if it needs trimming later.
- `listProfileComparisons` has no limit but is about 2 KB per comparison.
- The MCP double payload (`content` plus `structuredContent`) follows the MCP
  spec's backwards-compatibility advice.
- The MCP server exposes no match, message or daily activity tools; these
  drill-downs are assistant-only for now.
