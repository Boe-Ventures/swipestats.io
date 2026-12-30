# Tinder import pipeline

How a Tinder data export gets from the user's ZIP into SwipeStats, and what
happens when the user already has a Tinder profile. Traced on the
`design/ds-v2-dashboard-hero` branch on 2026-12-20. Line numbers drift, so
search for the function names.

## The whole path

```mermaid
flowchart TD
  A[User drops myData.zip or data.json] --> B[TinderDataExtractor]
  B --> C[JSZip finds the one data.json]
  C --> D[extractTinderData]
  D --> E[Full schema check]
  E --> F[isValidTinderJson]
  F --> G[Allowlist copy of the export]
  G --> H[tinderId from birth_date and create_date]
  H --> I[TinderUploadPage]
  I --> J[getUploadContext picks a scenario]
  I --> K[Gender form if Unknown]
  K --> L[Consent: photos and work]
  L --> M[TinderSubmitButton]
  M --> N[filterPayloadByConsent]
  N --> O[Upload JSON to Vercel Blob]
  O --> P{Scenario}
  P -->|new_user or new_profile| Q[createProfile]
  P -->|same_tinderId| R[updateProfile]
  P -->|different_tinderId| S[mergeAccounts]
  Q --> T[createTinderProfile]
  R --> U[additiveUpdateProfile]
  S --> V{Same account after all?}
  V -->|yes| U
  Q -.->|guest reclaim| Z[replaceTinderProfileRevision]
  Z --> X
  V -->|no| W[absorbProfileIntoNew]
  T --> X[Insights page]
  U --> X
  W --> X
```

Everything up to the Blob upload runs in the browser. The raw export never
leaves the device; only the cleaned copy does.

## 1. Browser: reading the file

`src/app/(marketing)/upload/tinder/components/TinderDataExtractor.tsx`

- Takes a `.zip` or a `.json`. For a ZIP it loads the archive with JSZip and
  keeps only `data.json` (`findUniqueTinderDataJsonPath` in
  `src/lib/upload/tinder-zip.ts` rejects a ZIP with zero or several).
- Photos come from the `url` fields in `data.json`, which usually point at
  `images-ssl.gotinder.com`. The files in `your_photos/` are read to make the
  blurred copies in the browser.
- Some exports give a file name such as `10.jpeg` instead of a link. That photo
  is taken from the ZIP by name, and its original goes to the private Blob
  store (`profile.storeOriginalPhoto`). Without the file it is left out.
- Fires `upload_file_processing_started`, then `upload_preview_loaded` (with
  counts, never content) or `upload_file_read_failed`.

## 2. Browser: validating and stripping

`src/lib/upload/extract-tinder-data.ts`

