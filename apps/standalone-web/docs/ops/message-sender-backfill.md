# Tinder message sender backfill

Late-2026 Tinder exports hold both sides of each conversation. Before
migration `0026_message_sender`, extraction dropped `from`, so profiles saved
from those exports store the match's messages as if the uploader wrote them.
New uploads now record `message.sender`. This backfill fixes the saved rows.

Script: `src/scripts/backfill/tinder-message-senders.ts`.

## What counts as fixable

Every saved row starts as `sender = unknown`. The script looks only at rows
that are `unknown` or `inferred`, and leaves rows a newer upload already set
from its export.

Each archived blob (`original_anonymized_file.blob_url`) is read and sorted:

| Blob kind          | Meaning                                                | Action                                 |
| ------------------ | ------------------------------------------------------ | -------------------------------------- |
| `two-sided-from`   | raw `from` survives and some messages are not `"You"`  | exact sender, `sender_source=export`   |
| `two-sided-sender` | saved by the new extractor, already has `sender`       | exact sender, `sender_source=export`   |
| `single-sided`     | `from` survives and every message is `"You"`           | nothing: the export never held replies |
| `no-from`          | the author was dropped (strict allowlist, autumn 2026) | inference candidate, see below         |

Check each blob: a date cutoff is not reliable.

Exact matching keys a stored row on `Date.parse(sent_date_raw)` plus
`content_raw` across every blob of that account. A key with both senders is
ambiguous and left alone.

Profiles whose rows stay `unknown` keep the single-sided behaviour, which is
correct for exports that never held the match's side.

## Inference (needs the owner's approval)

A profile without an exact source is a candidate when its stored rows, on the
days Tinder's usage also covers, reach `1.1 x messages_sent + 5`. On the dev
dry-run single-sided profiles sat at 1.02x to 1.04x and two-sided ones at
1.17x and up. With `--classify`, each candidate conversation with at least two
messages goes to Claude Haiku, which labels every line `user` or `match`.
That sends conversation text to Anthropic, so run it only after the owner
approves.

Each inferred profile is checked against `tinder_usage`: on every day both
cover, inferred user rows must not exceed `messages_sent` and inferred match
rows must not exceed `messages_received`. The report gives the share of days
that pass (`usageAgreement`). Apply only profiles with high agreement, or
rerun the batch with a stronger model.

## Recompute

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

1. Merge, then apply migrations `0026` and `0027` to production (needs the
   owner's OK, per `docs/ops/database-migrations.md`). New uploads are then
   stored correctly.
2. Dry-run against production and compare with the dev numbers.
3. Exact pass with `--apply`.
4. Inferred pass only after the owner approves sending text to the model.

## Dev dry-run (2026-12-20)

Experiment branch `codex/swipestats-draupnir-20261123` (a production copy
from 2026-11-23 plus later local writes). Read-only, no model calls, about
11 minutes at `--concurrency 8`.

|                                                                       | Profiles |                                                  Messages |
| --------------------------------------------------------------------- | -------: | --------------------------------------------------------: |
| Scanned                                                               |   12,356 |                                                           |
| With correctable rows (`unknown` or `inferred`)                       |   11,541 |                                               about 14.1M |
| Exact senders from a blob with `from`                                 |      359 |                                281,786 user, 92,382 match |
| Rows left `unknown` inside those exact profiles                       |          |                                                     6,902 |
| Inference candidates (blob has no `from`, stored counts exceed usage) |      747 | 799,061 in 55,185 conversations, about 20.6M input tokens |

Blob kinds: single-sided 10,704, no `from` 1,401, two-sided with `from`
434, unreadable 181, belongs to another account 19. Ambiguous exact matches: 0.

Older `tinder_profile` rows store birth and create dates 1 to 2 hours off
from their own blobs (a legacy timezone shift), so the script matches a blob
to its profile within 3 hours rather than on the exact instant.
