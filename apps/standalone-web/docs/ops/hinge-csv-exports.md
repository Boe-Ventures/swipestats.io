# Hinge CSV exports

## Evidence and scope

An October 2026 user-provided Hinge download contains nested CSV tables, TXT
files describing those tables, and local media. It contains no JSON files.
The archive itself and its personal data are not checked into this repository.
This establishes a format we must support, not that every region/account has
switched. Existing JSON uploads remain available with their existing identity,
ownership, transport, and additive-update behavior.

A December 2026 download from a second account has the same tables plus one
new one, `user_history`. It was read locally to compare formats and timing
patterns; it is not checked in either.

Hinge's [data request guidance](https://help.hinge.co/hc/en-us/articles/360004792234-How-can-I-make-a-Data-Request)
warns that exports exclude other members' personal information. It does not
publish a CSV schema or guarantee complete conversation history. Treat the
supplied files as evidence of observed events, not a full account ledger.

## Source interpretation

| Table                                            | Supported interpretation                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `user`                                           | Sparse field updates ordered by timestamp, not full profile snapshots. Nonempty fields update the profile; blank cells carry no update. `signup_timestamp` supplies identity. Birthday, when present, derives age locally and is discarded. December 2026 exports hold one current row here, stamped at export time, and move the update history to `user_history`. |
| `registration`                                   | Authentication event, not account creation. Its timestamp must not replace signup.                                                                                                                                                                                                                                                                                  |
| `match_likes`                                    | Ordinary likes sent, with a boolean for whether a comment exists. No comment text is retained.                                                                                                                                                                                                                                                                      |
| `match_roses`                                    | Roses sent, separate from ordinary likes.                                                                                                                                                                                                                                                                                                                           |
| `match_skips`                                    | Recorded skips, without claiming they are all rejected incoming likes.                                                                                                                                                                                                                                                                                              |
| `match_blocks`                                   | Blocks, without inferring pre-match rejects or post-match unmatches.                                                                                                                                                                                                                                                                                                |
| `chat_message`                                   | Direction, timestamp, hashed account-scoped conversation identity, character count, and message text. `sent` rows are the uploader's, `received` rows the match's. Exports from about 7 November 2026 hold both; earlier ones only `sent`.                                                                                                                          |
| `chat_voice_note`                                | Direction, timestamp, and hashed conversation identity. Audio bytes and source URLs are discarded.                                                                                                                                                                                                                                                                  |
| `profile_prompt_answers`, `profile_prompt_polls` | Active prompt snapshot. Both tables must be supplied to replace an existing prompt snapshot; a partial selection must not erase the other prompt type.                                                                                                                                                                                                              |
| `user_media`                                     | Active remote Hinge media URLs, subject to existing photo consent and broken-media filtering. Local JPG/WebP/MP4 files are not uploaded.                                                                                                                                                                                                                            |

Both prompt tables and `user_media` also carry inactive rows (removed prompts
and photos) with their timestamps. The parser keeps active rows only, so that
history is not stored. `chat_message` and `chat_voice_note` have a `has_quote`
column; it was `false` in every row of both downloads and is not read.

`user_history` (December 2026 onward) holds one sparse row per profile edit,
with the same columns as `user`: location, distance, age preference, device
and app version changes over time. It is not a recognized table yet, so it is
ignored as a sidecar. Uploads still parse, because `user.csv` keeps the
current values and `signup_timestamp`.

Read CSV with quoted commas, multiline fields, escaped quotes, UTF-8 BOMs,
and CRLF/LF endings. Reject malformed records, missing expected headers,
unsupported directions, contradictory signup values, and pre-signup activity.
Empty provider placeholder rows are ignored; a header-only activity table is
valid. Recognize exact basenames at any ZIP depth. Ignore macOS resource forks,
TXT descriptions, and unknown sidecars. Reject duplicate recognized basenames
within one selection and mixed JSON/CSV selections.

