# GritHouse

Mobile-first, local-first habit and goal tracker. Habits that move your goals: you tick habits off, link them to goals, and watch progress, XP and levels follow. It works offline, keeps everything on your device first, and syncs in the background.

Live at https://grithouse.dansarpong.com (the maintainer's instance; sign-ups are off there). You can run your own: see [docs/self-hosting.md](docs/self-hosting.md).

## Features

- Habits (daily, N times a week, set days, or an amount per day), a week strip to log the last 7 days, Undo on every tick.
- Goals (Total, Consistency, Amount, Run, Mixed) fed by habits and projects; tasks, projects and an Inbox.
- XP, levels, weekly quests, achievements, streak freezes and area scores, all derived from your log.
- An encrypted journal (the passphrase never leaves the device), mood, Reading and Ideas lists, results and trends, JSON or CSV export.
- Web Push reminders, themes, accents, renamable tabs and levels. Installs as a PWA and works offline.

What each release added is in [CHANGELOG.md](CHANGELOG.md). The spec is `docs/plan.pdf`; project rules are in [CLAUDE.md](CLAUDE.md).

## Architecture in brief

- **Local-first.** Every tap writes to IndexedDB (Dexie) first and updates the UI in under 100 ms; sync runs in the background through an outbox.
- **Per-field merge.** Every record carries a hybrid logical clock (HLC) stamp per field; a Postgres trigger and the client's `mergeRecord` merge concurrent edits so the newer stamp wins per field and devices converge.
- **Derived, never stored.** Goal progress, XP, levels and area scores are computed by pure functions in `src/core/`, shared by client and server, and never synced.
- **Backend.** Supabase (Postgres with row-level security on every table, email-link auth) and one Cloudflare Worker serving the static app and the reminders cron.

## Layout

| Path                                         | What                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/core/`                                  | Framework-free: UUIDv7, HLC, record envelope, types for every entity, and the pure habit logic (schedule in force, due on a date, a day's state from the check-in log, weekly progress, the logging window of today and the 6 days before). No Svelte, Dexie or Supabase imports. Sync rules: field merge, pull cursor, failure classification, backoff and outbox collapsing.            |
| `src/db/`                                    | Dexie schema (every entity, plus `outbox` and `meta`), local write helpers, and habit writes (create, edit with schedule versions, archive, tombstone delete, check-in). Sync storage: cursor, pulled-row merge, quarantine, tombstone purge.                                                                                                                                             |
| `src/sync/`                                  | The sync engine (push, pull, retries, tab leadership) and the Supabase remote.                                                                                                                                                                                                                                                                                                            |
| `src/server/`                                | The Worker's cron handler (`wrangler.jsonc` `main`, every minute): the reminder sweep, its PostgREST store and the notification builder. Secrets `SUPABASE_SERVICE_ROLE_KEY` and `VAPID_PRIVATE_KEY` are set with `wrangler secret put`; the public key and URLs are Worker vars that `deploy.yml` passes from repository variables.                                                      |
| `src/lib/`, `src/components/`, `src/routes/` | Auth, router, sync status, UI. UI follows `.claude/skills/grithouse-design/`.                                                                                                                                                                                                                                                                                                             |
| `supabase/`                                  | Config, the init migration, the sign-in email template, pgTAP tests (RLS, merge trigger, grants, checks, purge, activity events). `pull_changes` and `push_append_only` are the sync RPCs; `20261206130000_sync_fixes.sql` replaces the merge trigger so concurrent deletes converge, and `20261206140000_restore_touches_children.sql` makes a restored habit's children pullable again. |
| `e2e/`                                       | Playwright tests, including axe scans and offline. `sync.spec.ts` runs two devices against the local Supabase (`pnpm test:e2e:auth`).                                                                                                                                                                                                                                                     |

## Run

Needs Node 22+, pnpm and Docker (for the local Supabase).

```sh
pnpm install
supabase start                      # local Postgres, auth, mail catcher (Mailpit at http://127.0.0.1:54324)
supabase status -o env              # copy API_URL and ANON_KEY into .env.local as
                                    # VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see .env.example)
