# GritHouse

Mobile-first, local-first habit + goal tracker. The spec is `docs/plan.pdf` (milestones M1–M14, then P3). Read the relevant section before building a milestone.

## Decided

- **Stack:** Svelte 5 + Vite SPA/PWA (service worker, works offline) · IndexedDB via Dexie on device · custom push/pull sync implementing the plan's conflict rules · Supabase (Postgres + RLS + email auth: PKCE link, sign-ups off; the 6-digit code UI is built but behind `VITE_EMAIL_CODE`) · Cloudflare Worker with static assets.
- **Live URL:** https://grithouse.dansarpong.com (DNS on Cloudflare).
- **Budgets (enforced in CI):** Today JS ≤ 150 KB compressed, first load ≤ 350 KB, Lighthouse Today Perf 90+ / A11y 100 / BP 95+, system fonts only.

## Architecture rules

- Every record: UUIDv7 id made on device, user id, HLC created/updated stamps, device id, `deleted_at` tombstone (no hard deletes; purge after 30 days).
- Check-ins, mood, freeze, game-switch, schedule and activity events are append-only. Goal progress, XP, levels and area scores are **derived, never stored or synced**. They're computed by pure functions in the framework-free core module, shared by client and server.
- Build the Phase 2 data model from M1 so M7–M14 add screens, not migrations.
- Every tap writes to IndexedDB first and updates UI < 100 ms; sync runs in the background.
- RLS on every table: a user reads and writes only their own rows.

## Design: hard rule

- Build UI **only** from the `grithouse-design` skill (`.claude/skills/grithouse-design/`) and its canvas boards. Never invent a screen, state, component, colour or copy string.
- If something isn't designed, add a request to `docs/design-requests.md` (template in that file) and **don't build that UI** until it's marked Done. This overrides the skill's "build from the closest pattern" fallback. Non-UI work (data, sync, logic, tests) carries on.
- `design/generator/` belongs to the designer. Developers never edit it or the skill.

## Workflow

- One branch and PR per milestone (or a smaller slice): `m<n>-<slug>`. Conventional Commits, subject line only, no tool attribution.
- A PR merges (squash) only when CI is green and review findings are fixed. `main` deploys to production.
- Update this file and the README in the same PR when commands, structure or status change.
- Only one open PR at a time (GitHub Actions minutes); run the full local gate before every push.
- Never commit `docs/design-requests.md`: requests live in the working copy for the designer.

## Commands

- `pnpm dev` · `pnpm build` · `pnpm preview` (port 4173)
- `pnpm lint` (ESLint + Prettier) · `pnpm format` · `pnpm typecheck` · `pnpm test` (Vitest)
- `pnpm test:e2e` (Playwright + axe) · `pnpm test:e2e:auth` (adds the real-mail tests, needs `supabase start`). e2e serves two builds: code UI off (:4173, `phone`/`laptop` projects; `laptop` runs only specs with `@laptop` in the title) and `VITE_EMAIL_CODE=1` (:4174, `phone-code`, files `e2e/email-code*.spec.ts`)
- `pnpm build && pnpm budget` (size budgets) · `pnpm lhci` (Lighthouse CI warm and cold, set `CHROME_PATH`)
- `supabase start` / `supabase stop` (Docker) · `pnpm db:test` (pgTAP tests)
- Never print Supabase keys: read them from `supabase status -o env` inline into env vars.

## Structure and gotchas

