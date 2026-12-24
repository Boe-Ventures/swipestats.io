# Research datasets with anonymized messages

Run the commands below from the standalone web app directory. Store private
inputs, worker state, model attempts and exports outside the checkout or under
ignored `temp/`. Only fictional examples belong in Git.

## Automatic redaction after an upload

Every upload queues its profile in `upload_job`, and
`/api/cron/message-redaction` works the queue off every ten minutes. Claude
Sonnet 5.6 reads every chat under the same rules as the operator worker below,
so there is no separate screening step. The owner keeps seeing the
original text. The redacted copy and its receipt are for research.

A chat that fails three times, or that Claude declines, keeps no receipt. The
export refuses a cohort that contains one, so leave that profile out or process
it with the operator worker. Old uploads are not queued.

A different model or prompt gets a new receipt fingerprint. Before accepting
one, compare it with chats the operator worker has already redacted:

```sh
bun --env-file=.env.research-text.local run privacy:compare-research-text \
  --cohort temp/text-redaction/study-cohort.json \
  --output temp/text-redaction/compare --limit 300
```

Add `--model` to try another model on the same chats. On 24 December 2026, 300
chats with 162 redacted messages gave this result:

| Model      | Missed | Real leaks                    | Extra | Rewritten |
| ---------- | ------ | ----------------------------- | ----- | --------- |
| Haiku 5.5  | 5      | 1 username, 2 clues to a home | 1     | 0         |
| Sonnet 5.6 | 2      | 0                             | 2     | 0         |

Half the chats were picked because they held contact details, so these are not
rates for ordinary uploads. Details that both models and the operator worker
missed do not show up.

It needs `ANTHROPIC_API_KEY` and never writes to the database. It prints counts:
`missed` (contact details still readable), `extra` (edited where the accepted
copy was not) and `rewritten` (other text changed too). The disagreements are
saved in the output directory. They contain private text, so delete them after
review.

## Operator processing and export

Uploads invalidate receipts in `src/server/services/research/queue.ts` in
the same transaction as the source update. An operator runs the worker
separately. The CLI requires an explicit `TEXT_REDACTION_DATABASE_URL`.
The web request never invokes a model.

- `bun run privacy:research-text plan` counts the selection without inference.
- `bun run privacy:research-text run --write` processes it with Jev and Codex.
- `bun run privacy:research-text export` validates the fixed cohort and writes
  the requested export. Standard paid datasets continue to omit messages.

Supply `--output` and either `--pending` or `--cohort` for planning and processing.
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
  "profile": { "tinderId": "person_0123456789abcdef0123456789abcdef" },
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
scope. Profile records follow supplement order; join by the research record ID.

## Convert an existing supplement

```sh
bun run privacy:attach-research-text \
  --dataset /private/study-quantitative.jsonl.gz \
  --messages /private/messages.jsonl.gz \
  --output /private/study-with-messages.jsonl.gz
```

Inputs accept JSONL or gzipped JSONL; output is gzipped JSONL. Use the existing
quantitative dataset and a trusted v2 supplement from the validated database
export. Both must use the same record IDs: a supplement exported since December
2026 only fits a dataset generated since then. File conversion cannot independently verify database receipts. This is a file-only conversion with no database calls
or model calls. It checks profile ownership, match coverage and supplement totals
before publishing the local output. A failed conversion leaves no final file.
The converter holds quantitative rows plus one profile's messages in memory.

## Future text exports

Set `RESEARCH_ID_SECRET` in the env file to the key the site uses for research
files. With another key the profiles do not match and the export stops.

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
