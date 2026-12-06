# GritHouse

Mobile-first, local-first habit and goal tracker. Svelte 5 + Vite SPA/PWA, IndexedDB (Dexie) on the device, Supabase (Postgres, RLS, email-link auth), served from Cloudflare at https://grithouse.dansarpong.com. The spec is `docs/plan.pdf`; project rules are in `CLAUDE.md`.

Status: **M1 (skeleton)**: app shell, email sign-in, offline-capable PWA, full data model and schema, CI and deploy. Habits and Today start in M2.

## Layout

| Path                                         | What                                                                                                        |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `src/core/`                                  | Framework-free: UUIDv7, HLC, record envelope, types for every entity. No Svelte, Dexie or Supabase imports. |
| `src/db/`                                    | Dexie schema (every entity, plus `outbox` and `meta`) and local write helpers.                              |
| `src/lib/`, `src/components/`, `src/routes/` | Auth, router, sync status, UI. UI follows `.claude/skills/grithouse-design/`.                               |
| `supabase/`                                  | Config, migrations, pgTAP tests (RLS).                                                                      |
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

Sign-in sends a magic link; locally it lands in Mailpit.

## Test

```sh
pnpm lint            # ESLint + Prettier check
pnpm typecheck       # svelte-check + tsc for config and e2e
pnpm test            # Vitest: core and local schema
pnpm test:e2e        # Playwright (builds and serves the app); E2E_AUTH=1 adds the real magic-link test, needs `supabase start`
pnpm db:test         # pgTAP RLS tests against the local stack
pnpm build && pnpm budget   # bundle budget: Today JS <= 150 KB, first load <= 350 KB (gzip)
pnpm lhci            # Lighthouse CI on the built app (needs Chrome: set CHROME_PATH)
```

First time: `pnpm exec playwright install chromium`.

## CI

`.github/workflows/ci.yml` runs on PRs and `main`: lint, typecheck, unit tests, build, budget; e2e with axe against a local Supabase; database/RLS tests; Lighthouse CI (Performance 90+, Accessibility 100, Best Practices 95+).

## Deploy

Push to `main` runs `.github/workflows/deploy.yml`: `supabase db push`, then build and `wrangler deploy` of the static assets in `dist/` to the Cloudflare Worker `grithouse` (`wrangler.jsonc`, custom domain `grithouse.dansarpong.com`).

Repo secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_REF`.

The hosted Supabase project needs Auth settings that match `supabase/config.jsonc`: Site URL `https://grithouse.dansarpong.com` and the same redirect URLs, magic-link lifetime 15 minutes. Migrations don't carry these.

## Design

Every screen comes from the design canvas. Anything not designed is listed in `docs/design-requests.md` and not built.
