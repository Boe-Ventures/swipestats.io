# AGENTS.md

Guidance for AI coding agents working in this repository. `CLAUDE.md` is a
symlink to this file.

## What this is

**SwipeStats** - a dating app analytics platform that helps users understand
their Tinder and Hinge data. Next.js 16 (App Router), oRPC, Drizzle
on Neon Postgres, Better Auth, Tailwind 4 + Radix, Velite for MDX, React Email

- Resend, LemonSqueezy billing, Vercel AI SDK v7 with `@ai-sdk/anthropic`.
  Package manager is **Bun**.

`bun check` (copy and migration-history validation, Velite, type-aware
Oxlint, tsrs, and the retained Bun tests) is the pre-PR gate.

## Tooling

- **Oxlint** (`.oxlintrc.json`, type-aware through `oxlint-tsgolint`) replaces
  ESLint. `bun lint:fix` applies fixes; rerun `bun typecheck` afterwards, because the
  type-aware assertion fix can remove casts that `tsc` still needs. The Drizzle rules that block
  `delete`/`update` without `where` run as an Oxlint JS plugin; keep
  `drizzleObjectName` in step if you add a new database handle name.
- **TypeScript 7** is the compiler. `tsrs` (a Rust port of the same checker)
  runs the everyday `typecheck`; `bun typecheck:tsc` runs the official
  compiler, and CI runs both. `next build` needs
  `experimental.useTypeScriptCli` because TypeScript 7 has no JS API.
- Pin exact versions in this package: the standalone export copies it
  without the workspace catalog. Refresh `bun.lock` here after dependency
  changes as well as the root lockfile.
- Husky runs Prettier on staged files before a commit and `bun check`
  before a push. `sherif` keeps workspace versions consistent.

Scripts, env vars, directory layout, and the table list are discoverable from
`package.json`, `.env.example`, `src/env.ts`, and the file tree. This file
covers what they don't tell you.

## Kristian's merge shorthand

For `Boe-Ventures/swipestats.io`, owner Kristian (`kristianeboe`) saying
"yeet to main", "get to main", "get this to main", or equivalent wording
authorizes completing the current work through a merge into `main`. Include
all changes in the agreed task scope, including changes he explicitly asked
to integrate; preserve unrelated work in other checkouts.

Run relevant validation, commit and push the changes, create or update the
PR, inspect its checks, and finish the merge without asking again. Use an
admin merge for his own PR or a PR prepared on his behalf when a required
review blocks the merge. Do not stop after merely opening a PR or enabling
auto-merge; verify that the PR is merged and the changes are on `main`.

This authorization does not permit ignoring failed checks or bypassing
unrelated protections. Report failures and fix them before merging. Keep
review requirements for collaborator-authored PRs, including Paw's, unless
Kristian explicitly authorizes an exception. Do not disable repository-wide
review rules.

## Migrations - the important one

SwipeStats intentionally runs **separate long-lived Neon `production` and
shared `dev` branches**; local development and Preview deployments both share
`dev`.

- Use `bun db:generate` then `bun db:migrate`.
- **Never `db:push` against either long-lived branch.**
- Regenerate emitted SQL rather than hand-editing it.
- **Never rewrite a migration that has reached a shared database.**

Branch and recovery policy is in `docs/ops/database-migrations.md`.

This is why `bun check` validates migration history - a broken chain here is
expensive to unwind.

## Domain knowledge

### Upload pipelines

Two providers, same shape: parse → transform → compute stats.

- **Tinder**: user uploads `data.json` → `extract-tinder-data.ts` →
  `profile.service.ts` → `meta.service.ts`
- **Hinge**: user uploads `matches.json` + `account.json` →
  `extract-hinge-data.ts` → `hinge-transform.service.ts` →
  `hinge-meta.service.ts`

Both store the original in `original_anonymized_file`, create a
`tinder_profile`/`hinge_profile` record, and precompute `profile_meta` so
analytics queries stay fast.

### Cohort system

Precomputed percentile distributions that power "you're in the top 10%"
comparisons. System cohorts key on gender + data provider (e.g.
`tinder_male`); users can define custom cohorts with extra filters.
`cohort_stats` holds P10/P25/P50/P75/P90 and mean per metric.

## Gotchas

**Admin access requires a verified configured admin identity in every
environment.** Anonymous or unverified sessions are not admin credentials.

**Better Auth runs an anonymous plugin**, so guest sessions exist - a session
being present does not mean the user is registered.

**`snake_case` in the database, `camelCase` in TypeScript.** Configured in
`drizzle.config.ts`; Drizzle converts automatically.

**`velite build` must run before `next build`.** It's wired into `bun build`,
and `.velite/` is gitignored.

**Local auth:** `GET /api/dev/login` mints a real Better Auth session for an
existing user. Dev-only - production and preview return 404. Add `?mode=token`
for a cookie header instead of a browser redirect.

## Conventions

- Routers live in `src/server/domains/[name]/router.ts` and **must be
  registered in `src/server/domains/router.ts`** to exist.
- Procedures (`src/server/domains/procedure.ts`): `publicProcedure` (session still
  readable if present), `protectedProcedure`, `adminProcedure`. Context carries
  `db`, `session`, `headers`.
- Business logic belongs in `src/server/services/`; shared helpers in
  `src/lib`, not inside feature folders.
- `src/server/db/schema.ts` is the single source of truth for schema.
- Import from `src/` with the `@/*` alias.
- Client modules need `"use client"`.
- Prettier owns formatting (2-space, double quotes, 80 cols, sorted Tailwind
  classes) - run `bun format:write` before committing.

For browser/server query patterns, use `src/domain/`. MCP calls the same
canonical domains and must enforce the current OAuth account grant or scoped API-key grant.
For commit and PR conventions, use the **`git-conventions`** skill.

## Testing

Keep roughly the most valuable 10% of tests. This is a selection principle,
not a hard quota or coverage target. Default to no new test for routine UI,
copy, formatting, or reversible helper changes.

Before adding a test, name the consequential failure it catches and explain
why the existing suite and static checks do not catch it. Protect privacy,
consent, paid entitlement, ownership, import data loss, and publication
safety. Prefer replacing a weaker test over growing the suite. Do not remove
essential protection solely to hit 10%. Avoid assertions that merely repeat
implementation details or search source text.

Run `bun check` before a PR. Specs live beside the feature as `.spec.ts(x)`.
The Bun preload supplies local test credentials; mock external calls rather
than using shared databases or live providers. Document manual QA when user
flows change. Read [testing principles](docs/testing-principles.md) for
selection criteria and the audit baseline.

## Deeper docs

- `docs/ops/database-migrations.md` - Neon branch and recovery policy

## Copy style

Do not use em dashes in UI copy, metadata, blog posts, generated copy, comments,
or documentation. Prefer commas, periods, colons, or parentheses. Use `N/A`
for missing values. `bun copy:check` enforces this policy as part of `bun check`.
Preserve user-authored imports; normalize only product-generated prose.

## Shared control API

Use `Dialog` with a title, children and optional footer for standard overlays. Reserve `DialogRoot` and its parts for custom layouts. Keep the scrolling area in `DialogBody` so actions remain visible. Use `Select` with an options array for ordinary single choice. Reserve `SelectRoot` for custom composition such as grouped options.