1. `fullTinderDataSchema.safeParse` (`src/lib/interfaces/TinderDataJSON.schema.ts`).
   Strict on what insights need, `passthrough` on everything else. Notable rules:
   - `gender`, `gender_filter`, `interested_in` must be one of `M`, `F`, `Other`,
     `More`, `Unknown`.
   - Usage keys must be `YYYY-MM-DD` or ISO timestamps, no duplicate days, not
     far in the future; likes plus passes must fit a Postgres integer.
   - `age_filter_max = 1000` is allowed (Tinder's "no limit").
   - `create_date` must not precede `birth_date`; `active_time` must not
     precede `create_date`.
   - `match_id` must be unique; `to` must be an integer.
2. `isValidTinderJson` adds the remaining checks: `Usage.app_opens` not empty,
   `User` present, a parseable `birth_date`. If `create_date` is missing it is
   inferred from the earliest app-open day and flagged `create_date_inferred`.
3. `createAnonymizedTinderData` builds the fields we use from an **allowlist**.
   `withExtras` (`src/lib/upload/saved-extras.ts`) then keeps every other field
   under `extra`, next to its neighbours, so a file can be read again later. It
   leaves out fields named like contact details, IDs, logins, places, photos or
   work, and masks emails, phone numbers, links and IPs inside kept text. The
   database does not read `extra`. The names (never values) of these fields are
   sent as `unreadFields` on `upload_preview_loaded`, which is where to look for
   new export fields.
   An odd value in a minor field is left out of the import and kept in `extra`;
   it no longer rejects the upload. What the import uses:

| Section        | Kept                                                                                                                                                                                                                                                       | Dropped                                                                           |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `Usage`        | `app_opens`, `swipes_likes`, `swipes_passes`, `superlikes`, `matches`, `messages_sent`, `messages_received`                                                                                                                                                | `advertising_id`, `idfa`                                                          |
| `User`         | birth and create date, gender fields, age filters, bio, city name and region, education, jobs, schools, interests, orientation, descriptors, Instagram and Spotify as booleans, country                                                                    | name, email, phone, IP, GPS positions, travel locations, auth IDs, username       |
| `Messages`     | `match_id`, and for every message from either side: `to`, `sender` (`user` when `from` is `"You"`, otherwise `match`), `message`, `sent_date`, `type`, `fixed_height`, `gif_description`, `reactions` (`emoji`, `count`, `by` mapped to `user` or `match`) | **`from`** (the "Match N" author label; it always equals the thread's `match_id`) |
| `Photos`       | `type`, `url`, `prompt_text`                                                                                                                                                                                                                               | photo IDs, filenames, timestamps, verification flags                              |
| Other sections | none, but `extra` keeps for example `Purchases` and `Campaigns`                                                                                                                                                                                            | `Spotify`, `SocialGraph`, `StudentVerifications`, `ShareMyDate`, `ReportContent`  |

4. `deriveTinderProfileIdFromExport` (`src/lib/upload/tinder-profile-id.ts`):
   `tinderId = sha256("<birth_date>-<create_date>")` on the raw strings. The
   server recomputes it from the uploaded blob and rejects a mismatch, so a
   request cannot claim someone else's profile ID.

## 3. Browser: the upload page

`src/app/(marketing)/upload/tinder/TinderUploadPage.tsx`

- Calls `profile.getUploadContext` with `tinderId`, `birthDate`, `createDate`.
- If any of the three gender fields is `Unknown`, `TinderEnhancement` shows a
  required gender form. Recent exports send `Unknown`, so this is the normal
  path now. Submit stays disabled until it is filled in.
- `TinderConsentForm`: photos and work, both on by default. Education is
  always kept.
- Blocks submit when the context says `identityMismatch` (different birth
  date) or when a cross-account file ends before the saved profile does
  (`isBackwardMerge`).

### How the scenario is picked

`getUploadContext` in `src/server/domains/profile/router.ts`

```mermaid
flowchart TD
  A[getUploadContext] --> B{Signed-in session?}
  B -->|no| C[new_user]
  B -->|yes| D{Session owns a Tinder profile?}
  D -->|no| E[new_profile]
  D -->|yes| F{Same birth day and exact create instant?}
  F -->|yes| G[same_tinderId]
  F -->|no| H[different_tinderId]
```

Guest sessions count as signed in (Better Auth's anonymous plugin), so a
guest with an earlier upload also lands in `same_tinderId` or
`different_tinderId`.

## 4. Browser to Blob

`src/app/(marketing)/upload/tinder/components/TinderSubmitButton.tsx`

1. Creates an anonymous session if there is none.
2. `filterPayloadByConsent` empties `Photos` and/or removes `jobs`.
3. Uploads the JSON with `@vercel/blob/client` to
   `transientDataBlobPath("tinder", tinderId, uploadId)` through
   `/api/blob/client-upload`. The same blob is reused on retry if the payload
   is byte-identical.
4. Calls `createProfile`, `updateProfile` or `mergeAccounts` with
   `{ tinderId, uploadId, blobUrl, timezone, country, consentPhotos, consentWork }`.

## 5. Server: shared steps

Every server path does these first:

- `prepareTinderTransientUpload` binds the blob to this user and session and
  returns early if the same upload already committed (idempotent retries).
- `loadVerifiedAnonymizedTinderData` (`validation.service.ts`) fetches the
  blob, parses it with the strict anonymized schema, checks it matches the
  consent flags, and recomputes the `tinderId`.
- `resolveTinderUploadTarget` decides whether the export is the same account
  as the profile the user already owns.
- Everything that writes runs in one transaction, under
  `lockTinderProviderMutationsInTx` and `lockTinderProfileUploadInTx`.
- The blob URL is stored in `original_anonymized_file`, and
  `cleanupCommittedTransientUpload` keeps any blob that has one. So **every
  accepted export stays in Blob storage** and can be reprocessed.

### What gets built from the export

| Builder                        | File                           | Produces                                                                                                                                                                                                              |
| ------------------------------ | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `transformTinderJsonToProfile` | `profile/transform.service.ts` | the `tinder_profile` row: dates, ages, gender enums, bio decoded from HTML entities, city, region, country, job, school, descriptors                                                                                  |
| `createUsageRecords`           | `profile/usage.service.ts`     | one `tinder_usage` row per day present in any usage map, with derived rates. Days Tinder omits are not filled with zeros                                                                                              |
| `createMessagesAndMatches`     | `profile/messages.service.ts`  | `match` rows (reversed provider order) with per-side counts, reply times and last sender, and `message` rows (sorted by time, content decoded from HTML entities, `sender`, `sender_source = export` and `reactions`) |
| `transformTinderPhotosToMedia` | `profile/profile.service.ts`   | `media` rows that point at the Tinder CDN URLs                                                                                                                                                                        |
| `computeProfileMeta`           | `profile/meta.service.ts`      | the precomputed `profile_meta` row the insights pages read                                                                                                                                                            |

`firstDayOnApp` and `lastDayOnApp` come from the earliest and latest day in
any usage map, not from `create_date`.

## 6. Server: the three write paths

### New profile: `createTinderProfile`

Inserts the archive row, profile, media, usage, matches, messages and
`profile_meta`, then marks the transient upload committed.

### Same account: `additiveUpdateProfile`

Used by `updateProfile`, and by `mergeAccounts` when the "different" account
turns out to be the same one. It adds to the saved history and never deletes
it, because a newer Tinder export can cover a shorter window than an earlier
one.

```mermaid
sequenceDiagram
  participant R as updateProfile
  participant S as additiveUpdateProfile
  participant DB as Postgres
  R->>S: verified export
  S->>DB: check owner, birth day, create instant
  S->>DB: update tinder_profile fields from this export
  S->>DB: add new photo URLs, keep the old ones
  S->>DB: upsert usage for the days in this export
  S->>DB: reset first and last day from all usage rows
  S->>DB: add new conversations and messages
  S->>DB: recompute profile_meta, add archive row
  Note over S,DB: days, matches and messages missing from the file stay
```

- **Usage:** a day in the export replaces that saved day, metric by metric;
  a metric the export omits keeps its saved value; saved days the export does
  not contain are left alone.
- **Conversations:** Tinder's `"Match N"` labels are renumbered between
  exports and reused across years, so they are not identity.
  `reconcileTinderMatches` assigns an exported conversation to the saved
  match that already holds the most of its messages. A conversation with no
  messages falls back to an empty saved match with the same label. Anything
  else becomes a new match.
- **Messages:** a message is its timestamp plus raw text (Tinder re-types
  messages between exports, so type and GIF fields are not part of it).
  Repeats are kept as many times as they occur. Uploading the same file twice
  adds nothing.
- **Photos:** new URLs are added; withdrawing photo consent removes them all.
- **Originals:** on by default. With them off, the blurred copies are stored
  first (`profile.storeBlurredPhoto`) and the uploaded JSON points at those
  files, so the Tinder links never reach the server. Saved originals of the
  profile are removed. Photos without a file in the ZIP are left out.

`replaceTinderProfileRevision` (delete everything, rebuild from one export)
is now only used to reclaim a guest's profile into a registered account and
by the admin reprocess route.

### Different account: `absorbProfileIntoNew`

Used by `mergeAccounts` when birth day matches but the create instant does not.

```mermaid
flowchart TD
  A[absorbProfileIntoNew] --> B{Owner, birth day, real create date?}
  B -->|no| X[Reject]
  B -->|yes| C{Old last day before new first day?}
  C -->|no| Y[Reject: date ranges overlap]
  C -->|yes| D[Unlink old profile from user]
  D --> E[Insert new profile with combined range]
  E --> F[Move usage, matches, messages to new ID]
  F --> G[Prefix old match IDs with legacy and old ID]
  G --> H[Move or replace media]
  H --> I[Move purchases, revisions, AI outputs, schools, jobs]
  I --> J[Delete old profile and its SwipeRank rows]
  J --> K[Insert new usage, matches, messages, photos]
  K --> L[Recompute profile_meta]
```

The guards matter:

- The router blocks a file whose last day is before the saved profile's last
  day ("older account").
- The service blocks any overlap: the old account's last day must be before
  the new account's first day. Two accounts used in the same period cannot be
  merged by upload.
- A target profile with the new ID must not already exist.

### Admin tools

- `POST /api/admin/reprocess-from-blob` reruns `createTinderProfile` or
  `replaceTinderProfileRevision` on one stored blob.
- `POST /api/admin/merge-profiles?oldTinderId=&newTinderId=` merges two
  existing profiles without a new upload.

Both take the admin token or a verified admin session. Neither rebuilds a
profile from several archived exports at once.

## 7. Known gaps (as of 2026-12-20)

1. **Received messages were stored as sent.** Older exports held only the
   uploader's messages. The December 2026 export also holds messages the
   matches sent, marked by `from` (`"You"` or `"Match N"`). The allowlist
   dropped `from`, so every message was stored as the uploader's:
   `lastMessageFrom` was always `USER`, and the "response time" and
   conversation metrics mixed both sides.

   **Fixed 2026-12-20:** extraction keeps every message and records
   `sender` (`user` or `match`). `message.sender` and `message.sender_source`
   store it; rows saved earlier are `unknown` and keep the old single-sided
   treatment. Match metrics use the sender for per-side counts, whether the
   match replied, reply times on both sides, the last sender and the
   message balance. Profile-level stats still count the uploader's side so
   cohorts stay comparable. A re-upload corrects `unknown` and `inferred`
   senders in place. Research text excludes rows the match wrote until the
   owner decides otherwise. Profiles uploaded before the fix need the
   backfill in `docs/ops/message-sender-backfill.md`.

2. **A same-account re-upload can shrink history.** Tinder's newer export
   can cover a shorter window than an earlier one. `replaceTinderProfileRevision`
   then deleted the older days, matches and messages from insights.
   **Fixed 2026-12-20:** same-account uploads use `additiveUpdateProfile`.
3. **Tinder prompts are saved but not used.** They are in `User.extra.prompts`,
   so Profile Compare cannot prefill them from an upload yet.
4. **The ZIP's photo files are ignored.** Media rows hotlink Tinder CDN URLs,
   which break when the user changes photos.
5. **Sparse usage days.** New exports omit inactive days. Usage rows are
   stored per real day only, which the charts handle, but per-day averages
   over `daysInProfilePeriod` and "days on app" counts read differently from
   older, zero-filled exports.
6. **Match IDs repeat across eras.** `match_id` is an account-local
   `"Match N"` label. Saved profiles built from several exports can hold the
   same label more than once, so it must never be used as a join key between
   exports. **Fixed 2026-12-20:** the additive path matches conversations by
   their messages instead.
