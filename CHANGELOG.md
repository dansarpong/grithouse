# Changelog

What each milestone added, newest first. The spec is `docs/plan.pdf`; the current version is 0.6.0.

## Open source

- AGPL-3.0-or-later license, a source code link and the version on Settings and Sign in, a Help answer, a self-hosting guide, and deployment settings from repository variables.

## Phase 2 review fixes

- The reminders sweep reads amount habits and sends only to known push services (at most 10 devices per account).
- The week start applies at once, and a cancelled change keeps the XP it earned.
- Quests and freezes cover a gap of several days; Today's level line shows the level name.
- Layout fixes from the design review: names are never cut, and the bottom nav reflows by the longest label word.

## M14: customization

- More > Appearance and names: light, dark or match-phone theme, four accents, compact spacing, a hub name, tab names, level names and mood words.
- A week start day that applies from the next chosen day; journal tags that rename and merge across encrypted entries.
- Switches that hide Tasks, Journal and Reading and Ideas (nothing is deleted).
- More > Today's sections (drag or arrows, hide, reset); Settings > Game as Off, Subtle or Full (Full adds a level card and XP on each row).
- More > Trends: weekly targets hit, check-ins and mood over 12 weeks, 6 months or a year, with a table view.
- Every preference belongs to the account; each device keeps a copy for its first paint.

## M13: Reading and Ideas

- Two simple lists, off by default (More > Appearance and names).
- Now, Next and Finished sections, items with a title and a note, move with Undo, reorder by arrows or drag, delete with Undo and Restore in Recently deleted.

## M12: achievements and weekly quests

- More > Quests: up to three optional quests picked each Monday from your own habits, tasks and mood; 50 to 100 XP each, never lost.
- More > Achievements: 18 milestones that give no XP and can't be lost; toast lines when a tick finishes a quest or unlocks one; a Today quest card at Game intensity Full.

## M11: quantity habits and goal types

- Amount habits (a target and a unit per day, `+` on Today, a Log sheet; a day is done at its target).
- Goal types Amount, Run and Mixed, chosen from one radio list in the goal editor, with their own goal pages, toasts and Help.

## M10: areas and streak freezes

- Settings > Areas (up to 8, a name and one of 12 icons); Today shows each area's score as a ring with a page behind it.
- A perfect week earns a freeze (up to 3) that covers a missed day in area scores and the perfect-week check only, with Undo.

## M9: reminders

- Per-habit reminder times and a Sunday review, delivered by Web Push from the Worker's every-minute cron.
- At most 15 minutes late, once a day, only when due and not done; a list of subscribed devices with Remove and Undo.

## M8: encrypted journal

- A passphrase set once (never leaves the device); entries are AES-GCM encrypted before they sync.
- Locks on close or after 15 minutes hidden; list by month with tag filters, "Edited on two devices" review, interruptible change of passphrase, +5 XP a day you write, plain-text export when unlocked.

## M7: tasks and projects

- Two-tap capture to an Inbox, Tasks tab (Inbox, Today, Upcoming, Projects), projects with progress and a goal, Today lists tasks due (+5 XP, +10 high priority).

## M6: results and export (Phase 1 done)

- Results: this week or last week, per-goal shifts, a habit table, the week's mood, and the Sunday review (+25 XP once per week).
- Settings > Your data exports everything on the device as JSON or a zip of CSVs, offline.

## M5: game and mood

- XP and levels derived from what you log, the level line, a one-tap mood scale, the tick toast's XP chip and buzz, the level-up screen and Welcome back after 7 days away.

## M4: goals

- Total and Consistency goals with linking, a progress line on Today, a goal page, achieve, drop, reopen and delete with Restore.

## M3: sync

- Data syncs between devices and survives offline edits (see the sync model in the README); a deleted habit waits 30 days in Recently deleted.

## M2: habits and Today

- Create, edit, archive and delete habits (daily, N times a week or set days, with a cue); tick them on Today or the 6 days before it, with a toast and Undo.

## M1: skeleton

- App shell, email sign-in, offline-capable PWA, the full data model and schema, CI and deploy.
