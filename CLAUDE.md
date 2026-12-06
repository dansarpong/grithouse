# GritHouse

Mobile-first, local-first habit + goal tracker. The spec is `docs/plan.pdf` (milestones M1–M14, then P3). Read the relevant section before building a milestone.

## Decided

- **Stack:** Svelte 5 + Vite SPA/PWA (service worker, works offline) · IndexedDB via Dexie on device · custom push/pull sync implementing the plan's conflict rules · Supabase (Postgres + RLS + email-link auth, PKCE, sign-ups off) · Cloudflare Worker with static assets.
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
- `pnpm test:e2e` (Playwright + axe) · `pnpm test:e2e:auth` (adds the magic-link test, needs `supabase start`)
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
- Mutable tables (have `field_hlc`) merge in a `BEFORE UPDATE` trigger: newer stamp wins per field, a set `deleted_at` beats a concurrent edit (restore needs a newer `deleted_at` stamp), `updated_hlc` never drops. `prefs` and `weights` merge per key: stamp `prefs.theme` via `updateRecord(..., { maps: MAP_FIELDS.user_settings })`. Fields written together (journal `body`+`enc`, `status`+`completed_on`) share one stamp.
- Append-only tables take no UPDATE or DELETE: `setDeleted` is typed to mutable records, and a parent's tombstone hides its rows. M3 pushes them with `insert ... on conflict do nothing` (ignore-duplicates). `activity_event` is unique on (user, kind, ref_id): XP from tasks, journal, Sunday review and achieved goals comes from these and never shrinks.
- `user_settings.id` is the user id, so every device writes one row.
- Write through `writeRecord`/`appendRecord`: the stamp is made inside the transaction after reading the stored clock, so tabs share one clock. `receive` rejects stamps over a day ahead (`HlcDriftError`); sync must surface it.
- Table grants are explicit (`select, insert[, update]` for `authenticated`, nothing for `anon`, no delete or truncate); a new table is closed until it gets grants and policies.
- Tombstones are purged 30 days after the server last saw them by a daily pg_cron job (`purge_tombstones`).
- `public/_headers` (CSP, HSTS) is applied to `vite preview` too, so e2e and Lighthouse run under it. New origins the app talks to must be added there.
- `docs/design-requests.md` is skip-worktree: edit it locally, never stage it.
