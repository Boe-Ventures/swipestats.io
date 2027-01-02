# Research datasets with anonymized messages

Run the commands below from the standalone web app directory. Store private
inputs, worker state, model attempts and exports outside the checkout or under
ignored `temp/`. Only fictional examples belong in Git.

## Processing and export

Uploads invalidate receipts in `src/server/services/research/queue.ts` in
the same transaction as the source update. An operator runs the worker
separately. The CLI requires an explicit `TEXT_REDACTION_DATABASE_URL`.
The web request never invokes a model. Missing or stale receipts and missing
sanitized text put conversations back in the queue.

Research text uses saved sender directions, including estimates. Unknown
senders follow the one-way convention regardless of upload date. A message
attributed to the match stays out of the outgoing sample. An uncertain sender
never drops the conversation. Exports still require current redaction receipts.

- `bun run privacy:research-text plan` counts the selection without inference.
- `bun run privacy:research-text run --write` processes it with Jev and Codex.
- `bun run privacy:research-text export` validates the fixed cohort and writes
  the requested export. Standard paid datasets continue to omit messages.

Supply `--output` and either `--pending --since YYYY-MM-DD` or `--cohort` for
planning and processing. `--since` keeps the run to people who uploaded on or
after that day, so older uploads wait for their own cohort run.
Only fixed cohorts support cumulative conversation limits and export.
Use the same output directory to resume a job with its original settings.
The Jev cap applies to that directory across restarts.

The CLI and checkpoint code live in `src/scripts/research/`. The shared
review logic, model adapters, hints and receipts live in
`src/lib/research/anonymization/`. The database store lives beside the
upload queue. Keep experiments under
`src/scripts/research/experiments/` and operator notes outside Git.

## Dataset format

The delivered dataset keeps the regular research JSONL records: metadata,
profiles containing `profile`, `meta`, `usage`, `matchCount`, and citation.
Each profile gains `matches`, using the existing offline export nesting:

```json
{
  "type": "profile",
  "profile": { "tinderId": "demo-tinder-id" },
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
scope. Profile records follow supplement order; join by provider and stored profile ID.

## Convert an existing supplement

```sh
bun run privacy:attach-research-text \
  --dataset /private/study-quantitative.jsonl.gz \
  --messages /private/messages.jsonl.gz \
  --output /private/study-with-messages.jsonl.gz
```

Inputs accept JSONL or gzipped JSONL; output is gzipped JSONL. Use the existing
quantitative dataset and a trusted v2 supplement from the validated database
export. Both files must use matching provider and profile IDs. File conversion cannot independently verify database receipts. This is a file-only conversion with no database calls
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
the selected cohort, from Tinder, Hinge or Raya, with the same number of
conversations (`conversationCount`, or `matchCount` in files before version 1.1).
A Raya conversation is one day of messages, because its export does not say who
a message went to.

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

New screens use `jev-1.16.0` at the existing 0.2 cutoff. The budget reserves
the standard rate of $0.042 per million input tokens, even during discounts.
The receipt fingerprint covers the model settings, actual screening and
redaction prompts, hint instructions, review version and output schemas.
Only the reviewed release accepts the previous `jev-1.14.0` fingerprint.
Both source and sanitized digests must match and hints must be resolved.
A future policy change requires an explicit compatibility decision.
Output directories remain version-bound.
Keep older checkpoints and their spend records intact. Start a separate job
with its own budget for new work after a screening model change.

Jev sees the hint with the message. Codex reviews any hinted conversation even
below the Jev cutoff. For every flagged editable message Codex must return an
edit or explicitly keep the ID. The scanner never edits text. A keep decision is
bound to the message ID, text, hint category and review version. The internal
supplement can carry these hashes. The nested researcher dataset excludes them.

To resume a run on the same pipeline, use the original cohort and output
directory. On the first run after a review version change the cursor restarts from
the first profile and preserves the cumulative Jev spend. Valid prior receipts
allow reuse of sanitized messages. Only unresolved candidates and stale or
missing work need model calls. Counts use the original profile so an edit to one
chat cannot hide a later occurrence on resume. The pending selector alone does
not revisit every historical cohort. Database export and attachment of existing
supplements both reject unresolved findings before publishing a file.

## Offline audit of a packaged export

Run from the standalone web app directory with a nested JSONL stream. This command reads no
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
