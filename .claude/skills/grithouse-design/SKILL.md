---
name: grithouse-design
description: GritHouse's design system and screen specs. Use before building or changing any GritHouse UI (screens, components, styles, copy, motion), and when a screen or state has no design yet so you can request one. Covers tokens, components, every Phase 1–3 screen, voice and accessibility rules.
---

# GritHouse design

The design is decided. Build what is drawn and specified here; don't pick between alternatives or invent new looks. If a screen, state or component you need isn't covered, request it (see the end of this file) and don't build that UI until the request is Done.

**Design canvas** (source of truth, 111 boards on 4 pages): https://claude.ai/artifact/DVdWBVEd7nPGF7gPqbz2dS
Link to a board: `…/DVdWBVEd7nPGF7gPqbz2dS#artboard-<Board>`, e.g. `#artboard-P1-Today`.
For exact markup and values, read a board's source with the claude-artifacts `read_file` tool: slug `652cfc3e-4641-4935-b6eb-3307f157a36d`, path `project/<Board>.dc.html`. Colours there are written as `{{c.<token>}}` holes, which map 1:1 to `--gh-<token>` in `tokens.css`.

## Files

- `tokens.css`: every colour, type, space, line, target and motion token, with light/dark and the user-accent overrides. Import it; never hard-code a hex.
- `reference/components.md`: each component's anatomy, sizes, states, aria and behaviour.
- `reference/screens.md`: every screen by milestone, with its board, contents, rules and links.
- `reference/copy.md`: voice rules and the exact strings to use.
- `reference/help.md`: the Help text for each screen.

## The look in one paragraph

Swiss grid: warm paper ground, black ink text, one signal colour (red #C8290F), square corners everywhere, 2px ink rules for structure and 1px rules between rows. System fonts only. Numbers are big, bold and tabular. Icons are inline 24-px-grid stroke SVGs with square caps (2px stroke). No images, gradients, shadows, emoji or mascots.

## Rules that decide most questions

1. **Goals are the hero.** Every linked habit row shows its goal line (`→ Goal name · 19/48` + 3px bar). An unlinked habit shows the dashed "Not counting towards anything" chip with **Link to goal**. Every tick raises a toast saying what it moved.
2. **Forgiving.** No streak counters, no resets, no "missed" states in red. Progress reads "3 of 4 this week". Any of the last 7 days (today and the 6 before, exactly what the week strip shows) can be logged. Absence is greeted with Welcome back, not a warning.
3. **Signal colour is scarce.** Use it only for progress moments, and only these: the level line and level card, the bar of the row just ticked, a weekly target just hit, a 100% area ring, the selected day's mini bar, the current week's bar in charts, XP figures, the Achieved goal tag, the Sunday review banner, the level-up screen. Everything else is ink: navigation state (active tab, current sidebar item), focus rings, numbering, links, selection, errors, misses, destructive actions and buttons. At most one or two signal marks per screen.
4. **State never relies on colour.** Done = ink-filled box + tick + the word "Done". Selected = ink fill + `aria-pressed`. Errors = ink border + icon + words + a fix.
5. **The game is quiet feedback, set by the user.** Settings › Game is Off, Subtle or Full; **Subtle is the default** and what every screen is drawn in. Subtle = a 3px level line under the Today title, an XP chip in the tick toast, and the level-up screen. Off removes the level line and XP chips; nothing else changes. Full (M14) swaps the line for the level card, shows XP on a row after its tick and puts the week's quest on Today. M5 ships a plain on/off switch (on = Subtle); M14 replaces it with the three options. All three are on the `States` board; Full is also on `P2-TodayFull`. XP is never shown going down.
6. **Instant.** A tap updates the UI in under 100 ms from local state; sync status is a quiet pill in the top bar, never a spinner or a blocking banner. Tapping the pill opens the sync sheet (`P1-SyncStates`).
7. **Accessible as drawn.** 44×44 targets for check-ins, icon buttons, nav items and steppers. Real `<button>`, `<a href>`, `<input>`+`<label>`. Every reorder (drag) has up/down buttons. Help sits top-right on every screen. Works at 320 px wide and 200% text: a line pairing text with a control reflows when it gets narrow (top bar below 18em, toasts, banners and rows below 15.5em) (`components.md` › Reflow at large text, `P1-ReflowStates`), and a segmented control stacks one button per row once its labels don't fit (`components.md` › Segmented control, `P1-SegmentedReflow`). Screen-reader name for a habit: "Exercise, done today, 3 of 4 this week". Reduced motion turns all motion into instant state changes.
8. **Not built means not shown.** Rows, links and nav items for features that haven't shipped are left out, never greyed out or inert. An empty state whose main action isn't built keeps its heading and text and swaps the button for the dashed pending note ("Adding habits arrives in a later update."). Never name milestones in the UI. See `P1-NotBuiltYet`.

## Layout

- **Phone (default, 320–767 px):** top bar (48px, 2px ink rule under it) → content in a single column with 20px gutters and 16px gaps → bottom nav (60px, 2px ink rule above it).
  - Phase 1 nav: Today · Goals · Results · Settings.
  - Phase 2 nav: Today · Goals · Tasks · Journal · More, plus an ink **+** (capture) button in the top bar.
- **Laptop (≥ 1024 px):** left sidebar (220–260px, 2px ink rule on its right edge) + main area (40px padding). Main splits into a list column (3fr) and an aside (2fr) that wraps under the list below about 900px. See `L1-Today`, `L1-Goals` and `L2-Today`. Single-list pages (All habits, Settings, Recently deleted) use one column instead: the title row and its 2px rule span the whole main area with Help at the right end, and the content sits under it at max 720px (`L1-Habits`, `L1-Settings`, `L1-Deleted`), so Help stays put between them.
- Tablet (768–1023 px) uses the phone layout with a max content width of 640px, centred.

## Requesting a design

When a screen, state or component you need isn't on the canvas or in these files, add a request to `docs/design-requests.md` using the template at the top of that file. The designer watches that file, adds boards to the canvas, updates this skill and marks the request Done with board links. Until it is Done, don't build that UI: no stand-in from the closest pattern and no placeholder styling. Leave the feature out (rule 8) and carry on with non-UI work (data, sync, logic, tests). Read the designer's `> Designer:` notes under the request; they are part of the spec.