- `src/core/` has no framework, Dexie or Supabase imports. `src/db/` is the Dexie schema; `supabase/migrations/` must stay in step with `src/core/types.ts` (every entity, both sides).
- HLC stamps are fixed-width strings: compare as plain strings, and keep Postgres columns `COLLATE "C"`.
- Synced tables have no foreign keys between them: records made offline arrive out of order.
- Supabase CLI 3.x writes `supabase/config.jsonc`, not `config.toml`.
- Deploy is a Cloudflare Worker with static assets (`wrangler.jsonc`), not Pages.
- The repo is SHA-256, which `actions/checkout` can't fetch: workflows check out with `git init --object-format=sha256` and a token fetch.
- Mutable tables (have `field_hlc`) merge in a `BEFORE UPDATE` trigger: newer stamp wins per field, a set `deleted_at` beats a concurrent edit only when its stamp is newer than the last `deleted_at` stamp (a re-sent old delete can't undo a restore), `updated_hlc` and `device_id` move only when a field actually merged and never drop. Every value in `field_hlc` must be a valid stamp (`private.is_hlc`, same future bound); `field_hlc` is capped at 32 KB, enough for the 8 KB `goal.weights` cap with a stamp per habit. `prefs` and `weights` merge per key: stamp `prefs.theme` via `updateRecord(..., { maps: MAP_FIELDS.user_settings })`. Fields written together (journal `body`+`enc`, `status`+`completed_on`) share one stamp.
- Append-only tables take no UPDATE or DELETE: `setDeleted` is typed to mutable records, and a parent's tombstone hides its rows. The engine pushes them through `public.push_append_only` (PostgREST's upsert names the primary key as the conflict target, which doesn't absorb a duplicate (kind, ref_id) under another id) and drops the local copy of any id it reports as `dropped`. `activity_event` is unique on (user, kind, ref_id): XP from tasks, journal (ref_id is the entry id), Sunday review, achieved goals, quests and achievements comes from these and never shrinks. That RPC runs exactly `insert ... on conflict do nothing` (no conflict target): two devices record the same source under different ids, and only a target-less clause absorbs the unique violation (`activity.test.sql`).
- `user_settings.id` is the user id, so every device writes one row. Build the first row with `createSettings(userId, deviceId)`: its defaults carry the minimum HLC, so a fresh device never overwrites an edit made elsewhere.
- Write through `writeRecord`/`appendRecord`: the stamp is made inside the transaction after reading the stored clock, so tabs share one clock. `receive` rejects stamps over 3 days ahead of the wall clock (`HlcDriftError`; `MAX_DRIFT_MS`, never under the server's 1 day). Stored and adopted clock state is clamped separately to wall + 12 h (`MAX_LOCAL_AHEAD_MS`), so a local stamp stays inside the server's bound (SQLSTATE 23514). A 23514 on an HLC re-stamps the record and pushes again, never the same stamp (`restampStored`); pulled rows that raise `HlcDriftError` are stored and clamped, never failing the pull.
- Table grants are explicit (`select, insert[, update]` for `authenticated`, nothing for `anon`, no delete or truncate); a new table is closed until it gets grants and policies.
- Tombstones are purged 30 days after the server last saw them by a daily pg_cron job (`private.purge_tombstones`, not SECURITY DEFINER: the job runs as the table owner). Helper functions live in the `private` schema, which the API doesn't expose; a new check or trigger function goes there with an explicit grant.
- Sign-in mail: `supabase/templates/magic_link.html` (link and `{{ .Token }}` code) is referenced from `config.jsonc`, which applies it locally only. Hosted, the template can't be edited on Supabase's built-in sender, so production mail has the link only and the code UI is off (`src/lib/flags.ts`); the hosted code is 8 digits, the UI expects 6. With the flag off, Check your email, the other-browser banner and sign-in Help use the link-only copy (request #17, `P1-CheckEmailStates`); the code strings stay under the flag. Reopening after 15 minutes lands on Sign in with the stored address filled in. GoTrue answers a wrong, used and expired code alike (`otp_expired`), so "expired" is told from "wrong" by the age of the email this device sent.
- Reloading on Check your email reopens it from the stored address while the email is under 15 minutes old; Back and "Use a different email" forget it. Send it again waits out the 60 s limit with a countdown, never a rate banner.
- Sign-in sends are limited per address on the client (60 s, like `max_frequency`), so a known address (429) and an unknown one look the same in this browser's UI only; the raw API differs. Email validation follows GoTrue (`isValidEmail`, Unicode letters allowed in the local part).
- Logging window: today and the 6 days before it (`MAX_BACKFILL_DAYS`), the 7 cells of the week strip; `setCheckin` throws outside it. A week's target is the rule in force on its last day, capped at today (`weeklyProgress(..., today)`). `createHabit`/`updateHabit` throw on input the database would refuse (no set days, times outside 1–7, over 200 code points).
- `HabitsStore` runs every write through one chain that never rejects; a failed or skipped check-in re-reads its day. Toasts live in `ui.toast` and render in `AppShell`'s dock above the nav (fixed to the viewport on a laptop). `habits.setDone`/`toggle` resolve to `{ ok }` or `{ ok: false, kind }`; Today shows the success toast only after the write lands, and `ui.showError` (no timeout, `role="alert"`) otherwise. A `habits.open` failure shows `DataError` (full screen, Try again reloads).
- Text sizes are rem so everything scales with the user's font size; the bottom nav grows a column to fit a word at 200% rather than breaking it.
- `public/_headers` (CSP, HSTS) is applied to `vite preview` too, so e2e and Lighthouse run under it. New origins the app talks to must be added there.
- `docs/design-requests.md` is skip-worktree: edit it locally, never stage it.
- Habits (M2): a check-in's `local_date` is the device's local date when it was made, or the day picked in the week strip (`localDateOf`); a day's state is the latest add/remove by `created_hlc` (`dayState`). Editing a habit's schedule appends a `habit_schedule` row effective today (`updateHabit`); `scheduleInForce` judges each past day by the rule then, and a habit isn't due before its first version. Schedule, check-in and delete go through `src/db/habits.ts`; `src/lib/habits.svelte.ts` holds the in-memory view and shows a tap at once (`pending`) before the write lands. Goal fields, the tick toast and the unlinked chip are left out until goals ship.
- `isMobile`-style layout tests that must also run on laptop carry `@laptop` in the title; untagged specs run on the phone project only.
- Sync (`src/sync/engine.ts`, rules in `src/core/{merge,cursor,sync}.ts`, storage in `src/db/sync.ts`): pull is the `pull_changes` RPC (returns `{now, rows}`; keyset on `server_updated_at`, `id`, 2-minute overlap because `now()` is the transaction start and commits land out of order). `mergeRecord` mirrors `merge_mutable`: unit and fuzz tests prove the client merge converges and a test checks `MERGE_SPECS` against the trigger arguments in the init migration; `merge.test.sql` runs the same scenarios (including concurrent deletes and order independence) through the real trigger, but nothing compares the two row by row, so change both together (the trigger is replaced in `20261206130000_sync_fixes.sql`, never edit the init migration). A refused change that isn't an HLC, network or auth error is bisected out of its batch into the `quarantine` table and retried once per `__BUILD_ID__`: never block the queue or retry forever. A blocked push still pulls, and a failed pull stays wanted. Only one tab leads (Web Locks); other tabs poke it over the BroadcastChannel and announce their visibility, so a hidden leader still polls every 2 min while any tab is visible (15 min when all are hidden); a visible follower repeats it every poll and the leader forgets one not heard for 3 polls. Only online/visible nudges bypass the backoff; outbox pokes respect it. `pull_rev` in `meta` tells every tab to reload. Local tombstones are purged 30 days after the server's own `server_updated_at` (`meta.tombstone_seen`), only in a pass that pulled; `now` from `pull_changes` sets `meta.server_offset_ms`. "Days left" counts down to that purge in 24-hour steps (request #40: "N days left" from 48 hours, "1 day left" from 24 to 48, "Last day" after; 30 until the server has seen the tombstone). A purge bumps `pull_rev`, and a re-pulled habit tombstone past the cutoff is not stored again; its schedule and check-ins are dropped, and `meta.purged_habits` remembers the id (until 2 days past the server's purge time) so a child of such a habit whose habit isn't stored is stored but not counted as applied (no `pull_rev` bump), and the sweep at the next pulling pass removes the ones still parentless without bumping it either. Never skip such a child at apply time: a restored habit may sit on a later page, and an overlap that ends past the restore never re-sends it. A restore must make its parent's append-only children pullable again: `restoreHabit` re-queues them for push every time (what matters is when the push reaches the server: after the server's purge it arrives as an INSERT, which fires no restore trigger and has no children; duplicate inserts are ignored), and the `habit_restore_touch` trigger (`20261206140000`) touches their `server_updated_at` when `deleted_at` goes from set to null. Any future parent with append-only children (goals in M4+) needs the same two pieces.
- e2e: `seedSession` stubs `/rest/v1/**` so fake sessions sync against nothing; real two-device tests (`e2e/sync.spec.ts`) create accounts through the admin API. Large-text layouts follow the 18em rule (`e2e/reflow.spec.ts`).
