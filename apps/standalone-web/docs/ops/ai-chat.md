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
ownership through the owned-profiles procedure before calling the model. Page context includes the profile only, not chart filters,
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

- Each reply ends with a `suggest_next_steps` call: two or three buttons for
  what this person would likely ask next. The reply stops there, so the
  buttons cost no extra model call.
- An upgrade that starts from a chat returns to that chat. It waits for the
  payment to reach the account, then answers the question that was held back.
- Each message starts with the basics already in the instructions, read fresh:
  every uploaded profile with its overview stats, and in Profile Compare the
  comparison (or the column) in view. `assistant.profiles` and
  `assistant.insights` are therefore not chat tools. Matches, messages, opening
  lines, roasts and photos are looked up when a question needs them.
- All model tools are generated from registered oRPC procedures.
  Every tool checks the current database entitlement and profile ownership.
- Stats tools read owned profiles, aggregate Tinder/Hinge insights, up to
  24 months of Tinder activity, and opening-line analysis, on every paid plan
  and within the single free preview.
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
- The server accepts only a user message. History and tool results come from
  the account-owned database conversation, never from client-supplied
  assistant messages.
- The conversation is saved once, when the reply has ended. A stopped or failed
  reply keeps the question and whatever arrived. Unfinished tool calls are
  removed, so they cannot break the next turn.
- "Try again" sends the last question again with the same ID. The server
  replaces that question and everything after it, except when the free reply is
  used: then the saved answer stays and the upgrade card follows it. There are no locks: with two
  tabs on one conversation, the reply that ends last is the one that is saved.
- Chat requires a signed-in, non-anonymous account. Username-only accounts work;
  email verification is not required. Anonymous guest sessions cannot access
  chat history, tools or the model endpoint.
- Accounts without a subscription receive one free assistant reply, tracked by
  `user.assistant_free_reply_used_at`. It is set when a reply with an answer is
  saved, so a failed reply does not use it and a stopped answer does. Two
  questions sent at the same moment can both be answered. Free tools work only
  within that reply and on owned data, without unlocking other paid AI endpoints.
- The next free-account message receives a saved `data-upgrade` card through
  the UI stream without calling a model. The card explains AI costs and opens
  the existing plan selector. Paid access is checked from the current database
  state before every reply.
- Plus and Elite use the existing AI entitlement, with a monthly AI budget
  (calendar month, UTC): $6 for recurring plans and $2 for lifetime plans, set
  in `src/lib/ai/usage.ts`. Free accounts have the $6 cap too, because failed
  replies cost money. People see a percentage left, never tokens or dollars.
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
- Missing months are gaps. Older Hinge exports lack incoming messages and
  passes; CSV exports have both, but no match list. Its match-rate definition is different from Tinder's. Both exports retain
  outgoing message text. Opening-line rankings combine sustained activity,
  message depth, active days and duration, with diminishing returns and five
  profile-baseline observations to temper small samples. Repeated lines,
  two-use leads and one-off examples remain distinct. Scores are heuristic
  rankings, not success probabilities. Replies lead with a practical
  recommendation and explain the outgoing-activity proxy briefly.

The chat tables are part of the release migration `0026_release_ds_v2.sql`.
Production needs it before the new code is live.

## Validation

```sh
bun check
bun test:assistant:postgres
```

The PostgreSQL test starts a disposable local server, applies the real
migrations, and checks account isolation, entitlement, forged history,
interrupted tool calls, trying again, usage limits, guest rejection, the one
free reply, scoped tool access, event ownership, duplicate event protection,
event-tool history replay and deletion cascades. It uses fictional accounts and no provider calls.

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
