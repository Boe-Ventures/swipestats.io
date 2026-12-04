# Meta conversion loop and campaign attribution

The loop is Bifrost campaign creation, real Meta delivery, SwipeStats funnel
activity, and server-confirmed conversions back to Meta through Zernio.
Bifrost does not need to receive conversion events. An agent can reconcile
Bifrost's authored campaign/creative mappings, Meta/Zernio delivery results,
and SwipeStats database facts directly. Amplitude is an analytical mirror.

## Implemented path

1. Bifrost sends readable UTMs plus stable Meta campaign, ad-set and ad IDs in
   `utm_id`, `adset_id` and `ad_id`. Resolve these against Bifrost's existing
   `platform_campaign`/`platform_ad` records within the correct brand/platform.
2. After analytics consent, the browser retains the last tagged external
   landing within 30 days. Internal SwipeStats UTMs and direct returns do not
   replace it. The snapshot contains only source, medium, campaign/content,
   stable IDs and the original landing time.
3. Advertising is a separate opt-in. Consent version 2 explains Meta/Zernio
   conversion sharing; old decisions require renewal. Only then do we retain
   `fbc` from an actual `fbclid` or existing `_fbc`, and optional existing `_fbp`.
   We do not load a pixel, mint an `_fbp`, or install Zernio's automatic site tag.
   GPC blocks both attribution categories in this path.
4. Canonical Tinder and Hinge create-profile routes record `UploadCompleted`
   after the server confirms the upload, with one ID per upload attempt.
   Their committed retry can recover the queue record without duplicating it.
   Subsequent update/merge endpoints are outside this acquisition funnel.
   Hinge's create route can also absorb an existing profile; these are completed
   imports, not unique new-user counts. Export-guide intent is not completion.
5. `billing_checkout` freezes acquisition, advertising context and analytics
   consent under the checkout attempt. Once LemonSqueezy returns a checkout
   URL, record `InitiateCheckout`. Provider custom data carries only the attempt
   reference and existing user/product/surface metadata.
6. Signed paid `order_created` notifications create one `billing_payment`,
   keyed by provider, test/live mode and order ID. Use the provider's actual
   cents and currency, including discounts and tax. In the same transaction,
   enqueue a positive-value `Purchase` and grant Lifetime access where relevant.
   Subscription activation and success-page reloads do not create purchases.
7. The `campaign_conversion` row stores the consented snapshot and delivery
   state. An immediate attempt plus a bounded cron retries delivery. Every
   attempt retains the event ID and event timestamp. Identical request bodies
   reuse an idempotency key. A definite synchronous destination rejection
   advances a stored request revision to avoid replaying a cached failure;
   timeouts and unconfirmed outcomes retain the request key. Consent/ownership
   changes may also change that request
   key while the event ID continues to deduplicate the conversion.
   Row locks prevent concurrent local sends. The explicit destination override
   sends only to the configured Meta account/pixel, never all profile destinations.
   A read verifies the connected account belongs to the configured profile and
   is active on Meta before sending any conversion data.
8. For live events, Zernio's async API stores the event and queues destination
   delivery. `accepted_at` means handed to Zernio, not accepted or attributed by
   Meta. Query Zernio's event/delivery API to establish those later states.
   Test events use sync mode and require one accepted event from the exact
   configured Meta destination. HTTP 200 alone is not success.
9. Existing server upload and payment analytics events receive the frozen
   `acquisition` property only with current analytics consent. Amplitude and
   PostHog retain their existing event names. The payment ID remains Amplitude's
   insert ID and a deterministic PostHog UUID. Click IDs and advertising context
   never enter these analytics event properties.

Meta receives the generic event name, stable event ID/time, a fixed public
source URL, user agent, pseudonymous app identifier and consented Meta click
identifiers. Purchases also include actual amount/currency. No dating-profile
IDs, messages, matches, demographics, photos, profile metrics, raw URLs, email
addresses or phone numbers are sent by this integration. Both advertising and
analytics may be independently enabled. Missing click identifiers mean no Meta
send; missing acquisition means unattributed rather than a blocked purchase.