pnpm dev                            # http://localhost:5173
supabase stop                       # when you're done
```

Sign-in sends one email with a magic link (PKCE flow, works only in the browser that asked); locally it lands in Mailpit, with a 6-digit code as well. The code UI on Check your email is built but off: hosted emails carry only the link until custom SMTP exists (see [docs/self-hosting.md](docs/self-hosting.md)). Build with `VITE_EMAIL_CODE=1` to turn it on. Sign-ups are off, even locally: the e2e setup creates its test account with the admin API. To sign in by hand locally, create a user first (Studio, or `POST /auth/v1/admin/users` with the service key).

Reminders need `VITE_VAPID_PUBLIC_KEY` at build time; without it the app runs and Reminders says push isn't available.

## Test

```sh
pnpm lint            # ESLint + Prettier check
pnpm typecheck       # svelte-check + tsc for config and e2e
pnpm test            # Vitest: core and local schema
pnpm test:e2e        # Playwright (builds and serves the app twice, under the production CSP: code UI off on :4173, on with VITE_EMAIL_CODE=1 on :4174). The `phone` project runs every spec; the `laptop` project runs only specs tagged `@laptop` in their title (layout, nav, axe per screen)
pnpm test:e2e:auth   # the same plus real link and code sign-in; needs `supabase start`, reads the local keys itself
pnpm db:test         # pgTAP tests against the local stack
pnpm build && pnpm budget   # bundle budget (gzip): JS <= 150 KB (entry chunk, its imports, sw.js), each lazy chunk <= 24 KB, first load <= 350 KB (bytes transferred on a cold visit: Today's files plus the rest of the service-worker precache, each once; `node scripts/measure-first-load.mjs` re-measures it)
pnpm lhci            # Lighthouse CI on the built app, warm then cold first visit (needs Chrome: set CHROME_PATH)
```

First time: `pnpm exec playwright install chromium`.

A production `pnpm build` needs `VITE_SUPABASE_URL` set (in `.env.local` or the shell); it fails without it.

## CI

`.github/workflows/ci.yml` runs on pull requests (not for `.claude/`, `design/` or `docs/` changes): a `check` job (lint, typecheck, unit tests, build, budget), then an `integration` job against a local Supabase (installed and started in the background straight after checkout, waited for up to 3 minutes): pgTAP tests, e2e with axe (`pnpm test:e2e:auth`), then Lighthouse CI for a warm visit (2 runs) and a cold first visit (1 run, nothing has registered the service worker; pessimistic assertions): Performance 90+, Accessibility 100, Best Practices 95+. It uses the runner's Chrome. Playwright runs 2 workers in CI. Reports upload only on failure. Every action is pinned to a commit SHA.

## Deploy

A push to `main` (same path filter) runs `.github/workflows/deploy.yml`, in order: `build` (lint, typecheck, test, build, budget, uploads `dist`), `database` (`supabase link`, a `db push --dry-run --remote`, then `db push --remote --yes`), `deploy` (downloads `dist` and runs `wrangler deploy` for the Worker `grithouse`, with the custom domain and Worker vars passed from repository variables; workers.dev and preview URLs are off), then a smoke test (12 attempts, 10 s apart) that fails unless this build's entry chunk and `/sw.js` are live with the same bytes as `dist`, and `/` is reachable (200, or 403 with `cf-mitigated: challenge`, because Cloudflare challenges GitHub runner IPs on HTML). The `build` job also fails if `dist/_headers` doesn't list the origin of `VITE_SUPABASE_URL`.

`public/_headers` sets the CSP, HSTS and Referrer-Policy; its `__SUPABASE_ORIGIN__` placeholder is replaced by the origin of `VITE_SUPABASE_URL` when the build writes `dist/_headers` (and by `vite preview`).

Secrets in the `production` environment (limited to `main`; the `database` and `deploy` jobs use it): `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_REF`. Repo secrets (the build job): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`. Repo variables: `APP_DOMAIN`, `SUPABASE_URL`, `VAPID_PUBLIC_KEY`. The full setup, Supabase Auth settings and VAPID keys are in [docs/self-hosting.md](docs/self-hosting.md).

## Sync model

Every table is either mutable (has `field_hlc`, accepts updates) or append-only (insert-only). A `BEFORE UPDATE` trigger on each mutable table merges per field by `field_hlc`, lets a set `deleted_at` beat a concurrent edit, and never lowers `updated_hlc`; `user_settings.prefs` and `goal.weights` merge per key. Clients push append-only tables with `insert ... on conflict do nothing` (no conflict target), and `activity_event` is unique on (user, kind, ref_id) so two devices count an XP source once. A fresh device's default settings carry the minimum HLC (`createSettings`). Stamps more than 1 day ahead of the server are refused (23514); the client tolerates 3. See `CLAUDE.md`.

Client side (M3): every write goes to IndexedDB and the `outbox` first; the UI never waits for the network. `src/sync/engine.ts` runs in one tab at a time (Web Locks leader, other tabs get snapshots over a BroadcastChannel). A pass pushes the outbox collapsed per record in batches of 100 (mutable tables upsert on `id` and the trigger merges; append-only tables go through `push_append_only`, a target-less `insert … on conflict do nothing`), then pulls through the `pull_changes` RPC (one request returning the server time and 16 tables of rows, keyset on (`server_updated_at`, `id`) with a 2-minute overlap, because `now()` is the transaction start and commits can land out of order). Pulled rows merge per field exactly as the trigger does (`src/core/merge.ts`, checked against the migration by a test). Passes run on start, on changes, on coming online, on focus after a while, every 2 minutes while any tab is visible and every 15 when all are hidden (tabs tell the leader their visibility), with backoff after a failure (only coming online or visible skips it); a tab that is only waiting asks the leader over the BroadcastChannel. A 401 refreshes the session once; a refused HLC re-stamps the record and pushes again; any other refused change is bisected out of its batch and set aside in the `quarantine` table (tried again once per app build), so it never blocks the queue. Restoring a deleted habit re-sends its schedule versions and check-ins (the server may purge before the push arrives), and the server touches them when the restore merges, so a device that had purged them pulls them again. Rows from another account are dropped, and tombstones are purged on the device 30 days after the server last saw them (its clock, measured from `pull_changes`, not the phone's; "days left" counts down to that same purge). Progress, XP and levels are derived and never synced.

## Design

Every screen comes from the design canvas (see `.claude/skills/grithouse-design/`). Anything not designed is requested from the designer and not built; see [CONTRIBUTING.md](CONTRIBUTING.md).

## Contributing, security, license

- [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)
- [SECURITY.md](SECURITY.md) for reporting a vulnerability
- [CHANGELOG.md](CHANGELOG.md)
- [LICENSE](LICENSE): GNU AGPL-3.0-or-later. If you run a modified copy as a network service, you must offer its users the source: the app links to this repository from Settings and Sign in.
