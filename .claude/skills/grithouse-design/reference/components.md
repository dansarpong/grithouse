# Components

All drawn at real size on the **Components** board (`#artboard-Components`). Tokens are from `tokens.css`; "ink" means `var(--gh-ink)` and so on.

## Reflow at large text
One rule for every line that pairs text with a trailing control: the top bar, toasts, banners with an action, rows with a button. **When the line's content box gets too narrow, the control moves under the text: the top bar below 18em, toasts, banners, rows with a button and list rows with a trailing value below 15.5em** (`P1-ReflowStates`). Use an em-based container query on the line itself, like the day toggles (21em), so it follows text size, not screen width. At 100% text on a 390px phone, and on every laptop, everything stays on one line; at 320px with 100% text only the top bar takes two (a banner's content there is 16em, a row's 17.5em).
- Goal screens (`P1-GoalReflow`): a Goals list card's status tag moves under the name; editor pairs (Target + Unit, Starts + Ends) stack once a column would be under 7em; a Fed by figure moves under the habit below 17em (20em for "Not counting", "Counts from next week", "No due day before it ends"); per-week chart labels drop the one before "This" under 19em (labels stay 8px or more apart; raise it if the test fails) and keep only the first and "This" under 12em, and a label too wide for its bar's column wraps at its space at every size. The first label aligns to the chart's left edge and "This" to its right edge (a single word wider than its column spills inward over the empty column beside it); middle labels stay centred. No label crosses the chart's edge. The thresholds follow the chart's own width, on the laptop pane too. The e2e no-split test (320 · 200%, 360 · 150%, 412 · 100%, Linux fonts too) is the check.
- Only text grows. Icons, borders and 44px targets keep their px size.
- Never clip, truncate, abbreviate or ellipsise, and never break inside a word (no hyphenation), except a single word wider than the space its text has (a habit name column, a title at screen width), which breaks at that edge (#244). "Undo" stays "Undo".
- Each component below says where its control goes.

## Top bar
- 48px min height, `border-bottom: 2px solid ink`.
- Left: context label (11px label style), or a 44×44 back chevron followed by the label of the screen it returns to.
- Right, in this order: sync pill → (Phase 2) capture button → Help button.
- Help: a 44×44 button holding a 24px circle (2px ink border) with a bold "?". Same place on every screen (WCAG 3.2.6): the right end of the top bar on phone; on laptop the right end of the main column's title row when signed in (`L1-Today`) and the right end of the header when signed out (`L1-SignIn`). Opens the Help sheet (phone) or Help panel (laptop) below.
- Large text (Reflow): back, label and Help keep the first line; the sync pill takes a line of its own under it, left-aligned, 44px tall, and the 2px rule moves under the pill. The bar grows; nothing runs over the rule. A pill too long even for its own line wraps between words with the icon on the first line. The pill is a `<button>` (it opens the sync sheet).
- Capture (Phase 2): 44×44 ink square with a white +, `aria-label="Capture to inbox"`. Opens `P2-Capture`.

## Sync pill
Icon (14px) + 12px muted text. Never animated beyond the sync icon rotating while syncing (none under reduced motion). On anything that isn't a phone, "phone" reads "device" and the phone icon becomes the laptop icon (a screen over a base line): "Saved on this device". Use the same device-type check as the sync sheet's "This device" fact (`navigator.userAgentData.mobile`, else a mobile user-agent match); tablets and computers are "device".
| State | Icon | Text |
|---|---|---|
| Saved locally, not yet synced | phone (laptop on non-phones) | Saved on this phone / device |
| Syncing (also the first sync on a new device) | sync | Syncing |
| Up to date | cloud | Synced |
| Up to date, some changes refused by the server | cloud | Synced · N not sent |
| Offline with pending changes | cloud-off | Offline · N waiting |
| Offline, nothing waiting | cloud-off | Offline |

Retrying after server errors, and a clock more than a day off, keep "Saved on this phone": the sheet explains (`P1-SyncEdgeStates`).
It is a `<button>` (44px tall target, padding around the text) that opens the **Sync sheet** below. Offline is information, not an error.

## Sync sheet
`P1-SyncStates`. A Bottom sheet on phone; on laptop the same right panel as Help. Grab bar, the state's icon (22px) + title (same words as the pill) + 44px close, one 14px paragraph, then a fact list (13 muted label left, 14/600 value right, 1px rules). No buttons: syncing is automatic. If the state changes while it's open, the content updates in place. A fact with nothing to say is left out (no "Sending 0 changes"); never synced reads "Last synced · Not yet". Extra sheets for retrying, a wrong clock, refused changes and first sync are on `P1-SyncEdgeStates`. Until sync exists (M1–M2) there is one state, "Saved on this phone", whose text says syncing arrives in a later update. Copy is in `copy.md`.

## Help sheet and panel
`P1-Help`, `L1-Help`. Phone: a Bottom sheet titled "Help · <Screen>" holding a `<dl>` of 2–4 questions (dt 15/700, dd 14 ink2, 12px padding, 1px rules), then a 12px muted note. Laptop: a right panel, `min(400px, 100%)` wide, full height, paper fill, 2px ink left edge, `role="dialog" aria-modal="false"`: the page behind stays usable. Title row has a 2px ink rule under it and a 44px close. Esc or close returns focus to the Help button. Text per screen is in `help.md`; it ships with the app so it works offline.

## Week strip (log past days)
- 7 equal columns, 2px gap, Monday-first (follows the week-start setting), each a `<button>` ≥ 56px tall.
- Cell: 10px weekday label, 15px bold date, a 22×3 mini bar (track + fill = share of that day's habits done).
- Selected day: ink fill, inverse text, signal mini-bar fill, `aria-current="date"` on today.
- Only today and the 6 days before are shown, so every visible day is loggable. That is the whole window: "the last 7 days", today included. A day can be logged until 6 days after it (Thu 3 Dec until Wed 9 Dec), and the past-day footnote names that last day. Selecting a past day switches Today into past-day mode (see `P1-PastDay`).
- aria-label: "Thu 3 December, 1 of 4 done".

## Habit row
Flex row, 14px gap, 12px vertical padding, 1px rule below (none on the last row).
1. **Control** (44×44): check-in box, or the quantity stepper for quantity habits.
2. **Body**:
   - Line 1: 8×8 habit-colour square + name (16/600) on the left; on the right "Done" (12/600, only when done) then "N of M this week" (12, muted, tabular).
   - Line 2: the "when" cue (13, muted), if set.
   - Line 3: one goal line per linked goal, or the unlinked chip.
- When the tick completes the weekly target, "4 of 4 this week" turns signal and bold.
- Screen-reader name on the control: "Workout, done today, 2 of 3 this week".

### Check-in box
- 44×44, `2px solid ink`, transparent. Done: ink fill + 20px tick in inverse, 3px stroke.
- Tap toggles. Feedback in under 100 ms: fill + tick draw (`--gh-tick`), 10ms haptic if haptics are on, the goal bar grows (`--gh-bar-grow`), toast appears.
- Past-day mode: same box; the label says "done on Thursday" instead of "done today".

### Quantity stepper (M11)
- Phone Today row: 44px-wide column, ink **+** button (40px) on top and "5/8" below. Laptop and detail: horizontal `[−] 5 / 8 [+]`, 44px buttons, 2px ink frame.
- + adds one unit; long-press + opens a number field. Removing is − (or Undo on the toast).

## Goal line
- A link to the goal: arrow-right 12px + goal name (12, ink2, wraps at a space; the count sits right on the first line from 17em, under the name below it) + count right-aligned (12/600 ink, "19/48", "5/12 wks").
- A habit row shows one goal line: the active goal it was linked to first. Its other goals are on the habit's editor and each goal's page. Achieved, dropped and deleted goals never show; with no active goal left the row shows the unlinked chip.
- 3px bar under it: track + fill. Fill is ink, or **signal on the row that was just ticked** until the toast closes.

## Unlinked chip
"Not counting towards anything" in a 1px dashed muted box (12px), then a ≥32px-tall **Link to goal** link with a link icon. Opens `P1-LinkGoal`.

## Tick toast
- Ink background, inverse text, ≥56px tall, positioned 12px from the sides and 16px above the bottom nav. Laptop (no bottom nav, `L1-Toasts`): fixed to the viewport, 16px from its bottom, left edge on the main column's content edge on every screen, width the list column at most 480px and never under a right panel; a toast raised while a modal panel is open waits until it closes; at 200% it grows upwards. Every toast (tick, archive, unarchive, not saved) uses this position. One at a time; a new tick replaces it. Holds for 4 s. `role="status"`.
- Content: title (14/700) + effect line (13, tabular) + XP chip (1px inverse border; hidden when the game is off) + **Undo** (underlined, 44px target).
- **Names**: the toast uses the goal's and habit's names exactly as stored, the same as the row shows them; the line wraps between words and is never shortened.
- **Title**, first match (`P1-TickGoalStates`): a linked goal reaches its target → "Target reached"; the habit's weekly target is hit by this tick → "Weekly target hit"; else "<Habit> done". In past-day mode "<Habit> done" becomes "<Habit> done for Thursday"; the other two stay.
- **Effect line**, for the first-linked goal that counts the tick's day, plus " · and N more" when more goals moved:
  | Case | Title | Effect line |
  |---|---|---|
  | Total goal | Workout done | +1 → Get fit by March · 20/48 |
  | Total goal, weekly target also hit | Weekly target hit | +1 → Get fit by March · 20/48 |
  | Total goal reaches its target | Target reached | +1 → Get fit by March · 48/48 |
  | Consistency, week counted now | Weekly target hit | Code for an hour → Ship GritHouse Phase 1 · 6/12 wks |
  | Consistency, week already counted by another habit | Weekly target hit | Ship GritHouse Phase 1 · this week already counts · 6/12 wks |
  | Consistency, not hit yet (the goal's view: ticks it counts, that week's target, cut short as in #52) | Read 20 pages done | 4 of 5 this week → Read 5 nights a week |
  | Consistency, habit's week hit but ticks before the link | Weekly target hit | 1 of 3 this week → Train |
  | Consistency, cut-short week with no due day left | Gym done | Counts from next week → Gym weeks |
  | Consistency, the goal's last week (cut by its end date) with no due day left | Swim done | No due day before it ends → Swim weeks |
  | Consistency, a week cut short counted now (habit's own week not hit) | Read 20 pages done | +1 → Read 5 nights a week · 1/8 wks |
  | Consistency reaches its target | Target reached | Code for an hour → Ship GritHouse Phase 1 · 12/12 wks |
  | Two or more goals moved | Weekly target hit | +1 → Get fit by March · 20/48 · and 1 more |
  | Linked, but no goal counts that day (before the link, outside its dates) | Read 20 pages done | 4 of 5 this week |
  | Unlinked | Stretch, 10 min done | Not counting towards a goal yet |
  | Before goals exist (M2–M3) | Stretch, 10 min done | 5 of 7 this week |
  | Before goals, target now hit | Weekly target hit | Workout · 3 of 3 this week |

  Every goal that moved turns its bar signal; only the row's shown goal line is visible. Reaching a target never changes the goal's status: the goal page offers Mark achieved.

  Before goals ship there's no goal line, no unlinked chip and no "Unlinked" line: the toast still says what moved, which is the week's count. Other toasts use the same frame without the XP chip: archive ("<Habit> archived" / "Find it in All habits" + Undo), unarchive ("<Habit> is back on Today" / its week count), delete ("<Habit> deleted" / "Restore it from Recently deleted within 30 days" + Undo).
- XP chip: +15 (linked) or +10 (unlinked), plus 50 when the weekly target is hit in that tick (e.g. "+65 XP").
- Large text (Reflow): the title and line take the full width and Undo drops to a line under them, right-aligned. On a not-saved toast the close button stays top-right beside the title, and the line under the title runs the full width. The XP chip, when shown, sits before Undo on that line. The toast grows upwards from its place above the nav.
- Unticking shows no toast.
- **Not saved** (`P1-TickFailed`): when a tick or untick fails to save, the box returns to its previous state and the error toast replaces any toast. Same frame and position; an 18px alert icon, title (14/700) and a 13px line, a 44px close button; no Undo, no XP chip. `role="alert"`. It stays until closed, the box is tapped again, or another tick succeeds (whose normal toast replaces it). Never says "done" for a failed tick. Copy in `copy.md`.
- **Any toast action that fails** (Undo on archive, and later on delete) uses the same not-saved toast. The title says the state that stuck ("<Habit> is still archived"); the line says why; and because the control that made the change is gone, it carries one action link to where the retry lives ("All habits", "Recently deleted"), 44px, underlined. **The action link always sits on its own line under the text, right-aligned, at every width and text size**; the close button stays top-right beside the title. Only the short Undo ever sits beside the text (`P1-HabitEdgeStates` and `P1-DeletedStates`, slice 06).

## Level line (game on)
Under the Today title. Row: "Level 6" (12/600) left, "1,240 / 1,500 XP" (12 muted) right; a 3px signal bar under it. Whole element links to game settings. Hidden when the game is off.

## Level card (Phase 2, Game › Full only)
2px ink box: "LEVEL" label over a 36px signal number on the left; level name (15/700), "260 XP to Level 7", 6px signal bar and "1,240 / 1,500 XP · +45 today" on the right. Replaces the level line. See `P2-TodayFull`.

## Level-up screen
Full-screen dialog, signal ground, on-signal text: top bar with "LEVEL UP" and close, a 200px level number, the level name (28/800), one sentence saying where the XP came from, a full-width inverse button "Back to today" and a text link "Change game settings". Fades in over `--gh-level-up`; instant under reduced motion. Focus starts on the heading (number and name, `tabindex="-1"`), so the top is always in view; Tab reaches "Back to today", then "Change game settings", then Close. On signal the focus ring is a 2px on-signal outline. The number is a picture of the level: `aria-hidden`, sized to the screen, not the text: `min(12.5rem, 62.5vw, 30vh)` on phone, `min(17.5rem, 35vh)` on laptop. The name is `min(1.75rem, 15vw)` on phone (`min(2.5rem, 15vw)` laptop) and carries "Level 7, Consistent" for screen readers. When the content is taller than the screen the dialog scrolls as one column. A tick that levels up holds its toast until the screen closes; the toast then gets its full hold (`P1-GameLargeText`). Not shown when the game is off. Laptop: `L1-LevelUp`.

## Mood scale
Five equal square buttons in a row sharing 2px ink borders, ≥56px tall: number (17/800) over a word (11px): Rough, Low, Okay, Good, Great. Selected = ink fill, `aria-pressed="true"`; tap again to clear (no toast, no Undo). Tapping another value replaces it and keeps energy. Never faces or emoji. After a pick, `P1-MoodEnergy` offers optional energy (Drained, Low, Steady, Good, High) as a segmented control, only when the day has none yet. Once a mood is set, the title row carries a 44px text button on the right, "Add energy" or "Energy · Steady", that opens the same sheet titled "Energy"; at large text it drops under the title. A failed save puts the scale back and shows the not-saved toast (`P1-MoodStates`). Mood is for today only. Each word keeps 4px each side. Large text (`P1-SegmentedReflow` 06): below 14.5em (em container query on the group) the scale stacks, one full-width button per row, 1 Rough at the top to 5 Great at the bottom, number (17/800) and word (14/600) on one line, left-aligned with 16px padding and 14px between, min height 56px, shared 2px borders, same selected fill.

## Area ring (M10)
SVG ring, 60px on Today (112px on the area page), 6px stroke (10px large), track + fill, number centred (14/800), area name under it. Fill is ink; signal only at 100. `role="img"` with "Health 80% this week". The four rings sit in one 4-column row with 1px rules above and below, and link to `P2-Area`.

## Buttons
| Kind | Spec | Use |
|---|---|---|
| Primary | 52px, full width, ink fill, inverse 15/700 text, optional trailing 18px icon (space-between) | One per screen: the main action |
| Secondary | 48px, 2px ink border, transparent, 15/600, optional leading icon | Other actions |

A label that wraps (large text) stays left-aligned with its icon: a leading icon sits at the start of the first line, top-aligned; the Primary's trailing arrow stays right, top-aligned with the first line. Primary is left-aligned at every size; Secondary is centred only while its label fits one line (`P1-GameLargeText`).
| Text | 44px target, 14/600 ink, underlined | Tertiary ("Not now", "Send it again") |
| Text, waiting | 44px target, 14/600 **muted**, no underline, tabular countdown; a `<button aria-disabled="true">`, not a link | A text action the server makes the user wait for ("Send again in 0:52"). At 0:00 it turns back into the Text style. Announce only the start and the end |
| Icon | 44×44, no border unless it is an ink square (capture, add) | Back, close, help, add |
Destructive actions use the Primary style with explicit words ("Delete my account") and a typed confirmation. Never red.

Button states (`P1-SignInStates`):
- **Busy:** label changes to the action in progress ("Sending link…") with the 18px sync icon at the right; `aria-busy="true"`; repeat taps are ignored. No spinner overlay.
- **Waiting:** while the server asks the user to wait. Transparent, 2px **dashed** muted border, muted text with a tabular countdown ("Send again in 0:45"); `aria-disabled="true"`. Announce only the start and end of the wait. It reverts to the normal label at 0:00.
- No other disabled look exists. Don't show a disabled button for a feature that isn't built (SKILL rule 8).

## Field
Label (13/600) above; input 48px, 2px ink border, surface fill, 16px text (prevents iOS zoom), 0 radius; hint (12 muted) below. Pasting is always allowed. Textareas use the same frame.

**Focus:** the global ring (below). On a field in error the ring sits 3px outside the 3px ink border with paper between, so focused-in-error reads as a double ink frame.

**Error:** the border thickens to 3px ink, `aria-invalid="true"`, and the hint is replaced by a 16px alert icon + 13/600 message linked with `aria-describedby`. Validate when the user submits, never while typing; move focus to the first invalid field; clear the error as soon as the field is edited. Never red.

## Code field
**Not in M1** (link-only, request #17): build it only when the sign-in email can carry a code. The 6-digit sign-in code (`P1-CodeStates`). One input, never six boxes. Label "6-digit code"; 56px tall, 2px ink border (3px in error), surface fill, 28px/700 tabular digits with 0.3em letter spacing. `type="text" inputmode="numeric" autocomplete="one-time-code"`. Accept paste and autofill; strip spaces and dashes as they arrive and keep 6 digits. Hint: "From the same email. Use it if the link opened somewhere else." Errors as for Field. Submit on the Sign in button or Enter, never automatically when the sixth digit lands.

## Day toggles
Set days in the habit editor. 7 equal buttons in one row sharing 2px ink borders, 44px tall, 13/600 "Mon"…"Sun" with accessible names "Monday"…"Sunday". Selected = ink fill + `aria-pressed="true"`. Starts Monday to Friday for a new habit; Monday first (a week-start choice is M14, not Phase 1). Reflow: seven across while the row is at least 21em wide; below that (large text, narrow phones), 4 columns, so Mon–Thu then Fri–Sun, with borders still joined. Use an em-based container query so it follows text size. Never 3 + 3 + 1, never a horizontal scroll, never abbreviated further. With none picked, Save shows "Pick at least one day, or choose Daily." under the group and the borders go to 3px.

## Switch
52×32, 2px ink border, square 24px knob. On = ink fill, knob right in inverse. `role="switch"` + `aria-checked`. Sits at the right of a row with a 15/600 label and a 13 muted description.

## Segmented control
Equal columns sharing 2px ink borders, 44px (40 compact), 14/600 labels with 8px side padding (4px with five or more options). Selected = ink fill + `aria-pressed`. Used for: How often, goal type, filters, energy, theme, spacing, Game (M14).

- Large text (`P1-SegmentedReflow`): when the labels no longer fit on one line in equal columns, the control **stacks**: one full-width button per row, 2px ink borders shared (each button after the first moves up 2px), label left-aligned with 16px padding, same selected fill, min height 44px (40 compact) growing with the text. Never two rows, never a shortened label or a split word. An em container query on the group decides it: Goals filter 21.25em, How often 21.25em, goal type 16em (raised from 13.25em for Linux fonts; there the segmented row is left out and the two explanation cards become the buttons, `aria-pressed`, selected in ink, so the choice shows once), Energy 20.5em, Game 12.25em. A new control's number: per column the widest label at 100% plus its side padding twice plus 4px, times the options, rounded up to a quarter em, plus a quarter em. If the e2e no-split test fails on another platform's wider fonts, raise that control's number to the smallest that passes.

## Section head
11px label left, optional count right (muted), `border-bottom: 2px solid ink`, 4px/6px padding. Starts every list.

## List row
≥52px link row: optional 20px icon, title (15/600) with optional subline (13 muted), optional right value (13 muted, tabular), chevron. 1px rule between rows. Large text (`P1-ReflowStates` 04): below 15.5em the right value joins the end of the subline after " · " (or becomes the subline when there is none), so the title gets the full width and wraps only between words; the icon stays top-aligned with the title, the chevron at the right, centred.

A row that ends in a button (Restore on Recently deleted) follows Reflow: below 15.5em the name and meta take the full width and the button sits under them, left-aligned, at its content width.

## Status tag (goals)
11px/600 in a small box: Not started (muted outline), In progress (ink outline), Achieved (signal fill, on-signal text), Dropped (dashed muted outline).

## Banner
≥52px row, 2px ink border, 18px icon + 14px text + optional bold action link (44px target). Signal-filled variant only for the Sunday review ("It's Sunday. Your week is ready to review." → Review). Used for past-day mode, iPhone reminder note, sync notices, errors. With an action at large text (Reflow), the action link drops under the text, right-aligned.

Error banners have `role="alert"`, sit directly above the control that fixes the problem (the button on Sign in, the "Send it again" row on Check your email), never above a field, and replace each other (never stack). They clear when the user edits the form or taps the button again. While the control's action is waiting (a countdown such as "Send again in 0:45"), the banner keeps its words but drops its action link; the action returns at 0:00. Each says what happened and what to do, with at most one action link ("Try again", "Send new").

## Pending note
The stand-in for a main action whose feature hasn't shipped: a 1px **dashed** muted box, 12px/14px padding, 18px calendar icon + 14px text, icon and text both muted (5.8:1 on paper light, 7:1 dark), "<Thing> arrives in a later update." Not focusable and not a button. Drawn on `P1-NotBuiltYet`.

## Focus ring
3px **ink** outline, 3px offset, on every focusable element (`:focus-visible` in `tokens.css`). Never signal. On signal-filled surfaces (the level-up screen, marked `data-surface="signal"`) it is on-signal instead, because ink on the dark-theme signal is under 3:1. The ring is always separated from the element by a paper gap, so it shows at 3:1+ against both the paper and the element's own ink border.

## Bottom nav
Phone only. 60px row, 2px ink rule above, paper fill, equal columns: 20px icon over an 11px label. Current tab: ink label at 700, icon stroke 2.4, a 3px **ink** bar along its top edge (`inset box-shadow`), `aria-current="page"`. Other tabs: muted label at 500. Each tab is a 44px+ target.

- Large text (`P1-NavReflow`): labels stay full size and visible; when one no longer has 8px each side in its column, the nav takes **two rows** of `ceil(tabs / 2)` columns in the same order (four tabs 2×2; five 3 + 2, last cell empty), a 1px rule between rows, the current bar on its own cell. Em container query on the nav: below 14em for four tabs, 17em for five. Never icons only, smaller labels or a sideways scroll. The e2e check: every label at least 8px from its neighbours and the screen edge at 320 · 200%, 360 · 150%, 412 · 100% and 320 · 100%; raise the number to the smallest that passes.

## Sidebar (laptop)
220–260px, 2px ink rule on the right. Wordmark (18/800) over a 2px rule, then 44px nav items (18px icon + 14px label). Current item: ink fill, inverse text, `aria-current="page"`. The sync pill sits at the bottom.

## Bottom sheet
Scrim (`--gh-scrim`) over the screen; sheet slides up with a 2px ink top edge, a 40×4 grab bar, title (22/700) + 44px close, then content with 16px gaps. `role="dialog" aria-modal="true"`. Esc and scrim tap close it.

On laptop every bottom sheet becomes the **right panel**: 400px wide, full height, 2px ink left edge, title row over a 2px ink rule with a 44px close, same content and order. A task sheet (Link to goal, Link habits) keeps the scrim and `aria-modal="true"`; Help is the one non-modal panel. Esc closes and returns focus to the control that opened it (`L1-LinkGoal`, `L1-Help`).

## Task row (M7)
≥60px. Left: a 44px button holding a 24px circle (2px ink; done = ink fill + tick, `aria-pressed`, aria-label "<Title>, high priority, due today" with parts that don't apply left out), top-aligned with the title. The rest of the row is a link that opens the task: title (15/600, up to 3 lines then an ellipsis; 2 lines on Today; done = muted + line-through), subline 12 muted ("<Project, else goal, else Inbox> · <due or done label>"), and a "High" tag (11/700, 1px ink border) at the right, which joins the front of the subline as "High" below 15.5em. Labels and order: `P2-TaskRows`.

## Section reorder row (M14)
Grip handle (drag) · name · up and down arrow buttons (44×44; disabled at the ends) · show/hide switch. Habits can't be hidden.

## Motion summary
| Moment | Duration | What happens |
|---|---|---|
| Tick | 120 ms | Box fills, tick draws, 10 ms haptic |
| Level-up haptic | 120 ms | 30 ms buzz, 60 ms pause, 30 ms buzz; Haptics switch only |
| Goal bar | 240 ms | Fill grows to the new value |
| Toast | 180 ms in, 4 s hold | Slides up above the nav |
| Weekly target hit | 400 ms | "N of N this week" turns signal |
| Level up | 600 ms | Full-screen card fades in |
| Reduced motion | 0 ms | All instant; haptics have their own switch |