## Consent, identity and retention

Request snapshots require the current explicit consent version. GPC and saved
server denials override them. Anonymous sessions retain local-only consent;
the allowed snapshot is submitted with the authenticated upload/checkout.
Guest signup transfers checkout, payment and conversion ownership before guest
deletion. Provider metadata may still name the old guest, so saved checkout
ownership is authoritative. Before sending, the worker rechecks current durable
advertising denial and snapshot validity.

Withdrawal records per-category server timestamps, including for guests. Queue
and checkout writes serialize on the account row and discard decisions older
than those timestamps, so delayed requests cannot restore withdrawn context.
Guest transfer preserves these withdrawal markers. A later explicit decision
can opt in again. Withdrawal removes the respective acquisition/advertising context from saved
checkouts and conversion rows, including pending delivery. Already transmitted
provider events cannot be unsent by clearing local context. Account deletion
cascades conversion/context rows and nulls financial-record owner pointers.
Advertising identifiers expire after 30 days; pending events older than six days
are not sent with a rewritten timestamp. Financial records remain available
without those identifiers. The expiry is an eligibility bound, not a background
purge of all historical sent snapshots; withdrawal/account deletion erase them.

Refunds update cumulative refunded cents without reducing a later refund on
replay. Partial refunds retain Lifetime access, including when first observed
before the original paid-order webhook. Full refunds revoke that purchase's
access unless another recorded unrefunded Lifetime payment remains. Refunds do
not emit a second Purchase or retract an already delivered Meta Purchase.
Refund-first orders are recorded without emitting the original payment event.

## Agent reconciliation, no Bifrost relay required

Keep three results distinct: app-confirmed business facts, delivery to the ad
platform, and the ad platform's attributed conversions. Attribution is not a
claim of incremental lift. Read initial paid orders from the payment ledger:

```sql
SELECT c.acquisition ->> 'campaignId' AS meta_campaign_id,
       c.acquisition ->> 'adId' AS meta_ad_id,
       p.currency, count(*) AS paid_orders,
       sum(p.amount) AS gross_paid_cents,
       sum(p.refunded_amount) AS refunded_cents,
       sum(p.amount - p.refunded_amount) AS net_paid_cents
FROM billing_payment p
LEFT JOIN billing_checkout c ON c.id = p.checkout_attempt_id
WHERE NOT p.test_mode AND p.amount > 0
GROUP BY 1, 2, 3;
```

Inspect the funnel and delivery backlog independently:

```sql
SELECT event_name, acquisition ->> 'campaignId' AS meta_campaign_id,
       count(*) AS confirmed_events,
       count(*) FILTER (WHERE accepted_at IS NOT NULL) AS handed_to_zernio,
       count(*) FILTER (WHERE advertising IS NOT NULL AND accepted_at IS NULL)
         AS pending_delivery
FROM campaign_conversion
WHERE NOT test_mode
GROUP BY 1, 2;
```

For one conversion, read `GET /v1/events/{eventId}` with the configured profile
through Zernio. Inspect each destination's sent/retrying/failed state, then read
Meta campaign metrics separately. Zernio test-code events are not stored, so
use the synchronous receipt and Meta Test Events for those. Do not add uploads,
checkout events, Amplitude events or Meta-attributed conversions to paid orders.
Compare currencies separately, and use `capturedAt` for delayed click cohorts.

## Amplitude and future Homi use

Amplitude's [Marketing Analytics view](https://amplitude.com/docs/analytics/ootb-marketing-analytics)
provides channel/campaign traffic, engagement, funnels and connected-network ad
performance. CAC/ROAS matching requires consistent UTMs. Custom Marketing
Analytics views require Growth or Enterprise; the current workspace plan and
integrations have not been verified or changed.

