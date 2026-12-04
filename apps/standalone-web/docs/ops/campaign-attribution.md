# Campaign attribution and initial payments

The first-party acquisition model is the last tagged external landing within
30 days before checkout. It is not an incrementality claim or a complete
multi-touch model. Bifrost sends readable UTMs plus provider IDs in `utm_id`,
`adset_id` and `ad_id`. SwipeStats accepts these exact keys.

## Data path

1. After analytics consent, the browser retains only source, medium, campaign,
   content, campaign/ad-set/ad IDs and the touch timestamp in localStorage.
   Full URLs, referrers, click IDs and dating-profile data are not retained here.
   Direct returns and internal SwipeStats UTMs do not replace that touch.
2. The upgrade component submits the current consent version with the touch.
   The server checks shape, age, GPC and any saved denial. Missing consent
   evidence produces an unattributed checkout, not a blocked purchase.
3. `billing_checkout` freezes the snapshot under the existing `chk_` attempt
   ID before contacting LemonSqueezy. Provider custom data contains only this
   reference, user ID, product line and checkout surface. It does not receive
   the campaign snapshot. Failed attempts are not payments.
4. Signed `order_created` notifications for a known subscription variant must
   be paid and carry the provider total, currency, mode and creation time.
   `billing_payment` is unique by provider, mode and order ID. For Lifetime,
   payment insertion and entitlement grant commit in one transaction.
5. Only the new payment emits `billing_payment_successful`, using provider
   cents (including tax, after discounts), not a catalogue price. The payment
   ID becomes Amplitude's insert ID and a deterministic PostHog UUID.
   Subscription activation is not used as payment evidence.
6. Refunds update a cumulative refunded amount. Replays cannot reduce it or
   reactivate the same refunded order. Partial refunds retain Lifetime access;
   full refunds revoke it unless another recorded Lifetime purchase remains.

Guest signup transfers the saved checkout and payment ownership, so a provider
webhook with the original guest user ID resolves the current checkout owner.
Account deletion removes checkout snapshots and nulls financial-record owner
references. Rejection/withdrawal clears browser storage and saved checkout
attribution for the current account, including guest sessions.

## Reading results

The database payment record is authoritative. Analytics fan-out is best effort,
not a durable outbox: a crash after commit can omit an analytics event. Do not
reconstruct financial totals by counting analytics delivery attempts.
An order first observed through a refund is also recorded without emitting a
payment event. Partial refunds still grant retained Lifetime access even when
the original paid-order notification arrives later.

Example initial-order acquisition report, retaining unattributed purchases:

```sql
SELECT
  c.acquisition ->> 'campaignId' AS campaign_id,
  c.acquisition ->> 'adId' AS ad_id,
  p.currency,
  count(*) AS paid_orders,
  sum(p.amount) AS gross_paid_cents,
  sum(p.refunded_amount) AS refunded_cents,
  sum(p.amount - p.refunded_amount) AS net_paid_cents
FROM billing_payment p
LEFT JOIN billing_checkout c ON c.id = p.checkout_attempt_id
WHERE NOT p.test_mode AND p.amount > 0
GROUP BY 1, 2, 3;
```

Count each order once. Do not add `subscription_activated`, upload events or
Meta-reported conversions to this count. Group currencies separately. For
click-cohort reporting, use the saved `capturedAt` date rather than the payment
date. An upload completion is the existing server `tinder_profile_created`
event, joined through the account identity; it is not an export-guide click.

## Proposed Bifrost loop and Amplitude mirror

This PR is the checkout/payment foundation, not a complete Bifrost reporting
loop. It does not expose results to Bifrost, persist campaign attribution at
upload time, or attach the saved snapshot to Amplitude payment events.

The smallest next slice should use existing records and services:

1. Bifrost owns campaign and creative identity. For Meta, resolve the captured
   provider IDs through existing `platform_ad`/`platform_campaign` mappings,
   scoped to the brand and platform. For links outside paid Meta, carry the
   existing Bifrost campaign and content/ad IDs explicitly. Do not introduce
   another campaign registry or depend on mutable names for identity.
