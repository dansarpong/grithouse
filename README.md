# GritHouse

Mobile-first, local-first habit and goal tracker. Svelte 5 + Vite SPA/PWA, IndexedDB (Dexie) on the device, Supabase (Postgres, RLS, email-link auth), served from Cloudflare at https://grithouse.dansarpong.com. The spec is `docs/plan.pdf`; project rules are in `CLAUDE.md`.

Status: **M1 (skeleton)**: app shell, email sign-in, offline-capable PWA, full data model and schema, CI and deploy. Habits and Today start in M2.

## Layout

| Path                                         | What                                                                                                        |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `src/core/`                                  | Framework-free: UUIDv7, HLC, record envelope, types for every entity. No Svelte, Dexie or Supabase imports. |
| `src/db/`                                    | Dexie schema (every entity, plus `outbox` and `meta`) and local write helpers.                              |
| `src/lib/`, `src/components/`, `src/routes/` | Auth, router, sync status, UI. UI follows `.claude/skills/grithouse-design/`.                               |
| `supabase/`                                  | Config, the init migration, pgTAP tests (RLS, merge trigger, grants, checks, purge).                        |
| `e2e/`                                       | Playwright tests, including axe scans and offline.                                                          |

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

Sign-in sends a magic link (PKCE flow); locally it lands in Mailpit. Sign-ups are off, even locally: the e2e setup creates its test account with the admin API, and `supabase/config.jsonc` mirrors production. To sign in by hand locally, create a user first (Studio, or `POST /auth/v1/admin/users` with the service key).

## Test

```sh
pnpm lint            # ESLint + Prettier check
pnpm typecheck       # svelte-check + tsc for config and e2e
pnpm test            # Vitest: core and local schema
pnpm test:e2e        # Playwright (builds and serves the app, under the same CSP as production)
pnpm test:e2e:auth   # the same plus the real magic-link test; needs `supabase start`, reads the local keys itself
pnpm db:test         # pgTAP tests against the local stack
pnpm build && pnpm budget   # bundle budget (gzip): JS <= 150 KB, first load <= 350 KB; counts lazy chunks and sw.js
pnpm lhci            # Lighthouse CI on the built app, warm then cold first visit (needs Chrome: set CHROME_PATH)
```

First time: `pnpm exec playwright install chromium`.

## CI

`.github/workflows/ci.yml` runs on pull requests (not for `.claude/`, `design/` or `docs/` changes): a `check` job (lint, typecheck, unit tests, build, budget), then an `integration` job against a local Supabase: pgTAP tests, e2e with axe (`pnpm test:e2e:auth`), then Lighthouse CI for a warm and a cold first visit (Performance 90+, Accessibility 100, Best Practices 95+). It uses the runner's Chrome. Reports upload only on failure. Every action is pinned to a commit SHA.

## Deploy

A push to `main` (same path filter) runs `.github/workflows/deploy.yml`, in order: `build` (lint, typecheck, test, build with the `VITE_*` secrets, budget, uploads `dist`), `database` (`supabase link` and `db push`), `deploy` (downloads `dist`, `wrangler deploy` to the Cloudflare Worker `grithouse`, custom domain `grithouse.dansarpong.com`, workers.dev and preview URLs off), then a smoke test that fails unless the live site answers 200. `public/_headers` sets the CSP, HSTS and Referrer-Policy; Workers static assets apply it.

Repo secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_REF`. The Supabase ones are set only on the steps that use them.

### Hosted Supabase settings

Migrations don't carry Auth settings. Set these in the dashboard, matching `supabase/config.jsonc`:

- Sign-ups are off (Authentication > Sign In / Providers > "Allow new users to sign up" off).
- Confirm email is on.
- Site URL is `https://grithouse.dansarpong.com`. The production redirect allow-list is `https://grithouse.dansarpong.com` only, with no localhost.
- Magic-link lifetime is 15 minutes (900 seconds); the email rate limit is the 60 second default.
- Secure password change is on.
- The owner account is created once by the lead (Authentication > Users > Add user, auto-confirmed). No one else can sign in.
- `pg_cron` runs `purge_tombstones()` daily; the migration enables the extension.

## Sync model (for M3)

Every table is either mutable (has `field_hlc`, accepts updates) or append-only (insert-only). A `BEFORE UPDATE` trigger on each mutable table merges per field by `field_hlc`, lets a set `deleted_at` beat a concurrent edit, and never lowers `updated_hlc`; `user_settings.prefs` and `goal.weights` merge per key. Clients push append-only tables with ignore-duplicates, and `activity_event` is unique on (user, kind, ref_id) so two devices count an XP source once. See `CLAUDE.md`.

## Design

Every screen comes from the design canvas. Anything not designed is listed in `docs/design-requests.md` and not built.
