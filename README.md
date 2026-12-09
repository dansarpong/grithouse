# GritHouse

Mobile-first, local-first habit and goal tracker. Svelte 5 + Vite SPA/PWA, IndexedDB (Dexie) on the device, Supabase (Postgres, RLS, email-link auth), served from Cloudflare at https://grithouse.dansarpong.com. The spec is `docs/plan.pdf`; project rules are in `CLAUDE.md`.

Status: **M8 (encrypted journal), data layer only**: the passphrase key, entry encryption, the two-device conflict rule and journal XP are built and tested; there is no Journal screen yet because every journal screen is waiting on design (requests #118–#129). **Design gaps (#90–#99)**: the goal editor reads back every date combination, toasts have one laptop corner, waits show the wordmark row, a screen title or a sheet frame, an unknown address, habit or goal says so (and a deleted one points to Recently deleted), a new version installs without reloading mid-edit, and Unarchive saves its edits in one write. **M7 (tasks and projects)**: a + in the top bar (a dropdown on a laptop) captures a task to the Inbox in two taps (text, Today or Tomorrow, High priority, optionally a project); Tasks is the third tab with Inbox, Today, Upcoming and Projects; a task has a due day, High priority, a project or goal and notes, and opens as a screen on a phone or a right panel on a laptop; a project has a goal, a status and progress from its tasks, and deleting one hides its tasks until Restore in Settings > Recently deleted. Today lists tasks due (earlier days first, at most 5) with a circle to tick them (+5 XP, +10 when high priority, once per task, never taken away). **M6 (results and export), Phase 1 done**: Results opens on this week on a Sunday and on last week otherwise (prev/next back to your first habit): the goal-consistent summary and what moved each goal, a habit table (days, target hit or N short, linked or not), the week's mood, and the review (opening a week from its Sunday through the next Saturday earns +25 XP once per week, with a Sunday banner on Today until then); Settings > Your data exports everything on the device as JSON or a zip of CSVs, offline. Week starts on is not built yet. **M5 (game and mood)**: XP and levels derived from what you log (a tick 10, 15 on a goal's habit, a weekly target 50, a day's mood 5; each counted once and never taken away), the level line on Today, a one-tap mood scale with an optional Energy sheet, the tick toast's XP chip and buzz, the level-up screen (judged once per device), Welcome back after 7 days away (once per device), and Settings > Game (Game layer, Celebrations, Haptics). **M4 (goals)**: Total and Consistency goals with linking, a progress line under each habit on Today, the tick toast's effect, a goal page (progress, weeks grid or per-week chart, what moved it), achieve, drop, reopen and delete (with Restore in Settings > Recently deleted), and the Link sheet. M3 below still applies. **M3 (sync)**: your data now syncs between devices and survives offline edits (see the sync model below), and a deleted habit waits in Settings > Recently deleted for 30 days with a Restore. The pill and its sheet show the real state. M2 below still applies.

M2 (habits and Today): on top of the M1 skeleton (app shell, email sign-in, offline-capable PWA, full data model and schema, CI and deploy), you can create, edit, archive and unarchive habits (name, icon, colour, daily / N times a week / set days, optional "When will you do it?" cue), list them on All habits, and tick them off on Today, today or the 6 days before it from the week strip, with a toast that says what moved and Undo. Everything is saved on the device first. Delete is on an archived habit. A tick (or an archive Undo) that can't be saved shows a toast that stays until closed, with the box back as it was. Failed saves and archives show a banner above the retry control, and a database that can't open shows a full-screen "Try again" state.

## Layout

| Path                                         | What                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/core/`                                  | Framework-free: UUIDv7, HLC, record envelope, types for every entity, and the pure habit logic (schedule in force, due on a date, a day's state from the check-in log, weekly progress, the logging window of today and the 6 days before). No Svelte, Dexie or Supabase imports. Sync rules: field merge, pull cursor, failure classification, backoff and outbox collapsing.            |
| `src/db/`                                    | Dexie schema (every entity, plus `outbox` and `meta`), local write helpers, and habit writes (create, edit with schedule versions, archive, tombstone delete, check-in). Sync storage: cursor, pulled-row merge, quarantine, tombstone purge.                                                                                                                                             |
| `src/sync/`                                  | The sync engine (push, pull, retries, tab leadership) and the Supabase remote.                                                                                                                                                                                                                                                                                                            |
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

Sign-in sends one email with a magic link (PKCE flow, works only in the browser that asked); locally it lands in Mailpit, with a 6-digit code as well. The code UI on Check your email is built but off: production emails carry only the link until custom SMTP exists (see below). Build with `VITE_EMAIL_CODE=1` to turn it on. Sign-ups are off, even locally: the e2e setup creates its test account with the admin API, and `supabase/config.jsonc` mirrors production. To sign in by hand locally, create a user first (Studio, or `POST /auth/v1/admin/users` with the service key).

## Test

```sh
pnpm lint            # ESLint + Prettier check
pnpm typecheck       # svelte-check + tsc for config and e2e
pnpm test            # Vitest: core and local schema
pnpm test:e2e        # Playwright (builds and serves the app twice, under the production CSP: code UI off on :4173, on with VITE_EMAIL_CODE=1 on :4174). The `phone` project runs every spec; the `laptop` project runs only specs tagged `@laptop` in their title (layout, nav, axe per screen)
pnpm test:e2e:auth   # the same plus real link and code sign-in; needs `supabase start`, reads the local keys itself
pnpm db:test         # pgTAP tests against the local stack
pnpm build && pnpm budget   # bundle budget (gzip): JS <= 150 KB (entry chunk, its imports, sw.js), each lazy chunk <= 16 KB, all JS <= 200 KB, first load <= 350 KB (bytes transferred on a cold visit: Today's files plus the rest of the service-worker precache, each once; `node scripts/measure-first-load.mjs` re-measures it)
pnpm lhci            # Lighthouse CI on the built app, warm then cold first visit (needs Chrome: set CHROME_PATH)
```

First time: `pnpm exec playwright install chromium`.

## CI

`.github/workflows/ci.yml` runs on pull requests (not for `.claude/`, `design/` or `docs/` changes): a `check` job (lint, typecheck, unit tests, build, budget), then an `integration` job against a local Supabase (installed and started in the background straight after checkout, waited for up to 3 minutes): pgTAP tests, e2e with axe (`pnpm test:e2e:auth`), then Lighthouse CI for a warm visit (2 runs) and a cold first visit (1 run, nothing has registered the service worker; pessimistic assertions): Performance 90+, Accessibility 100, Best Practices 95+. It uses the runner's Chrome. Playwright runs 2 workers in CI. Reports upload only on failure. Every action is pinned to a commit SHA.

## Deploy

A push to `main` (same path filter) runs `.github/workflows/deploy.yml`, in order: `build` (lint, typecheck, test, build with the `VITE_*` secrets, budget, uploads `dist`), `database` (`supabase link`, a `db push --dry-run --remote` that logs what is pending, then `db push --remote --yes`), `deploy` (downloads `dist`, `wrangler deploy` to the Cloudflare Worker `grithouse`, custom domain `grithouse.dansarpong.com`, workers.dev and preview URLs off), then a smoke test (12 attempts, 10 s apart, `--connect-timeout 5`) that fails unless this build's hashed entry chunk (read from `dist/index.html`) answers 200 with a JavaScript content type, `/sw.js` answers 200 with a JavaScript content type and the same bytes as `dist/sw.js` (so a push that keeps the entry hash still proves the new build is live), and `/` is reachable: 200, or 403 with `cf-mitigated: challenge` (Cloudflare's bot protection challenges GitHub runner IPs on HTML). The `build` job also fails if `dist/_headers` doesn't list the origin of `VITE_SUPABASE_URL`. `public/_headers` sets the CSP, HSTS and Referrer-Policy; Workers static assets apply it.

Repo secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_REF`. The Supabase ones are set only on the steps that use them.

### Hosted Supabase settings

Migrations don't carry Auth settings. Set these in the dashboard, matching `supabase/config.jsonc`:

- Sign-ups are off (Authentication > Sign In / Providers > "Allow new users to sign up" off).
- Confirm email is on.
- Site URL is `https://grithouse.dansarpong.com`. The production redirect allow-list is `https://grithouse.dansarpong.com` only, with no localhost.
- Magic-link and code lifetime is 15 minutes (900 seconds); the email rate limit is the 60 second default.
- Authentication > Emails > Magic link: the hosted template can only be edited once custom SMTP is set up; on Supabase's built-in sender (free tier) the email stays the default and carries the link only, which is why the code UI is off (`VITE_EMAIL_CODE` unset). With custom SMTP, paste the subject (`GritHouse sign-in code: {{ .Token }}`) and the body from `supabase/templates/magic_link.html` (it must carry both `{{ .ConfirmationURL }}` and `{{ .Token }}`; the CLI applies it only to the local stack), then build with `VITE_EMAIL_CODE=1`. The hosted email code is 8 digits today (`mailer_otp_length`), while the UI and `config.jsonc` expect 6: align the length (and `codeDigits`) before turning the code UI on.
- Secure password change is on.
- The owner account is created once by the lead (Authentication > Users > Add user, auto-confirmed). No one else can sign in.
- `pg_cron` runs `purge_tombstones()` daily; the migration enables the extension.

## Sync model

Every table is either mutable (has `field_hlc`, accepts updates) or append-only (insert-only). A `BEFORE UPDATE` trigger on each mutable table merges per field by `field_hlc`, lets a set `deleted_at` beat a concurrent edit, and never lowers `updated_hlc`; `user_settings.prefs` and `goal.weights` merge per key. Clients push append-only tables with `insert ... on conflict do nothing` (no conflict target), and `activity_event` is unique on (user, kind, ref_id) so two devices count an XP source once. A fresh device's default settings carry the minimum HLC (`createSettings`). Stamps more than 1 day ahead of the server are refused (23514); the client tolerates 3. See `CLAUDE.md`.

Client side (M3): every write goes to IndexedDB and the `outbox` first; the UI never waits for the network. `src/sync/engine.ts` runs in one tab at a time (Web Locks leader, other tabs get snapshots over a BroadcastChannel). A pass pushes the outbox collapsed per record in batches of 100 (mutable tables upsert on `id` and the trigger merges; append-only tables go through `push_append_only`, a target-less `insert … on conflict do nothing`), then pulls through the `pull_changes` RPC (one request returning the server time and 16 tables of rows, keyset on (`server_updated_at`, `id`) with a 2-minute overlap, because `now()` is the transaction start and commits can land out of order). Pulled rows merge per field exactly as the trigger does (`src/core/merge.ts`, checked against the migration by a test). Passes run on start, on changes, on coming online, on focus after a while, every 2 minutes while any tab is visible and every 15 when all are hidden (tabs tell the leader their visibility), with backoff after a failure (only coming online or visible skips it); a tab that is only waiting asks the leader over the BroadcastChannel. A 401 refreshes the session once; a refused HLC re-stamps the record and pushes again; any other refused change is bisected out of its batch and set aside in the `quarantine` table (tried again once per app build), so it never blocks the queue. Restoring a deleted habit re-sends its schedule versions and check-ins (the server may purge before the push arrives), and the server touches them when the restore merges, so a device that had purged them pulls them again. Rows from another account are dropped, and tombstones are purged on the device 30 days after the server last saw them (its clock, measured from `pull_changes`, not the phone's; "days left" counts down to that same purge). Progress, XP and levels are derived and never synced.

## Design

Every screen comes from the design canvas. Anything not designed is listed in `docs/design-requests.md` and not built.