Require `user.csv` plus at least one activity table. The ZIP supplies all
recognized tables automatically; individual files can be added in stages.
Missing tables are distinct from supplied empty tables. Error messages displayed
by the browser do not include provider cells, filenames, or parse snippets.

## What the data cannot establish

There is no match event table, no stored link between a sent like and a
conversation, no incoming-like ledger, and no we-met outcome. Two timing
patterns let some conversations be linked to a like (see "Like to conversation
patterns"), but nothing reads them yet. Message `match_id`
identifies a conversation with exported messages, not all matches. Its first
message timestamp is not a match date. A missing received-message row is not
proof of no reply. Therefore CSV insights display match totals/conversion,
incoming likes, reply rates, time to match, and date outcomes as unavailable.
Do not manufacture matches or feed CSV likes and invented matches into legacy
match-rate calculations or SwipeRank. SwipeRank's current fact builder is
Tinder-only. Hinge CSV events are not inserted into legacy interaction rows or
profile-meta calculations.

## Like to conversation patterns

Observed in two downloads, not implemented. Hinge gives no event IDs, so these
are inferences from timing and text, and an app change can break them.

- **Matching a like you received.** Replying to an incoming like records a
  `match_likes` row with no comment and the uploader's first `chat_message`
  in that conversation. In the December 2026 download the message follows the
  like by under two seconds, and almost every comment-less like starts a
  conversation this way. The October 2026 download shows the same pattern more
  loosely (a gap of about two minutes, still well above chance), so an older
  app version likely recorded the two steps separately. The like timestamp is
  then the match time and the origin is the other person's like.
- **A commented like that was matched.** When someone matches a like sent with
  a comment, that comment appears word for word as the uploader's first
  `chat_message`, timestamped when the match happened. Both downloads show it.
  Text equality links the conversation to the like exactly and gives the time
  to match. Comments are reused, so pick the latest like with the same text
  before the message.
- **Unmatching.** A `match_blocks` row within a couple of minutes after a
  conversation's last message is far more common than chance, so it reads as
  the uploader removing that match. It is not proof: blocks also follow skips.

Conversations matching neither pattern keep an unknown origin; most of them
were opened by the other person. The comment pattern needs the comment text at
parse time; `csv_activity` stores only whether a like had a comment, so stored
uploads can be linked by timing but not by text.

## CSV conversations

Each `chat_message` `match_id` becomes one `match` row with its `message` rows,
so the text and both sides are kept. The match row has no `matchedAt`, `match`
or `like`; `match.hinge_conversation_id` holds the hashed `match_id` and is the
thread's identity across re-uploads. Each message has `sender` (`user` for
sent, `match` for received) and `sender_source = export`, and the match carries
both sides' counts, reply times, `didMatchReply` and `lastMessageFrom`, as for
Tinder. A re-upload pairs threads by that identity and messages by timestamp,
text and sender, so nothing is duplicated.

These rows are kept out of legacy views: profile meta and the insights match
list read only rows where `hinge_conversation_id` is null. Their events are
still counted from `csv_activity`, so no interaction rows are written for them.
CSV uploads before this change kept no text and no raw file, so they cannot be
regenerated; only new uploads gain conversations.

Profile update blanks are ambiguous for explicit clearing versus no change.
The example uses them as sparse omissions. We retain the latest nonempty value
rather than claiming to reconstruct every historical deletion. Provider list
fields may use unquoted bracket notation; JSON string lists are preferred,
with comma-separated bracket lists accepted for the observed profile fields.
The CSV `max_distance` field does not declare its unit, so it is not mapped
to the legacy miles column. The most recent timestamp across recognized tables is an observed-through
bound, not an exact last-login time. Exact birthday is never persisted.

## Persistence and reuploads