An exact comparison groups the frozen `acquisition` properties on our existing
conversion events. Separate [Data Tables attribution models](https://amplitude.com/docs/analytics/charts/data-tables/data-tables-attribute-credit)
can explore other lookbacks and channels. Amplitude's last non-direct touch is
not identical to our last tagged external landing. Participation may credit
several channels for one event. Analytics delivery remains best effort and can
be lost after a database commit; the ledger remains the source for money.

Homi can reuse the consent/context shape and Zernio event contract, with its
own chosen activation and payment events and its own destination configuration.
Its existing signup/collection context describes entry pages, not this full
campaign chain. No Homi implementation or cross-app reporting endpoint is added.
If an internal consumer later needs events, a small authenticated service
endpoint can be added then. Neither an Amplitude webhook relay nor a new event
warehouse is required for this loop.

## Setup and release gate

Delivery defaults to `ZERNIO_CONVERSIONS_MODE=off`. No shared environment values,
provider configuration, ad delivery or shared database were changed by this PR.

1. Apply migrations `0026_attribution_payments.sql` and `0027_meta_conversions.sql`
   through the normal migration workflow before releasing this application.
2. Read the intended SwipeStats Zernio profile, connected Meta account and pixel
   from provider inventory. Verify brand ownership, account platform, pixel
   access and campaign optimization target. The Dec 4 read through Bifrost
   reported that SwipeStats was not connected to its Zernio profile.
3. Set server-only `ZERNIO_API_KEY`, `ZERNIO_PROFILE_ID`,
   `ZERNIO_META_ACCOUNT_ID` (Zernio connection ID, not `act_...`), and
   `ZERNIO_META_PIXEL_ID`. Use a credential scoped to the intended profile where
   supported. No API key belongs in browser code.
4. For a preview/local release check, use mode `test` and
   `ZERNIO_META_TEST_CODE` from that pixel's Test Events. Only test-mode app
   records can send in this mode. The explicit one-destination override prevents
   test traffic reaching other networks without a test mode.
5. Verify `CRON_SECRET` and the existing authenticated cron mechanism. The
   conversion worker runs every ten minutes, handles at most ten rows per call,
   and backs off failed requests. Monitor `last_error` and pending ages.
6. Only after release authorization and successful test-event verification,
   use mode `live` on production. Live delivery requires the production Vercel
   environment and live payment/funnel rows. Test records never enter that path.

Zernio's Ads add-on and usable Meta destination are required. No provider
resource is auto-created. No live macro expansion, browser journey, checkout,
Meta event acceptance/matching, optimization configuration or live Amplitude
chart is proven by local tests.

## Verification

`bun run test:attribution:postgres` creates disposable loopback PostgreSQL,
applies the real migrations, and exercises checkout and signed webhook routes
with fictional billing and Zernio responses. It checks consent versions, GPC,
independent advertising consent, direct returns, guest transfer, concurrent
webhooks, actual discounted EUR money, one explicit destination, failed sends,
stable retries, Amplitude properties, refund ordering, withdrawal, cron auth and
account deletion. Upload conversion recording is invoked as a server helper in
this fixture; a full browser/upload/provider journey remains a release check.

Before enabling live delivery: follow a tagged Meta test link, explicitly grant
advertising/analytics consent, return directly after a delay, upload fictional
data and complete a test-mode purchase. Confirm one upload, checkout and Purchase
in Meta Test Events with the same IDs as the database. Replay the signed payment
webhook and reload the success page; the payment count and value must not grow.
Repeat with advertising denied and with GPC: the app must still work and no Meta
request should occur. Compare the consented Amplitude conversion properties.

Initial orders only: renewal/trial invoices and historical backfill are not
implemented. Cross-device acquisition and deleted browser storage may remain
unattributed. A crash between a completed upload and queue insertion requires
the committed upload retry to recover the row; it is not a global event outbox.

Provider contracts: [Zernio send events](https://docs.zernio.com/products/conversions-api/send),
[Zernio request/receipt schema](https://docs.zernio.com/conversions/send-events),
[Meta website parameters](https://developers.facebook.com/docs/marketing-api/conversions-api/parameters/v25.0/),
[LemonSqueezy orders](https://docs.lemonsqueezy.com/api/orders/the-order-object),
[PostHog deduplication](https://posthog.com/docs/data/events), and
[Amplitude HTTP V2](https://amplitude.com/docs/apis/analytics/http-v2).
