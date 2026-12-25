# Ask SwipeStats

The authenticated chat lives at `/app/chat`. It combines the focused composer
and contextual welcome from Wander's oRPC assistant, Homi's follow-up and
scroll behavior, and Bifrost's expandable activity and result cards. It uses
SwipeStats' own mark, rose palette, and existing chat waiting-state helpers.

## Insights sidebar

Owned Tinder and Hinge insights pages expose Ask SwipeStats beside the page
sharing/comparison actions, plus a circular floating action button with the
SwipeStats logo at the bottom right. A small speech bubble appears on hover or
keyboard focus. The button opens the same sidebar and hides while it is open.
It never opens or sends a message on its own. On desktop (1280px and wider), it reserves space
on the right and leaves the charts interactive. Smaller screens use a modal
drawer; phone screens use the full viewport. Escape and Close restore focus.
The assistant bundle loads only when opened.

The sidebar reuses the full chat's streaming session, transcript, composer and
saved threads. Closing preserves the current draft and stream. A per-profile
sessionStorage entry stores only the thread ID; reload retrieves the authorized
server history. Expand opens that same conversation in `/app/chat`.

Requests optionally carry a provider/profile context. The server checks its
ownership through the owned-profiles procedure before reserving a turn or
calling the model. Page context includes the profile only, not chart filters,
hover states or selected conversations. Public profile viewers have no sidebar.

## Local development

From the repository root, with the isolated experiment database configured in
`apps/standalone-web/.env.local`:

```sh
DRAUPNIR_WORKSPACE_ROOT="$PWD" bun run --cwd apps/standalone-web dev:direct --port 3337
```

Open `http://localhost:3337/api/dev/login?redirect=/app/chat` for the existing
local developer login. This route is development-only. Model calls require
the existing `ANTHROPIC_API_KEY`. The assistant model is configured in
`src/lib/ai/models.ts`.

## Behavior and boundaries

- All model tools are generated from registered oRPC assistant procedures.
  Every tool checks the current database entitlement and profile ownership.
- Stats tools read owned profiles, aggregate Tinder/Hinge insights, up to
  24 months of Tinder activity, and Elite opening-line analysis (also available
  within the single free preview).
  Opening-line analysis returns a bounded set of first outgoing message texts
  with aggregate conversation metrics. Later message bodies never enter its
  tool result. It does not inspect photos or modify Love Stories.
- Timeline tools list, add and update account-owned events through the existing
  event domain. They accept ISO calendar dates, ask for missing or ambiguous
  dates/targets, and never delete events. Creates use an account-scoped
  idempotency key to prevent duplicate writes on retries; updates preserve
  omitted fields and validate the final date range. Tool results render event
  cards and invalidate the shared event query so open charts refresh immediately.
  Events appear within the chart's selected date range. If there are no events,
  a starter prefills the composer so the user can supply details before sending.
- The server accepts only a new user message or a retry request. History and
  tool results come from the account-owned database conversation, never from
  client-supplied assistant messages.
- Conversation turns use version checks and a transaction-scoped user lock.
  A late response cannot overwrite a newer turn or restore a deleted chat.
  Interrupted tool inputs are removed before history is replayed.
- Chat requires a signed-in, non-anonymous account. Username-only accounts work;
  email verification is not required. Anonymous guest sessions cannot access
  chat history, tools or the model endpoint.
- Accounts without a subscription receive one free assistant reply, tracked by
  `user.assistant_free_reply_used_at`. There is no separate free-trial table or
  anti-abuse state machine. A provider failure with no answer clears the timestamp;
  stopped/partial replies consume it. Free tools are scoped to the active server
  turn and owned data, without unlocking other paid AI endpoints.
- Completed model steps checkpoint the transcript. Retrying preserves completed
  tool calls, including event writes, and removes unfinished tool inputs. The
  thread's `last_run` records model, status, timing, step/tool counts and reported
  input/output/cache tokens; final metadata is saved with the assistant message.
  This is lightweight diagnostics; `ai_usage` holds the cost.
  Stream cleanup uses Next.js `after()`; Stop or a disconnected request can abort
  generation while completed steps remain recoverable. Reloaded failed/stopped
  turns show a retry path, and expired leases do not leave the composer stuck.
