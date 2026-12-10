# Contributing to GritHouse

Thanks for helping. Please read this before opening a pull request, and follow the [Code of Conduct](CODE_OF_CONDUCT.md). Project rules and gotchas are in [CLAUDE.md](CLAUDE.md); the spec is `docs/plan.pdf`.

## Open an issue first

For anything beyond a small fix, open an issue and wait for the maintainer to agree before you build. This saves you from work that can't be merged.

## The design rule

GritHouse UI is built **only** from an approved design (the `grithouse-design` skill in `.claude/skills/grithouse-design/` and its canvas boards). Nothing is improvised: no new string, spacing, colour, state or screen without a design.

- If your change needs UI that isn't designed, say so in the issue. The maintainer files the design request; the UI waits until the designer marks it done. Non-UI work (data, sync, logic, tests, docs) can go ahead.
- Never edit `design/generator/` or `.claude/skills/grithouse-design/`: they belong to the designer.

## Setup

Needs Node 22+, pnpm, Docker (for the local Supabase) and a recent git: the repository uses the SHA-256 object format, which older git versions can't read. If forking isn't available, clone and push to a new repository.

```sh
pnpm install
pnpm exec playwright install chromium
supabase start
pnpm dev
```

See the README's Run section for the `.env.local` values. Stop the stack with `supabase stop` when you're done.

## The local gate

Run all of this before you push; CI runs the same:

```sh
pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm budget
pnpm db:test            # pgTAP, needs `supabase start`
pnpm test:e2e:auth      # Playwright + axe, needs `supabase start`
```

A production `pnpm build` needs `VITE_SUPABASE_URL` (in `.env.local` or the shell; any https URL works for the gate) and should have `VITE_SUPABASE_ANON_KEY` and `VITE_VAPID_PUBLIC_KEY` set to values as long as the real ones. CI's `check` job in `.github/workflows/ci.yml` shows placeholders.

The size budgets are enforced: Today's JavaScript must stay at or under 150 KB gzip and first load at or under 350 KB. Check `pnpm build && pnpm budget` after any change that touches Today, and never raise a limit.

## Pull requests

- One change per pull request, on a branch of its own. Keep it small and focused.
- Conventional Commits, subject line only: `type(scope): summary` with `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `ci`, `perf` or `build`; imperative, lowercase, 72 characters at most.
- Update the docs your change touches (README, CHANGELOG, CLAUDE.md) in the same pull request.
- Keep `supabase/migrations/` in step with `src/core/types.ts`, and add pgTAP tests for database changes. Never edit an applied migration; add a new one.
- Row-level security stays on every table, and secrets never go in the repository.
- A pull request merges (squash) when CI is green and review findings are fixed.

## Sensitive files

Changes to `CLAUDE.md`, anything under `.claude/` and the workflows in `.github/workflows/` get extra maintainer review, because they steer tooling and CI. Don't edit the design skill (`.claude/skills/grithouse-design/`) at all: it belongs to the designer.

## Security

Don't open a public issue for a vulnerability: see [SECURITY.md](SECURITY.md).

## License

By contributing you agree that your contribution is licensed under AGPL-3.0-or-later, the project's license.
