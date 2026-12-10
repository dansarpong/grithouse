## What and why

<!-- What does this change, and why? Link the issue it closes. -->

## Checklist

- [ ] An issue agreed this change: #
- [ ] UI changes come from an approved design (name the design or request), or this change has no UI
- [ ] I did not edit `design/generator/` or `.claude/skills/grithouse-design/`
- [ ] `pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm budget` pass
- [ ] `pnpm db:test` and `pnpm test:e2e:auth` pass (for data, sync or UI changes)
- [ ] If this touches `CLAUDE.md`, `.claude/**` or `.github/workflows/**`, I say so above (these get extra review)
- [ ] Docs updated (README, CHANGELOG, CLAUDE.md) where this changes them
- [ ] Commit subjects follow Conventional Commits