- The next free-account message receives a persisted `data-upgrade` card through
  the UI stream without calling a model or increasing model usage. The card
  explains AI costs and opens the existing plan selector. Paid access is checked
  from the current database state before every model turn.
- Plus and Elite use the existing AI entitlement, with a monthly AI budget
  (calendar month, UTC): $6 for recurring plans and $2 for lifetime plans, set
  in `src/lib/ai/usage.ts`. People see a percentage left, never tokens or dollars.
- Every model call an account makes adds one `ai_usage` row: feature, model,
  tokens and cost, priced from `src/lib/ai/prices.ts` at the time of the call.
  This covers chat steps, roasts, photo analysis, compose, prompt
  suggestions and the real-chats estimate (Jev, one row per run). The table is
  our own record and does not depend on the payment provider. Internal jobs without a user are not recorded.
- The budget is checked before a call and the cost is saved after it, so the
  last call of the month can go slightly over. Failed, retried and stopped
  replies count for each finished step, because we paid for them. A step cut off
  halfway reports no usage and is not counted.
- Requests turn on Anthropic's automatic prompt caching, so later steps and
  follow-ups within five minutes read the repeated prefix from cache.
- A reply has at most 12 model steps, 2,500 output tokens per step, and a
  110-second timeout. Conversations are bounded to
  100 input messages and 160,000 serialized characters before a new turn.
- User/account deletion cascades to assistant history and usage records.
  The UI also supports deleting an individual conversation.
- Missing months are gaps. Hinge incoming messages and passes are unavailable,
  and its match-rate definition is different from Tinder's. Both exports retain
  outgoing message text. Opening-line rankings combine sustained activity,
  message depth, active days and duration, with diminishing returns and five
  profile-baseline observations to temper small samples. Repeated lines,
  two-use leads and one-off examples remain distinct. Scores are heuristic
  rankings, not success probabilities. Replies lead with a practical
  recommendation and explain the outgoing-activity proxy briefly.

The generated additive migrations are `0026_assistant_threads.sql` and
`0027_assistant_free_reply_and_run.sql`. They have been applied only to the isolated Draupnir experiment database during this
work. Production/shared-dev release still needs their normal migration and
deployment workflow.

## Validation

```sh
bun check
bun test:assistant:postgres
```

The PostgreSQL test starts a disposable local server, applies the real
migrations, and checks account isolation, entitlement, forged history,
concurrent sends, late completions, interrupted tool calls, usage limits,
username-only login, guest rejection, free-preview concurrency, retry recovery,
checkpoint recovery, usage metadata, scoped tool access, persisted upgrade
cards, event ownership, duplicate event protection, event-tool history replay
and deletion cascades. It uses fictional accounts and no provider calls.

Browser checks covered a live tool-grounded reply, persistence after reload,
stop followed by another message, recovery from a failed request before it
was saved, desktop and mobile layouts, the pinned mobile composer, history
dialog keyboard dismissal, and unauthenticated chat rejection.

Sidebar browser QA covered a live profile-scoped reply, chart interaction while
open, close/reopen during streaming, retained drafts, history after reload,
full-chat handoff, 1280/1366/1440px desktop layouts and 390px mobile layout,
Escape/focus restoration, rejected invalid profile context and public viewers.

The free preview was verified with a fictional account in the isolated database:
one tool-grounded answer, then an upgrade-only stream, persisted card after
reload, and the existing plan selector on mobile. The cookie banner stays below
modal dialogs, and closing the plan selector returns to the saved chat.

Event browser QA used a fictional account in the isolated database. The empty
timeline starter filled the composer without sending a request. A live create
rendered a chart marker without reload; a follow-up edit renamed and moved that
marker immediately. Starting another conversation then hid the empty-timeline
starter. Tool dates stay JSON strings in saved history so subsequent turns can
replay and validate completed event calls.

The simplified preview was verified with a fictional username-only account with
no email or email verification: one answer, then the upgrade card, persisted on
reload. A guest account was redirected to sign-in and rejected by the assistant
API. A paid reply was stopped after its event-list tool completed; after reload,
the tool result and retry action remained available. Retry completed and the
saved answer reloaded correctly. Model, step and token totals were checked in
stored message metadata. The retired free-trial table was removed only from the
isolated experiment, preserving consumed free replies on the user records.
