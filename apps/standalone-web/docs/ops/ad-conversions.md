# Ad conversions

SwipeStats tells Meta about a few outcomes so ads can be measured and optimized.
They go out through the normal event bus: `trackServerEvent()` fans out to
PostHog, Amplitude, Slack and, with advertising consent, Zernio. There is no
table, retry job or separate sender. Homi uses the same design in
`docs/ADVERTISING-CONVERSION-DELIVERY.md`. Change both together.

| Event                                              | Meta event             | When                               |
| -------------------------------------------------- | ---------------------- | ---------------------------------- |
| `user_account_created`                             | `CompleteRegistration` | Password or Google account created |
| `tinder_profile_created` / `hinge_profile_created` | `UploadCompleted`      | First upload of a profile          |
| `billing_checkout_created`                         | `InitiateCheckout`     | Lemon Squeezy checkout created     |
| `billing_payment_successful`                       | `Purchase`             | Paid order, with the amount in USD |

The event ID is a hash of the source record, so Meta counts a repeat once. No
user ID, email or dating data is sent. Dataset purchases are not included.

## Consent and attribution

- Sending needs the `advertising` category under the current consent version. The
  account decision wins over the browser's `swipestats_consent` cookie. Global
  Privacy Control always blocks.
- `swipestats_ad_attribution` holds the click IDs, `swipestats_acquisition` holds
  the `utm_*`, `adset_id` and `ad_id` tags. Both last 30 days.
- Campaign tags are added to analytics events as `acquisition_*` properties, with
  analytics consent.
- A payment webhook has no browser cookies, so the consented details travel in
  the checkout's `custom_data` and come back with the order.

## Configuration

Nothing is sent until `ADVERTISING_SERVER_TRACKING_ENABLED="true"` and all of
these are set:

- `ZERNIO_API_KEY`
- `ZERNIO_PROFILE_ID`
- `ZERNIO_META_ACCOUNT_ID` (the Zernio connection ID, not `act_...`)
- `ZERNIO_META_PIXEL_ID`

Set `ZERNIO_META_TEST_CODE` to send to Meta Test Events only. Remove it to go
live. Test-mode orders are ignored without a test code.
