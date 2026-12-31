# Tinder message sender backfill

## Timeline

From the dev archive scan (2026-12-20, every Tinder blob):

| Uploaded                 | Blobs        | What the blob holds                                      |
| ------------------------ | ------------ | -------------------------------------------------------- |
| June 2024 to 7 July 2026 | about 11,700 | only the uploader's messages, `from` always `"You"`      |
| 8 July to 13 Aug 2026    | 435          | both sides, `from` kept (`"Match N"`, `"Group Match N"`) |
| 13 Aug to 20 Dec 2026    | about 1,370  | most likely both sides, author removed                   |

Tinder exports became two-sided on 8 July 2026: every export uploaded within
three days of its last app open was single-sided through 7 July, and most
were two-sided from 8 July. Earlier extraction removed known PII fields and
kept the rest, so `from` survived. Commit `4d22a66` (4 August 2026, live
around 13 August) switched to a strict allowlist without `from` or
`reactions`. New uploads now record `message.sender` and
`message.reactions`. This backfill fixes the saved rows.

Script: `src/scripts/backfill/tinder-message-senders.ts`.

## What counts as fixable

Every saved row starts as `sender = unknown`. The script looks only at rows
that are `unknown` or `inferred`, and leaves rows a newer upload already set
from its export.

Each archived blob (`original_anonymized_file.blob_url`) is read and sorted:

| Blob kind          | Meaning                                                        | Action                                                    |
| ------------------ | -------------------------------------------------------------- | --------------------------------------------------------- |
| `two-sided-from`   | raw `from` survives and some messages are not `"You"`          | exact sender, `sender_source=export`                      |
| `two-sided-sender` | saved by the new extractor, already has `sender`               | exact sender, `sender_source=export`                      |
| `single-sided`     | `from` survives and every message is `"You"`                   | exact outgoing for profiles with a post-switch upload     |
| `no-from`          | the author was dropped (strict allowlist, from 13 August 2026) | inference candidate when uploaded on or after 8 July 2026 |

Exact matching keys a stored row on `Date.parse(sent_date_raw)` plus
`content_raw` across every blob of that account. A key with both senders is
ambiguous and left alone.

Profiles whose rows stay `unknown` keep the single-sided behaviour, which is
correct for exports that never held the match's side.

Reactions and GIF descriptions: new uploads store `message.reactions`
(`emoji`, `count`, `by` mapped to `user` or `match`) and
`message.gif_description`. The script fills reactions from any blob that
holds them, but none of the July and August 2026 blobs do: Tinder added
reactions to exports after mid-August, and later blobs dropped them.

Group chats ("Group Match N") exported between June and early August 2026
carried `message_id`, `conversation_id`, `user_number` (the writing member)
and `meta`. Later exports show group chats in the plain format, so nothing
stores the member yet.

## Inference (needs the owner's approval)

A row is a candidate when no exact source covers it and it appears in a
`no-from` blob uploaded on or after 8 July 2026. With `--classify`, each
candidate conversation goes to Claude Haiku with its ordered messages and
send times, and the model labels every line `user` or `match`. That sends
conversation text to Anthropic, so run it only after the owner approves.

An earlier rule picked candidates from stored counts against usage
(`1.1 x messages_sent + 5`). Tested on the 432 readable blobs where `from`
gives the truth, it caught 264 two-sided exports and flagged 70 of 1,896
single-sided ones, so the date replaced it. The report still carries it as
`usageRuleCandidate` for comparison.

Each inferred profile is checked against `tinder_usage`: on every day both
cover, inferred user rows must not exceed `messages_sent` and inferred match
rows must not exceed `messages_received`. The report gives the share of days
that pass (`usageAgreement`). Apply only profiles with high agreement, or
rerun the batch with a stronger model.

## Recompute

Persist the direction on each message alongside its source. A verified
re-upload supersedes an estimate, including when both agree. Rebuilding
statistics from these rows keeps the correction. A change only to profile
totals will be lost on the next rebuild.

For each profile it changes, the script recomputes every touched match with
`computeTinderMatchDerivedMetrics` and then the profile's `profile_meta`, in
one transaction per profile. Profile-level stats stay on the uploader's side,
so cohort numbers move only where match messages were being counted as the
uploader's.

## Running it

Dry-run (default, read-only, no model calls). Writes a per-profile report with
IDs and counts only to `.migration/message-sender-backfill/`:

```bash
bun --env-file=.env.local src/scripts/backfill/tinder-message-senders.ts --concurrency 8
```

Exact pass. `--confirm-host` must equal the database host:

```bash
bun --env-file=.env.local src/scripts/backfill/tinder-message-senders.ts --apply --confirm-host=<database host>
```

Inferred pass, after approval. Run once without `--apply` to read
`usageAgreement`, then again with it:

```bash
bun --env-file=.env.local src/scripts/backfill/tinder-message-senders.ts --classify
```

## Production order

1. Merge, then apply migrations `0026` to `0030` to production (needs the
   owner's OK, per `docs/ops/database-migrations.md`). New uploads are then
   stored correctly.
2. Dry-run against production and compare with the dev numbers.
3. Exact pass with `--apply`.
4. Inferred pass only after the owner approves sending text to the model.

## Dev dry-run (2026-12-20)

Experiment branch `codex/swipestats-draupnir-20261123` (a production copy
from 2026-11-23 plus later local writes). Read-only, no model calls, about
11 minutes at `--concurrency 8`.

|                                                 | Profiles |                                                     Messages |
| ----------------------------------------------- | -------: | -----------------------------------------------------------: |
| Scanned                                         |   12,356 |                                                              |
| With correctable rows (`unknown` or `inferred`) |   11,541 |                                                  about 14.1M |
| Exact senders from a blob with `from`           |      359 |                                   281,786 user, 92,382 match |
| Rows left `unknown` inside those exact profiles |          |                                                        6,902 |
| Inference candidates (date rule)                |    1,221 | 1,337,508 in 155,548 conversations, about 39.8M input tokens |
| Would have been candidates under the usage rule |      746 |                                                              |
| Reactions restored                              |          |                                                            0 |

Blob kinds: single-sided 10,705, no `from` 1,401, two-sided with `from`
434, unreadable 180, belongs to another account 19. Ambiguous exact matches: 0.

Older `tinder_profile` rows store birth and create dates 1 to 2 hours off
from their own blobs (a legacy timezone shift), so the script matches a blob
to its profile within 3 hours rather than on the exact instant.
