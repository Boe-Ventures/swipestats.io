# Moving senders and redacted text to production

The best-100 redaction and the sender guesses were made on a copy of
production. `privacy:move-results` carries them over, so nothing has to be run
through a model again.

It moves, per chat: each message's `sender`, `sender_source` and
`content_sanitized`, and the chat's `text_redaction` receipt. When senders
change it also recalculates that profile's chat and profile statistics.

## When

After the release: migration `0026_release_ds_v2` must be applied to production
and the new code must be live. The site stays up, and nothing in the release waits for it.
Writing to production needs the owner's approval.

## Steps

Keep the files private. They hold message text.

The test copy needs no migration. It stopped at the release's old `0038`, and
the squashed files fail there, so do not run `db:migrate` on it. The export only
reads columns it already has: IDs, text, order, dates, type, senders and
receipts.

```bash
# 1. Read the test copy.
MOVE_RESULTS_DATABASE_URL=<test copy> bun run privacy:move-results export \
  --cohort <best-100 cohort.json> --file temp/move/results.jsonl

# 2. Count what would change in production. Writes nothing.
MOVE_RESULTS_DATABASE_URL=<production> bun run privacy:move-results apply \
  --file temp/move/results.jsonl

# 3. Write.
MOVE_RESULTS_DATABASE_URL=<production> bun run privacy:move-results apply \
  --file temp/move/results.jsonl \
  --write --undo temp/move/undo.jsonl --confirm-host=<production host>
```

Undo by applying the undo file the same way, with a new `--undo` path.

## What it leaves alone

A chat is changed only if its owner, messages, text and order are the same as
in the test copy. The output counts every chat:

| Count                  | Meaning                                                         |
| ---------------------- | --------------------------------------------------------------- |
| `moved`                | changed, or would be without `--write`                          |
| `already`              | already has these values, so a second run does nothing          |
| `missing`              | no longer in the database                                       |
| `chat-changed`         | messages differ, for example after a new upload                 |
| `exact-sender-differs` | an upload has since given an exact sender that differs          |
| `newer-redaction`      | redacted again since the copy                                   |
| `changed-since-move`   | undo only: someone changed the chat after the move, so it stays |

Each profile is one transaction, and its undo line is saved before the first
write. A stopped run can simply be started again, with a new `--undo` path.
Undo restores the senders, text and receipts exactly and recalculates the
statistics from them. Recalculating clears that profile's real chats estimate,
as a new upload does, and the owner can run it again.
