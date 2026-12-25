# Research delivery boundaries

Purchased files use selected research tables and a short set of profile-field exclusions in `src/lib/research/dataset-contract.ts`. Research columns flow through as the schema evolves, preserving the research fields. Review new columns on these tables for suitability in research exports.

| Product     | Cohort                    | Current contents                                                  |
| ----------- | ------------------------- | ----------------------------------------------------------------- |
| Free sample | Fixed public demo profile | Profile, metrics, usage and match count                           |
| Starter     | 10 mixed profiles         | Same purchased-file contract                                      |
| Standard    | 1,000 mixed profiles      | Same purchased-file contract                                      |
| Fresh       | 1,000 recent profiles     | Same purchased-file contract                                      |
| Premium     | 3,000 recent profiles     | Same purchased-file contract                                      |
| Academic    | Agreed study cohort       | Reviewed export or fixed research database; messages where agreed |

## Data contract

Paid and manual research selection excludes synthetic profiles (`computed = true`). The public sample deliberately selects named demo profiles. Regular exports pick from Tinder, Hinge and Raya profiles together (`src/server/services/research/dataset-profiles.ts`). Each app profile is one line with its `provider`, so a person who uploaded two apps is two lines that cannot be linked. A line holds the profile, aggregate metrics, daily usage and match counts. Raya has no stored metrics, so its `meta` is null. They do not query account, session, verification or payment tables. Research fields include age, interests, geography, job title and education level. The profile excludes `userId`, `computed`, `llmAnalyzedAt`, `bio`, `bioOriginal`, `birthDate`, employer, school, home town, photo links, Hinge's CSV events and the raw job and school lists. A job title that repeats the employer is blanked. Daily rows leave out `userAgeThisDay`, because it changes on the birthday, and Raya's exact like times. `conversationCount` is the number of chats on record; for Raya it is days with messages, because its export does not say who a message went to. The profile ID fields (`tinderId`, `hingeId`, `rayaId` and their `…ProfileId` columns) hold a private record ID, an HMAC of the stored profile ID keyed with `RESEARCH_ID_SECRET` (or `BETTER_AUTH_SECRET` when unset). The same person keeps the same ID across new files while the key stays the same. Files generated before December 2026 used the stored profile IDs, so they do not line up with newer files, and included the bio, birth date, employer and school fields. Version and database creation/update timestamps are included; these timestamps describe the SwipeStats record, not Tinder account creation. Original bio text remains available to the separate manual redaction workflow. Joined metrics and usage must belong to the selected profile. Version 1.1 added Hinge, Raya, `provider` and `conversationCount`; 1.0 files are Tinder only.

Existing purchased artifacts are immutable in content: changing storage must preserve their bytes, cohort, IDs and dates. Regular files contain message counts. Message-level academic deliveries follow the agreed field manifest. Field selection alone does not establish that text has been redacted or that a dataset is anonymous.

## Access and fulfillment

Export inventory requires a verified admin and returns no customer emails, license keys or source URLs. Existing status lookups use the stored license key as a bearer credential and check local expiry. They read the database without calling Lemon Squeezy. Creating a missing export, retrying generation and downloading validate the license with the provider for the configured store, dataset variant and live/test environment. A revoked license may still read its local status summary; generation retries and downloads reject it. Provider failures remain errors so webhook delivery can retry; they are not acknowledged as non-dataset orders.

Post-payment redirects prefill the license using a URL fragment. The receipt button uses the plain `/research/download` URL because Lemon Squeezy rejects the license-key fragment in `receipt_link_url`, although it accepts it in `redirect_url`. Customers following the receipt button paste the license key from their receipt. Do not move the credential into a query string to satisfy the provider. Client instrumentation removes license fragments before analytics initialization; old query-string receipts remain supported and are scrubbed too. Lookup and downloads use POST bodies. The download server streams bytes with `private, no-store` headers, preserving legacy JSON and compressed JSONL formats. A reusable native POST target waits for a response acknowledgement before allowing another request. The page reports download initiation; the browser reports transfer progress. Status refreshes preserve the visible export and remain scoped to its license. While the page is open, it polls every three seconds during PENDING or GENERATING and stops on completion or error. File-transfer progress does not trigger polling. Generation and download reservations use conditional database updates.

## Storage plan

This PR keeps the existing public Blob store and server-side streaming download route. The route validates entitlement before reading the file and does not return its storage URL. Anyone who already has a public source URL can still read that object directly.

Private storage configuration, migration tooling and source retirement are deferred to the broader [private Blob rollout plan](private-tinder-export-blob-handoff.md). This PR adds no private-store environment variable or migration command.

## Manual export and anonymization

`src/scripts/research/experiments/private-export.ts` writes private research input to ignored `temp/research/raw/` when run from the web app.
Its mode-0600 files can contain raw messages. Keep them out of Git and delivery.
The previous file-based anonymizer has been retired. Use the
[receipt-checked research export](research-message-dataset.md) for agreed
outgoing messages and review the finished artifact before sharing it.
Message review covers the outgoing message field only. Review other fields,
including bios, separately.

The public sample uses a private record ID and leaves out the same fields as purchased files. Its generator uses the same purchased-file profile exclusions. The separate marketing showcase at `/demo-profile.json` is outside the purchased export path. It holds only the fields listed in `src/lib/demo-profile.ts`.

## Academic database procedure

Use an isolated dated snapshot with a SQL-created research login, no role memberships or role/database creation privileges, and SELECT only on agreed research views. Keep account, session, verification, payment and fulfillment records inaccessible. Test actual reads as the research role, plus write and role-escalation permissions. Preserve the agreed fields and messages. Prefer explicit columns; Postgres expands `SELECT *` when a view is created, so an existing view does not automatically gain new base-table columns.

## Verification

Run `bun test src/lib/research` and the repository gate `bun check`. Tests cover the data contract, product entitlement, admin authorization, status/retry/download checks, public storage URL validation, receipt handling, webhook provider failure and manual pipeline compatibility. Live delivery still needs browser verification; the private storage plan has its own acceptance checks.

### Checkout integration checks

The dataset service suite protects the receipt/redirect distinction for every tier and checks that provider failures produce useful diagnostics without logging customer email, license keys, raw provider errors or checkout payloads. These mocked tests do not prove that the provider still accepts the request.

After checkout integration changes, run an authorized unpaid smoke check from `/research` for Starter and Standard. Confirm each request returns a checkout URL and the hosted checkout shows the intended product, quantity and price. Do not enter customer email or payment information, complete a purchase, or share the temporary checkout URLs. Created checkout links expire after 30 minutes. Verify paid fulfillment separately with an authorized test-mode purchase when that flow changes.

Provider failures emit `Dataset checkout creation failed` with the attempt ID, tier, variant, HTTP status and allowlisted invalid field names. Inspect that application log event when diagnosing failures. The tRPC streaming transport can return HTTP 200 even when a procedure fails, so HTTP status monitoring alone is insufficient. This logging is not an alert subscription or an automated provider smoke check.

The rejected receipt-link form was introduced in [PR #67](https://github.com/Boe-Ventures/swipestats.io/pull/67), which moved both URLs from query strings to fragments to protect license credentials. Local tests covered license handling but not the provider's different URL validation rules. This identifies the code change, not the date the production outage began or whether provider validation changed later.