2. Each app owns its conversion facts and consented acquisition context. Persist
   the touch at the relevant server-confirmed funnel steps so attribution is
   available for uploads without purchases too. Keep one rule, the most recent
   tagged external landing within 30 days, and report missing attribution.
3. Bifrost reads a small authenticated, brand-scoped campaign-results summary
   from each app. Start with a bounded read endpoint over the app's database,
   not a second event warehouse or a streaming pipeline. Distinguish intent,
   completed uploads, paid orders and refunds; include currency and coverage.
4. Mirror consented conversion events with the same stable IDs and frozen
   attribution properties to Amplitude through the existing analytics service.
   An exact comparison chart groups these recorded properties directly; a
   separate Amplitude model can explore different attribution assumptions.

Homi can implement the same small results contract with its chosen activation
event and, later, payment events. Its current signup/collection context records
the entry page or referrer, not this campaign-ID chain. That context should
remain useful product provenance rather than becoming a second attribution
engine. Homi integration is not implemented by this PR.

Amplitude's [Marketing Analytics view](https://amplitude.com/docs/analytics/ootb-marketing-analytics)
provides channel/campaign traffic, engagement, funnels and connected-network ad
performance. Its ad-performance CAC/ROAS matching requires consistent UTMs.
Custom Marketing Analytics views require Growth or Enterprise; the actual
workspace plan and configured integrations have not been verified.
[Data Tables attribution](https://amplitude.com/docs/analytics/charts/data-tables/data-tables-attribute-credit)
supports model and lookback comparisons, including last non-direct touch.
That differs from this PR's last tagged landing rule and need not agree.
Participation can credit multiple campaigns for one event, so do not add it
to confirmed order counts. Keep provider-reported conversions, app-confirmed
conversions and Amplitude-modeled results separately labelled.

The eventual acceptance check is one tagged campaign visit, a delayed direct
return, a server-confirmed upload, and a test-mode purchase, followed by a
webhook replay. Verify the same campaign/creative identity through Bifrost's
results and the consented Amplitude mirror, with one paid order and unchanged
money after replay. A denied-consent visit must still complete its purchase
without acquiring campaign attribution. This complete check remains pending.

## Boundaries and rollout

- This slice covers initial orders. Renewal invoices, trial-to-paid invoice
  reconciliation and historical backfill are separate work. No renewal revenue
  is inferred from `subscription_created` or `subscription_updated`.
- The acquisition record is device-local until checkout. Cross-device returns,
  deleted storage, denied consent and untagged arrivals can remain unattributed.
  Names and IDs are client-supplied labels, not authorization or payment proof.
- No Meta Pixel/CAPI, click-ID capture or advertising export is added. Existing
  operational analytics consent behavior is unchanged. Do not send the upload
  event's profile metrics to an ad platform.
- Apply migration `0026_attribution_payments.sql` through the repository's normal
  migration workflow before releasing this application change. No shared or
  production migration is performed by this PR.
- Provider macro expansion, real checkout configuration, live analytics delivery
  and production deployment are not proven by the local fixture.

## Verification

`bun run test:attribution:postgres` creates a disposable loopback PostgreSQL
instance, applies the real migration chain and runs the application checkout
and signed webhook routes with fictional provider responses. It checks consent,
retained campaign IDs across a direct return, guest conversion before payment,
concurrent webhook replay, actual discounted non-USD money, partial/full refunds,
malformed payments, initial recurring orders and account deletion.

This is an integration test with simulated browser storage, not a real browser
or a provider checkout. Before a separately authorized release, follow a tagged
URL in a test browser, consent, return without query parameters, upload fictional
data, complete a test-mode checkout, replay its webhook and reload the success
page. Expect one payment with the original IDs, and no advertising delivery.

Provider contracts: [LemonSqueezy orders](https://docs.lemonsqueezy.com/api/orders/the-order-object),
[PostHog event deduplication](https://posthog.com/docs/data/events), and
[Amplitude HTTP V2](https://amplitude.com/docs/apis/analytics/http-v2).
