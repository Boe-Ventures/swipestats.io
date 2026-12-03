# Lifetime checkout and recovery boundaries

## Stable checkout identity

A guest can open checkout and then register before fulfillment arrives. Guest
conversion deletes the old user row, while the provider's checkout metadata still
references that row. Updating the deleted ID must not count as activation.

The current narrow mitigation requires a registered account before creating an
upgrade checkout. Guest browsing remains available. The upgrade action explains
the account step, offers sign-in for existing members, and carries the selected
billing period and return path through registration. Username-only registration
remains supported; neither a real account email nor email verification is a new
checkout requirement. Internal placeholder emails are omitted so the payment
provider collects a deliverable receipt address.

A registered account is necessary with the current schema because it survives
guest conversion. Requiring verified email, collecting more registration data,
auto-starting payment after signup, and redesigning onboarding are not needed for
this mitigation. An uninterrupted guest checkout can return in a separate change
once checkout attempts and account transfers have durable, transactional binding.
A session snapshot or matching receipt email alone is not that binding.

The checkout endpoint reads current account state and rejects an account that
already has effective paid access. This does not deduplicate concurrent checkout
creation or a paid order whose webhook has not arrived. Those cases need durable
checkout/order tracking. After a return redirect, the UI polls server billing
status and does not claim success based solely on the URL.

## Refund reconciliation is a separate prerequisite

**The current Lifetime refund handler is not safe for duplicate-order refunds.**
It downgrades the metadata user for any recognized Lifetime refund, regardless of
other purchases. The checkout mitigation does not change that handler.

An order-scoped fix cannot be safely implemented as a small predicate on the
existing user row: it stores tier, lifetime status and an optional recurring
subscription ID, but no Lifetime order IDs. Remembering only the latest order
would lose an earlier valid purchase. Looking up orders by email would miss
placeholder addresses, changed checkout emails and account conversions, and
would not prove ownership. A callback is also not proof that it arrived in order.

Before issuing a duplicate refund that can reach an account with retained access,
implement and backfill an order entitlement ledger, or use an explicitly reviewed
reconciliation procedure whose callback/account effects have been verified.
Do not assume this PR makes refunds safe. Never downgrade or transfer access on a
name-only or email-only match, and never replay production webhooks as a test.

The separate implementation must:

1. Persist each provider order under a unique store/mode/order identity with a
   durable account binding established at checkout. Preserve conversion aliases
   atomically with account transfer, including pending checkout attempts.
2. Record refunds for their exact order, then recompute effective access from all
   remaining eligible paid orders and recurring subscriptions in one transaction.
   Keep stronger or independent entitlements. Define partial-refund policy.
3. Handle duplicate, delayed and out-of-order create/refund events idempotently.
   An authoritative provider reread must not turn a refunded order back into paid
   access. Unknown historical bindings must enter reconciliation, not trigger an
   automatic downgrade or a guessed transfer.
4. Backfill existing entitlements from verified provider/order/account evidence
   before enabling automatic revocation. The migration and deployment need their
   own release approval.

Required acceptance cases: two paid Lifetime orders with either one refunded;
sole eligible order fully refunded; partial refund; repeated and reversed event
order; guest conversion before callback; different receipt and account emails;
existing higher-tier or recurring access; unknown legacy order; and concurrent
purchase/refund processing. Use fictional fixtures or an isolated sandbox.

## Operational recovery gate

Before a production action, verify current provider store, product, variant,
payment mode, captured/paid status and refund state, then verify the exact order's
checkout metadata and its account conversion history. Choose one eligible settled
order to retain. Authorization, a failed attempt or an unverified receipt report
is not a captured duplicate.

Entitlement restoration, webhook endpoint configuration and refunds are separate
production actions requiring explicit authorization. Check the callback URL is
canonical and review actual delivery status; a redirect observed now does not
establish a historical delivery failure. Use a conditional, idempotent account
repair only after binding is established, and verify effective status afterward.
Inspect the refund handler's effects on the retained entitlement before approving
any refund. Keep customer evidence and recovery SQL out of the repository.

## Validation

The retained Lifetime flow test exercises the real checkout router/service,
signed webhook handler and billing status with fictional provider/database
fixtures. It covers guest rejection, current account identity, placeholder email
omission, invalid signatures, unpaid/refunded orders, wrong store/mode, missing
accounts, repeated delivery and duplicate checkout after activation.

Run `bun check` before a PR. Browser QA should check guest signup and existing-user
sign-in return to the chosen plan; registered username-only checkout prompts for a
receipt email; delayed activation shows no false success; and confirmed access
refreshes the session. Unit/integration fixtures do not replace that browser QA.

The review branch has an exact-name `git.deploymentEnabled: false` rule in the web
Vercel configuration so opening or updating its PR does not deploy a preview.
Remove that branch-only rule when preview deployment is explicitly authorized.
