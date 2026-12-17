# Research datasets with anonymized messages

The delivered dataset keeps the regular research JSONL records: metadata,
profiles containing `profile`, `meta`, `usage`, `matchCount`, and citation.
Each profile gains `matches`, using the existing offline export nesting:

```json
{
  "type": "profile",
  "profile": { "tinderId": "existing-profile-id" },
  "meta": {},
  "usage": [],
  "matchCount": 1,
  "matches": [
    {
      "match": { "id": "existing-match-id" },
      "messages": [
        {
          "id": "existing-message-id",
          "content": "My instagram is [INSTAGRAM_HANDLE]",
          "order": 0,
          "sentDate": "2026-01-01",
          "messageType": "TEXT"
        }
      ]
    }
  ]
}
```

Existing quantitative values and IDs stay intact. Message content is sanitized;
raw text and processing receipts are excluded. Matches without messages remain
present, and profiles without matches receive an empty array. Metadata declares
`includesMessageContent: true`, `messageContent: "anonymized"` and the outgoing-only
scope. Profile records follow supplement order; join by the stable profile ID.

## Convert an existing supplement

```sh
bun run src/scripts/llm-analysis/attach-research-messages.ts \
  --dataset /private/study-quantitative.jsonl.gz \
  --messages /private/messages.jsonl.gz \
  --output /private/study-with-messages.jsonl.gz
```

Inputs accept JSONL or gzipped JSONL; output is gzipped JSONL. Use the existing
quantitative dataset and the complete v2 sanitized supplement, not the private
raw preprocessing export. This is a file-only conversion with no database calls
or model calls. It checks profile ownership, match coverage and supplement totals
before publishing the local output. A failed conversion leaves no final file.
The converter holds quantitative rows plus one profile's messages in memory.

## Future text exports

Produce this same shape directly, without writing an intermediate supplement:

```sh
bun --env-file=.env.research-text.local run privacy:research-text export \
  --cohort temp/text-redaction/study-cohort.json \
  --dataset /private/study-quantitative.jsonl.gz \
  --output /private/study-final
```

The result is `dataset-with-messages.jsonl.gz`. The dataset must contain exactly
the selected cohort with the same match counts. The standard quantitative export
currently supports Tinder, so this combined export also requires Tinder profiles.
A future Hinge quantitative format needs an explicit matching contract.

`--supplement` explicitly selects the older separate `messages.jsonl.gz` format.
The standalone converter and direct export share the same serializer. Database
exports require current sanitized receipts for every conversation.

## Profile scan and semantic review

The worker scans one sender at a time before batching or resuming. It flags
Snapchat contact links, Spotify user paths, grouped ten-digit numbers, possible
handles and multi-part introductions. A short username-like token needs standalone
uses in at least two distinct chats to trigger the repeat rule. The worker then
counts chats with embedded mentions too. Each hint identifies the kind of clue
and, where relevant, its chat count. It never includes another chat's text.

Jev sees the hint with the message. Codex reviews any hinted conversation even
below the Jev cutoff. For every flagged editable message Codex must return an
edit or explicitly keep the ID. The scanner never edits text. A keep decision is
bound to the message ID, text, hint category and review version. The internal
supplement can carry these hashes. The nested researcher dataset excludes them.

For an existing cohort, use the same cohort and output directory as the previous
worker. On the first run after a review version change the cursor restarts from
the first profile and preserves the cumulative Jev spend. Valid prior receipts
allow reuse of sanitized messages. Only unresolved candidates and stale or
missing work need model calls. Counts use the original profile so an edit to one
chat cannot hide a later occurrence on resume. The pending selector alone does
not revisit every historical cohort. Database export and attachment of existing
supplements both reject unresolved findings before publishing a file.

## Offline audit of a packaged export

Run from the repository root with a nested JSONL stream. This command reads no
database, sends no model requests and prints only counts.

```sh
set -o pipefail
unzip -p /private/dataset.zip '*.jsonl' | bun run privacy:audit-research-text
```

Each profile must appear on one line. Counts include intentional keeps because
the delivery file omits internal review decisions. Treat them as leads for
review. This scan cannot establish anonymity. Neither this command nor a worker
run modifies an existing ZIP, shares it or sends it.

## Verification

A synthetic gzipped dataset and supplement passed the actual conversion CLI.
The focused test verifies unchanged quantitative fields, stable nested IDs,
empty profiles, raw-field exclusion, and rejection of missing, misowned or
duplicate conversations without leaving a final or partial output. Existing
receipt tests continue to protect against exporting pending or stale DB text.