The additive `hinge_profile.csv_activity` JSONB column stores a versioned,
allowlisted activity ledger. The server validates it again before persistence.
The existing temporary Blob lease, session binding, profile identity check,
ownership predicate, provider/profile locks, transaction, and post-commit
cleanup cover CSV uploads too. Consent filtering still runs in the browser and
server. Mutation responses return only the resulting `hingeId`, avoiding a
multi-megabyte activity response or exposing internal event identities.

An event identity hashes account, event kind, raw provider timestamp,
conversation ID where present, and content/comment/voice-note URL locally.
Identical occurrences receive increasing suffixes. Union by these identities
preserves maximum observed multiplicity, survives row reordering, and retains
events missing from a narrower subsequent download. This relies on the provider
keeping the spelling and content of an event stable across exports. Changed
provider content may be an additional observation; we cannot prove it is an edit
because the provider supplies no event ID. Cross-account unions retain
account-scoped hashes and move the ledger inside the existing merge transaction.

CSV and older JSON histories remain separate: the old export has no durable
conversation identifiers to join with CSV match IDs, and global likes cannot
be matched to old thread-specific likes reliably. They are never summed.
Earlier JSON insights remain accessible as a separately labeled historical view.

Public insights return daily totals and aggregate conversation statistics.
They omit event identities, conversation hashes, content, and source URLs.
Date filtering applies to activity counts and charts; all-history conversation
and message-length summaries are explicitly labeled. IP/port request logs,
selfie image bytes, consent logs, support/harm reports, consumable purchase records,
conversation starters, friends' takes, and backstory files are not imported.
Purchase prices and currencies require separate entitlement/refund semantics
before any spending total can be claimed.

Two of those skipped files hold signals worth reading without their personal
fields. Request-log timestamps alone show the days the app was open, a truer
active-day count than days with a like or skip; the IP and port columns would
still be dropped. Consent history includes repeated "Paywall Action" rows,
which count how often Hinge showed an upgrade screen.

## Automatic subscription events

`store_subscription_purchases.csv` is optional. Its transaction rows can repeat
subscription dates or revise the end date for the same start. Keep the newest
provider observation per account/start, rather than creating an event for each
transaction. Scheduled end dates may be in the future. Conflicting end dates at
an identical observation timestamp are rejected rather than chosen by row order.

Use the existing `event` table and `SUBSCRIPTION` type, named "Hinge subscription".
The file does not identify Plus versus X. A deterministic account-scoped source prefix in the event ID
makes imports idempotent per owner, including after anonymous account conversion.
A random suffix avoids collisions between owners importing the same source. Newer exports can correct dates while the event still
matches its previously imported baseline. Manual date edits and customized names
are preserved. Narrower/older exports never delete retained events or shorten
newer source evidence. Events remain user-owned across account-history merges.
Deleting an imported event removes it normally; uploading its source history
again can recreate it.

Retain only normalized start/end/observation dates and an opaque source hash in
`csv_activity.subscriptions`. Hinge transport blobs are temporary and are cleaned
after commit, so the original export is not an archive we can regenerate from.
The normalized periods let us rebuild events without storing the original file
or billing details. No additional subscription table or event columns are needed.

The CSV chart uses a numeric UTC time axis so subscription bands can start/end
inside monthly buckets and remain visible when clipped by a selected date range.
Adjacent/overlapping imported renewals share a continuous visual band, while the
underlying life events keep individual period dates. Only signed-in owners fetch
their private events; public profile summaries do not include subscription dates.

## Validation rationale

The new focused tests protect the missing CSV boundary against identifier leaks,
incorrect sparse-profile reconstruction, lost/duplicated reupload activity, and
accepting malformed source data. They use invented fixtures only. This is
consequential privacy/data-loss protection under the repository's test policy.

Validate real exports locally without logging cells or retaining them in test
fixtures. Rehearse the generated additive migration and create/retry/narrower
upload/cross-account transfer in a disposable database. Confirm that CSV events
survive, legacy match/interaction rows are not fabricated, and consent withdrawal
removes media/work information. Shared dev and production migration policies are
unchanged.
