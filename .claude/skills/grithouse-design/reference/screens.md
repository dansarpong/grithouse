# Screens

Every screen, grouped by milestone (M1–M14 from the plan, P3 = Phase 3). Each heading is the board name: open `https://claude.ai/artifact/DVdWBVEd7nPGF7gPqbz2dS#artboard-<Board>`. Phone boards are 390 wide; a board taller than 844 is a scrolling screen.

Sample content on the boards (Workout, Get fit by March 19/48, and so on) is illustrative; real data replaces it. Copy that is not data is final.

---

## Page: Foundations

- **Main**: principles, colour tokens, type scale, space, lines, targets, voice and motion. Mirrors `tokens.css`.
- **Components**: every component at real size (see `components.md`).
- **States**: the three Game settings (Off, Subtle default, Full) on the same Today slice; offline; sync notices; errors.

---

## Page: Phase 1 · Core

### M1 · Sign in
**P1-SignIn**: wordmark top bar; H1 "Habits that move your goals."; email field (hint: "Pasting is fine. Only your email is stored, no name."); Primary "Email me a sign-in link"; privacy line pinned at the bottom. Email link only: no password, no passkey. Passkey sign-in returns when a backend supports it, drawn as on `P3-SignUp` (an "or" divider, then Secondary "Use a passkey" under the Primary).
**P1-CheckEmail**: back to Sign in; mail icon; H1 "Check your email"; "We sent a sign-in link to **<address>**. Open the email on this device and tap the link."; a note between 1px rules (alert icon): "The link only works in this browser, where you asked for it. Opened anywhere else, it’s used up and you’ll need a new one."; text links "Send it again" and "Use a different email". "Send it again" arrives waiting ("Send again in 1:00", Text-waiting style) because the server allows one link per address a minute, from the first send on. Footer "The link lasts 15 minutes and works once." On laptop the 2px column rule is the only rule above the note (no 1px rules there). Link-only in M1 (request #17): no code field, no paste field, no "code" wording. States on `P1-CheckEmailStates`.
**P1-TodayEmpty**: Today with no habits: H2 "Start with one habit you already half-do."; a dashed example row (not interactive, `aria-hidden`); Primary "Add a habit" → HabitEditor; Secondary "Set a goal first" → GoalEditor; tip about the "when" cue. Before the editors ship, the two buttons are replaced by the pending note (`P1-NotBuiltYet`).

### M1 · Sign-in states, help, sync, empty screens (design requests #1–#8)
**P1-SignInStates**: every waiting and error state for P1-SignIn and P1-CheckEmail: Sending, invalid email, offline, too many requests (waiting button with countdown), couldn't send, a link opened in a browser that didn't ask for it, and the screen-reader rules. Link expired and link used are on `P1-CheckEmailStates`. Strings in `copy.md`.
**P1-Help** / **L1-Help**: the Help sheet (phone) and panel (laptop), shown for Today. Text for every screen in `help.md`.
**P1-SyncStates**: the sync sheet in each pill state, plus the M1–M2 state before sync exists.
**P1-GoalsEmpty**: Goals with no goals: label "No goals yet", H2 "A goal gives your habits somewhere to go.", one line on finish lines, a dashed example goal (`aria-hidden`), Primary "Create a goal" → GoalEditor.
**P1-ResultsEmpty**: Results with no check-ins: the date label of the week Results would open on, full month names as on P1-Results ("30 November – 6 December"), H1 "Results", H2 "Nothing to count yet.", what the screen will show, a dashed skeleton table (`aria-hidden`), Secondary "Go to Today". Nothing reads as a miss.
**P1-CheckEmailStates**: link-only Check your email (request #17): sent again (with the "Send again in 0:45" wait), link expired, link already used, offline, couldn't send, and the reopen rule.
**P1-CodeStates** (later, not M1): ships unchanged once the sign-in email can carry a code (custom email sending). Until then build nothing from it. The 6-digit code on Check your email (request #16): entered, not all 6 digits, wrong code, expired, already used, too many tries (waiting button), offline, signing in, and the input rules.
**P1-SignInEmail** (later, not M1: M1 uses the auth provider's built-in email, which can't be changed): the sign-in email: subject with the code, wordmark, H1 "Sign in to GritHouse", an ink "Sign in" button (the link), "Or type this code" with the code at 44px, then lifetime and "ignore this email" lines and the footer. Build it as a table-based HTML email with inline styles and system fonts, plus the plain-text version in `copy.md`.
**P1-NotBuiltYet**: the not-built rule (SKILL rule 8): Today and Goals with the pending note in place of their buttons, Settings in M1 (Account and the footer only), and which Settings rows arrive in which milestone.

### M2–M5 · Today
**P1-Today** (interactive; press Play on the board): order from the top:
1. Top bar (hub name, sync pill, help).
2. Week strip (today selected).
3. Date label + H1 "Today" (48) with "N of M done" on the right.
4. Level line (game on).
5. Sunday only: signal banner "It's Sunday. Your week is ready to review." → Review (Results).
6. Mood scale "How's today?".
7. Section head "Habits · N today" and the habit rows, in the order the user set (default: by "when" time). Then a row of two Text actions: "+ Add a habit" (→ HabitEditor) and "All habits" (→ P1-Habits). Rows themselves are only a tick target. On a day with nothing due: "Nothing due today." / "Your habits are set for other days." (`P1-TodayM2`).
8. Footnote: "Missed a day? Tap it in the week strip to log it: any of the last 7 days. Nothing resets."
9. Bottom nav.
Ticking runs the toast logic in `components.md`. Habits not scheduled today don't appear. A times-a-week habit is listed every day of its week; any day's tick counts towards the weekly target.

**P1-TodayTick**: the moment after ticking a consistency habit that completes its weekly target: the row's count turns signal, its goal bar is signal, toast "Weekly target hit · Code for an hour → Ship GritHouse · 6/12 wks · +65 XP · Undo".
**P1-PastDay**: tapping Thursday in the strip: that day is selected; banner "Logging for Thursday 3 Dec · Back to today"; H1 "Thursday" with "3 days ago"; section "Scheduled that day" lists the habits under that day's schedule (schedule in force then, plan sync rule 4); rows show "counted in this week"; footnote with the last date it can be logged. Mood isn't shown in past-day mode.
**P1-MoodEnergy**: sheet after picking a mood, only when the day has no energy yet: the saved value as an ink square + word and the date; optional Energy segmented control (Drained, Low, Steady, Good, High; a tap saves, tapping the selected one clears it); Primary "Done"; privacy line with lock icon. Every other mood state is on `P1-MoodStates`; laptop panel `L1-MoodEnergy`.
**P1-WelcomeBack**: shown once on the first open after 7+ days without a check-in, never on an account with no check-in at all. Label "12 days since your last check-in"; H1 "Welcome back."; "Nothing was reset…"; "Still here" list (up to three active goals, most recently ticked first, then "N more goals", then the Level row; cases on `P1-WelcomeBackStates`); Primary "Pick one habit for today" → Today; Secondary "Log days I missed" → past-day mode on yesterday. Laptop `L1-WelcomeBack`.

### M2, M4 · Habits and goals
**P1-HabitEditor**: back; Name; Icon (8 options, ink-filled when selected) and Colour (7 habit colours); How often segmented (Daily / Times a week / Set days) with a stepper for the count (Times a week) or 7 day toggles (Set days, Mon–Fri on by default), and a caption saying what counts; "When will you do it?" field with hint; "Counts towards" checklist of goals + "+ New goal"; Primary "Save habit" pinned at the bottom. Editing: top bar "Edit habit", Primary "Save changes", text link "Archive habit" under it, and the caption gains the past-weeks sentence. All states, errors and the archived view are on `P1-HabitEditorStates`.
**P1-LinkGoal**: sheet from the unlinked chip: goal checklist (active goals only) with type and count; the counts-from-today caption; Primary "Link goals" / "Link 1 goal" / "Link N goals"; "+ New goal"; "Not now". States on `P1-LinkStates`, laptop panel `L1-LinkGoal`.
**P1-Goals**: H1 "Goals" + ink + button; segmented filter Active / Achieved / Dropped with counts; goal blocks: name + status tag, meta line (type · one date, see `P1-GoalsListStates`), big count + unit (the goal's Unit, else "ticks"; Consistency "weeks"), 4px bar, "Fed by …" or the "No habits feed this yet · Link a habit" prompt. No area until areas ship.
**P1-GoalDetail**: back; status tag + type (no area until areas ship); H1 goal name; rule sentence ("Each tick adds 1. Ends …"); big count 72/800 over a 8px bar; three facts: To go, Weeks left, Pace needed; per-week column chart for Total goals (last 8 weeks, ticks from every habit that feeds it, dashed line at the pace needed, this week in signal; Consistency uses the Weeks grid, `P1-GoalDetailConsistency`); "Fed by" rows; "What moved it" log, latest first, with "logged Fri" for back-dated ticks; Secondary "Edit goal" and "Mark achieved"; text link "Drop this goal".
**P1-GoalEditor**: Goal; How habits count segmented (Total / Consistency) with a two-cell explanation (what it adds up + a worked example); "Habits that feed it" checklist (under Consistency each row says what makes its week count); Target (7em box, the unit word beside it) and Unit (Total only); Starts / Ends as native date inputs, both optional; "This goal" read-back (`aria-live="polite"`, P1-GoalEditorGuide); Primary "Create goal". No note about later goal types (rule 8). No Area until areas ship. Editing, errors and the rest on `P1-GoalEditorStates`.

### M2 · All habits, editor states, Today before goals (design requests #19–#23)
**P1-Habits**: "All habits", from Today. Back to Today; H1 "Habits" + ink + button (→ HabitEditor); "Active · N" rows (colour mark, name, "<schedule> · <cue>", chevron → editor); "Archived · N" rows ("Archived Wed 2 Dec · check-ins kept" → the archived editor); footnote. Bottom nav: Today current. With every habit archived, the Active head stays without a count, over plain text between rules: "No active habits." / "Add one with +, or open an archived habit to bring it back." (`P1-HabitEdgeStates`, slice 07; same on L1-Habits).
**P1-HabitEditorStates**: Daily, Set days and Times a week captions; no days picked and empty name errors; the editing foot with "Archive habit"; an archived habit (banner, Primary "Unarchive habit", which validates, saves any edits, then unarchives, "Delete habit" once Recently deleted ships); archive, unarchive and delete toasts.
**P1-HabitEdgeStates**: Today when every habit is archived (first-run content plus "All habits · N archived": centred under the buttons on phone; on laptop in the buttons' row, left-aligned after them); save and archive failures (banner above the control that retries, form kept); a failed Undo on the archive toast (not-saved toast with an "All habits" action); "GritHouse can’t open your data in this browser." replacing the whole screen with one "Try again"; day toggles at 200% text (4 + 3).
**L1-Habits**: laptop All habits: sidebar (Today current), "‹ Today" over H1 "Habits" (56) with the ink + button and Help at the end of the title row, 2px rule, then the Active and Archived lists and footnote in one column (max 720px). No aside.
**P1-TickFailed**: Today after a tick that couldn't be saved: the box back to empty, the count unchanged, the error toast above the nav.
**P1-TodayM2**: the end-of-list actions; the tick and target-hit toasts before goals exist; nothing due today; a past day with nothing scheduled.

### M3 · Sync edge states, Recently deleted, large text, laptop Settings (design requests #31–#36)
**P1-SyncEdgeStates**: first sync, server not answering ("Next try"), clock more than a day off, changes the server won't take ("Synced · N not sent"), offline with nothing waiting, signed out with changes waiting (info banner on Sign in, address filled in), and the Settings Sync row in each state.
**P1-DeletedStates**: nothing deleted; "N days left" / "1 day left" / "Last day", counted down to the purge; restored toasts, with no Undo (row leaves, habit returns exactly as it was); the Settings row; delete, Undo-on-delete and restore failures; Restore on a habit already purged (row leaves, a not-saved toast with no action, focus as after a restore). "Delete habit" lives only in an archived habit's editor.
**P1-SegmentedReflow**: segmented controls at 320px and 200% text, stacked one button per row: the Goals filter, goal type (its two explanation cards become the buttons), How often, Energy, the mood scale (#76, below 14.5em); and the table of where each control stacks (spec in `components.md` › Segmented control).
**P1-NavReflow**: the bottom nav at large text: four tabs in two rows at 320 · 200%, one row at 360 · 150%, the Phase 2 five tabs as 3 + 2, and the table of where it wraps.

**P1-ScreenLoadStates** (#65–#67): a screen whose download fails after the one silent reload (offline at the failure: no reload, the offline state at once). Full screens replace the whole page (wordmark row only: no nav, sidebar, sync pill or Help), with an alert icon, an h1 that takes focus, the line, Primary "Try again" (reloads the same address) and, when signed in, Secondary "Go to Today" (goes to `/`) and "Nothing you’ve logged is affected." Signed out (Sign in, Check your email): Try again only. Offline copy when `navigator.onLine` is false at the failure, the other copy otherwise. A sheet (Help, link sheet) opens anyway with its title and ×, and shows a `role="alert"` message and Primary "Try again" (focus goes there). A sheet never reloads by itself (#66): Try again fetches its code again in place (busy "Trying again…"), leaving the form behind untouched. If that fails while online, the message becomes "This still couldn’t load." with Primary "Reload page" and Secondary "Close", and the line warns when the screen behind holds unsaved input (a new or edited habit or goal, or an email typed on Sign in). Offline, every try keeps the offline message and Try again. Laptop panels show the same block. Tab title "Couldn’t load · GritHouse". Never DataError. **L1-ScreenLoad**: laptop: 64px wordmark header with a 2px rule, the block at the left (max 560px, h1 40px), buttons side by side at content width.

**P1-MoodStates** (#68, #73): mood set with "Add energy" or "Energy · Steady" at the right of the title row (opens the Energy sheet, titled "Energy"); another mood tapped (replaced at once, energy kept, no sheet or toast, live message); the selected mood tapped (cleared, energy button goes, no toast or Undo); mood not saved (scale goes back, error toast as `P1-TickFailed`); a failed clear ("Your mood is still Good"); energy not saved (banner directly above the control in the sheet). XP: +5 for the day's first mood, once; changing or clearing never moves it.

**L1-MoodEnergy** (#69): the Energy sheet on laptop is a right panel like `L1-LinkGoal` (400px, scrim, focus trapped). On close, focus returns to the mood button just picked, or to the energy button that opened it.

**L1-LevelUp** (#70): fills the whole window (sidebar included), signal ground: 64px top bar with "LEVEL UP" and close across the width, then a centred column (max 640px, text left-aligned): 280px number, name 40/800, the XP sentence (18px), "Back to today" (content width) and "Change game settings" side by side. Focus starts on the heading (see Level-up screen in `components.md`). Esc closes; focus returns to the tick that caused it.

**P1-WelcomeBackStates** (#71): Still here with many goals (three, then "2 more goals", then Level), one goal, no goals (Level only), game off (no Level row), game off with no goals (section left out). **L1-WelcomeBack**: sidebar (Today current); a full-width title row (label over H1 72, Help at its right end, 2px ink rule under it, as on `L1-Settings`); below it the sentence and buttons on the left, Still here on the right (max 400px).

**P1-GameLargeText** (#78, #80): Level up and Welcome back at 320 · 200% (number sized to the screen, focus on the heading, display H1 capped at 17vw, wrapped buttons left-aligned, Still here values under their names below 15.5em, wrapping only at " · "); and the tick that levels up: its toast waits behind the Level-up screen and appears, with its full hold, when the screen closes.

**P1-GameOffStates** (#72, #74): Settings › Game with the layer off (Celebrations and Haptics stay usable; Celebrations' line drops level-up); the tick toast with no XP chip, which is also how a second tick of the same habit and day looks with the game on (no new XP, no line about it); a Settings switch that fails to save goes back and shows the not-saved toast (dock above the nav; fixed at the window's bottom on laptop), never a line under the row.

**P1-LevelUpStates** (#75): the level-up sentence in every case: "<XP> XP. It came from <parts> over <N> days. XP never goes down." Total XP at that moment with a thousands comma; parts that earned anything, in order ticks, weekly targets, mood check-ins, weekly reviews (later milestones append theirs); counts agree with their nouns; zero parts left out; "A and B", "A, B and C"; a one-day span reads "It came from <parts>, all today." The name shows on every level-up. After a mood pick it waits for the Mood saved sheet to close. Two levels at once show the highest. Celebrations off or reduced motion: opens without the fade. Level-up haptic: 30 ms, 60 ms pause, 30 ms, on the Haptics switch only. Game off: never.
**P1-GoalReflow**: goal screens at 320px and 200% text: a Goals list card (tag under the name), the editor (the two type cards as the buttons, Target / Unit / Starts stacked), Fed by rows (figure under the habit), per-week chart labels at three widths, and the table of where each moves.
**P1-ReflowStates**: the reflow rule at 320px and 200% text: the top bar with the pill on its own line under the label and Help; the delete toast and a not-saved toast with Undo or the action link on a line of its own, right-aligned; Recently deleted rows with Restore under the name and meta; Settings list rows whose value joins the subline ("Synced · 2 min ago", "Kept for 30 days · None", #77). Spec in `components.md` › Reflow at large text.
**L1-Results**: sidebar (Results current); title row: date label over H1 (56), prev/next then Help at the right, 2px rule. Below, two columns that wrap: summary + table (flex 3, max 720px) and an aside (flex 2, max 400px) with Mood then the footer.
**P1-ResultsReflow**: the habit table keeps Habit / Days / Target columns (Days 3.5em, Target 4.5em) while the table box is at least 18em wide (container query on its em width). Below that each row stacks: name at full width, goal line, then "4/5 days · Hit" (tick) or "4/5 days · 1 short" (muted); the header row is `display: none`; the colour square sits in its own column, aligned to the name's first line. Words wrap at spaces only. The empty skeleton follows the same switch.
**L1-ResultsEmpty**: sidebar (Results current), L1-Results' title row (date label, H1 "Results", Help, 2px rule, no prev/next), then one column (max 560px): H2, line, dashed skeleton, content-width Secondary "Go to Today".
**P1-GoalReadBackCases**: every remaining "This goal" case (#90–#92): Total with a start, start only, end passed (warning), target reached; Consistency with no start (new: from this week; editing: counted so far, weeks left, spare), start with no end; bad dates; cut-week and warning lines together; one-week goals; large numbers; one-set-day habit rows; "Any day counts.". Consistency with no start in every edge case, dates without weekday, end today, end passed and reached (#113).
**L1-Toasts**: laptop toast position (#93): bottom-left of the main column on every screen, 16px up, list-column width at most 480px; beside the goal pane, an editor aside, a right panel; waits for a modal panel (Link, Mood saved, Confirm, Picker) to close, error toasts too; beside a right panel or the non-modal task panel, capped with 40px to the panel; 200% grows upwards (#115).
**P1-LoadingStates**: waits (#94): nothing for 300 ms, then only what is known. First open: the wordmark row from index.html CSS. A screen's first visit: the old screen stays, then the new title row. A sheet/panel opens at once with its title, body empty. Today's first sync: "Getting your habits…" until rows arrive. No spinner, no skeleton. Sheets and panels open at once; the title row after 300 ms shows the item's own name (editors: top bar with Back); a failed first sync online keeps the Getting line, never the empty Today (#116).
**P1-NotFoundStates**: not found (#95): unknown address, a deleted habit or goal (→ Recently deleted, row focused), an unknown or other account's id. Signed out goes through Sign in and back; during a first sync the title row waits for it. Laptop: the same in the main column, no tab current. Signed out: the wordmark row, no nav (laptop a 480px column at the top left). /index.html is Today; one button per state (#114).
**P1-UnarchiveStates**: Unarchive with edits (#96): one write for edits and unarchive; validation as Save; "Unarchiving…"; toast "<Habit> is back on Today"; one failure banner above the Primary, nothing saved.
**P1-UpdateStates**: new versions (#97): reload only with no editor, sheet or focused field, when the tab is hidden or Today has been idle 60 s; nothing announced; after 24 hours waiting, a Today banner with Update (past-day mode too, not on the first-run Today; laptop top of the list column). Input means a pointer, key, wheel or touch anywhere; any open editor blocks, edited or not (#117).
**L1-PanelStates**: laptop panels (#98): Sync and its edge states, a sheet that can't load, in the right panel (min(400px, 100%), non-modal unless a task panel); Export stays in its Settings row.
**L1-EditorStates**: laptop states (#99): every phone state applies inside its laptop layout; banners span their column; focus main → aside → panel; the read-back aside stays sticky through errors and drops under the form at 200%.
**L1-Settings**: laptop Settings: sidebar (Settings current), H1 "Settings" (56) with Help at the right end of a full-width title rule, then P1-Settings' sections in one column (max 720px). Laptop differences: Export's JSON and CSV are content-width buttons at the right of their row; Celebrations says "your device"; the Haptics row is left out on any device that can't vibrate (no `navigator.vibrate`). The Sync row opens the sync side panel; Recently deleted opens L1-Deleted.
**L1-Deleted**: laptop Recently deleted: "‹ Settings" over H1 "Recently deleted" (56) and Help on the same full-width title rule as L1-Settings and L1-Habits, then the intro line, the rows (Restore at the right) and the footnote in the 720px column. Habits only until goals ship.

### M4 · Goals: editor, detail, list, tick toasts, linking, delete (design requests #41–#46)
**P1-GoalEditorStates**: editing (top bar "Edit goal", "Save changes"; type locked once anything has counted), errors on Save (name, target 1–1,000,000 whole, end before start, a half-typed date ("Finish the date, or clear it."), a date outside 2000–9999; focus the first invalid: Goal, Target, Starts, Ends), native date inputs (both optional: empty Starts counts from each link, empty Ends means no end date), Target hints and Unit by type, save failures, "Habits that feed it" with no habits. No Area field.
**P1-GoalEditorGuide**: #89. The "This goal" sentence for every case (Total with and without an end, editing, nothing linked, target not yet valid; Consistency with spare weeks, none to spare, more than the dates hold (a warning line with the alert icon that doesn't block Save), no end, dates that cut a week); habit rows' weekly-target sublines; 320 · 200%. Weeks counted = Monday–Sunday weeks the dates touch. Pace = to go over whole weeks left, this one included, one decimal.
**L1-GoalEditor**: L1-HabitEditor's layout: "‹ Goals" over H1 "New goal" and Help; form column in the phone's order (Goal, type, Habits that feed it, Target + Unit, Starts + Ends, Primary) and "This goal" in the aside (max 400px, sticky at the top).
**P1-GoalDetailConsistency**: a consistency goal: rule sentence, count in weeks, facts To go · Weeks left · Spare weeks, the Weeks grid (one square per week of the goal: ink counted, muted outline not counted, signal outline this week, dashed ahead; signal fill if this week has counted), Fed by, What moved it by week ("w/c 30 Nov · Code for an hour · 4 of 4 · +1 → 5"). **A week cut short** by the link, the start date or the end date asks only for the days inside it: the due days in that part of the week, or for "times a week" the target but never more than the days left; a part-week with no due day can't count, and its Fed by row reads "Counts from next week" (never "0 of 0"), or "No due day before it ends" in the goal's last week, cut by its end date. On the goal page, Fed by and What moved it show the goal's figure for that week with " · from Thu" / " · to Wed" ("4 of 4 · from Thu"); Today and the habit keep the habit's full week ("4 of 5"). The "times a week" cap is never pro-rated: linked on a Sunday, one tick counts that week. Its square fills like any other (`P1-GoalDetailStates` 11). Achieving or dropping never cuts a week: the closing week counts only if its target was already met by that day.
**P1-GoalDetailStates**: Not started (start ahead; nothing counted yet), no habits feed it, target reached (banner "You’ve reached your target of 48 workouts." + Mark achieved in place of the facts; the same sentence once the count is past the target; while it shows, the actions row drops its own Mark achieved and keeps Edit goal and Drop this goal, phone and laptop pane alike), Achieved and Dropped (counting stopped that day; Reopen goal; Dropped adds Delete goal), end date passed, end before start (after two offline edits merge: a banner with "Edit goal" replaces the facts; the actions row drops its own Edit goal; empty Fed by reads "No habits feed this yet." / "Link one now; its ticks count once the dates are fixed." with "Link a habit"; a linked habit's row reads "Not counting"), no end date (Running and Average/Counted facts), the last week before the end, and an achieved or dropped goal with no habits ("No habits fed this." / "Reopen the goal to link one.", no link). Rule sentences and units in its Rules.
**P1-GoalActions**: Mark achieved, Drop and Reopen act at once with a toast (Undo on the first two), their failures (banner above the control) and failed Undo (toast with no action, Reopen goal is the retry); "What moved it" shows 10 then "Show 10 more"; "This goal isn’t here." for an unknown id.
**P1-GoalsListStates**: empty Achieved, Dropped and Active filters (plain text between rules), Achieved and Dropped blocks (closed with no habits: "No habits fed this", no link), the meta line (type · achieved/dropped date, else starts, else ends/ended, else no end date), count and unit. List order: Active by end date then name, closed goals newest first.
**L1-GoalsEmpty**: laptop with no goals: one column with the P1-GoalsEmpty content and a content-width "Create a goal". A filter with nothing in it shows its line in the list column and leaves the pane out.
**L1-GoalDropped**: after Drop on laptop the pane keeps showing that goal (now Dropped, with Reopen goal and Delete goal) until another is picked; the toast sits under the list column.
**L1-GoalDeleted**: after Delete goal on laptop the filter stays on Dropped and the pane opens the goal that took the deleted one's place in the list (the one below it; the one above if it was last), selected, with focus on its list row. **L1-GoalDeletedLast**: when no dropped goal is left, the list column shows "Nothing dropped." (as `P1-GoalsListStates` 02), the pane is left out, Help stays at the top right and focus moves to the Dropped filter button. Both keep the delete toast with Undo; Undo puts the goal back in the list and opens it in the pane.
**P1-TickGoalStates**: tick toasts for two goals, a tick no goal counts, reaching a target, a back-dated tick, a consistency week already counted, total + weekly target. Spec in `components.md` › Tick toast.
**P1-LinkStates**: link save failed (banner in the sheet), no goal to link ("New goal" with this habit checked), nothing picked ("Pick a goal to link, or tap Not now."), the three counts-from-today captions, a habit linked only to a closed goal (muted "Also linked to …" line; unlinked chip on Today), and the Link habits sheet opened from a goal.
**L1-LinkGoal**: the link sheet as the laptop right panel, with scrim.
**P1-GoalDeleteStates**: "Delete goal" only on a dropped goal; delete toast with Undo (phone returns to Goals › Dropped; laptop: `L1-GoalDeleted`); goals and habits mixed in Recently deleted with the new footnote; restored toast; delete, Undo, Restore and purge failures (habit versions with the goal's name).

### M5–M6 · Game, results, settings
**P1-LevelUp**: see Level-up screen in `components.md`. Laptop `L1-LevelUp`.
**P1-Results**: H1 "This week" (Sunday) or "Last week" with date range and prev/next week buttons; ink summary block "A goal-consistent week · 3 of 4 linked habits hit their weekly target" + what moved which goal; table Habit / Days / Target (Hit with tick, or "N short" in muted, never red); Mood row of 7 squares (logged = ink with the value, missing = dashed "–") + a one-line note; footer "Reviewed on Sunday · +25 XP" + Export link. The goal-consistent summary is the plan's main metric for the user.
**P1-ResultsStates**: which week opens (Sunday: the week ending today, "This week"; Monday–Saturday: the week that ended last Sunday, "Last week"; older "N weeks ago"; no part-week view). Next on the newest week and Previous on the first week with a habit: rule-coloured border, muted chevron, `aria-disabled="true"`, still focusable, 44px. Review: opening a week's Results from its Sunday through the following Saturday records it once (+25 XP); older weeks can't be reviewed. No linked habit: the block reads "Your week" and counts every habit; no habit: the block goes, table head + "No habits ran that week.". Habits listed: every habit scheduled that week and not deleted (archived ones included), Today's order. The Sunday banner goes once that week is reviewed. Loading: title row and buttons at once, the rest swaps in when read, no spinner or skeleton; stepping keeps the old week until the new one is ready.
**P1-ExportStates**: tapped button "Preparing…" with the sync icon (`aria-busy`), the other `aria-disabled`; success toast "Export ready" + file name, no Undo; failure banner above the buttons (`role="alert"`, cleared by the next tap). Files hold everything on the device, tombstoned rows included. JSON: one file, one array per table. CSV: a zip with one CSV per table, each with its own columns. Buttons stack below 15.5em of row width. Works offline.
**P1-Settings**: Game (Game layer switch, Celebrations, Haptics); Your data (Sync: sub-line = the pill's words, right = Last synced, opens the sync sheet; Export everything as JSON or CSV; Recently deleted: "Kept for 30 days", right = count or "None"); Account (email, Sign out); privacy line + version. Rows appear as their features ship: M1 Account; M3 Sync and Recently deleted; M5 Game; M6 Export. "Week starts on" is not in Phase 1: weeks run Monday to Sunday until M14 customisation (P2 Names). A section with no rows yet is left out (`P1-NotBuiltYet`).
**P1-Deleted**: Recently deleted list with the days left and Restore buttons; restoring brings back check-ins and schedule. Habits only until goals ship (same rows as L1-Deleted).

### Laptop
**L1-Today**: sidebar (GritHouse, Today, Goals, Results, Settings, sync pill at the bottom) + main: list column (date, H1, help, week strip at max 520px, habit rows) and aside (Sunday banner, level line, mood, "Goals this week" goal lines).
**L1-Goals**: master-detail: goal list on the left (selected = ink fill) and the full goal detail on the right. The pane's title row has the tag, meta and H1 on the left and Help at the right end; the actions (Edit goal, Mark achieved, Drop this goal) sit on a row under it. Under the count and bar, Per week and What moved it share a grid, `repeat(auto-fit, minmax(min(260px, 100%), 1fr))` with a 32px gap: side by side at 1280px (about 261px, 16.3em each), stacked when the pane is narrower. The chart follows the 19em rule at its own width, so beside What moved it "23 Nov" is hidden. The sidebar is `flex: 1 1 220px` between 200 and 260px (220px at 1280).
**L1-TodayEmpty**: laptop first run: the P1-TodayEmpty content in the list column (buttons side by side, not full width) and an aside "How it works" with three numbered steps.
**L1-Help**: see M1 above.
**L1-HabitEditor**: sidebar (Today current) + main: "‹ Today" link over H1 "New habit" (56) and Help, 2px rule; form column (max 560px: Name, Icon and colour, How often, When, Primary "Save habit") and an aside with "Counts towards". The aside wraps under below about 900px.
**L1-PastDay**: L1-Today's layout in past-day mode: header ("3 days ago", H1 "Thursday", "1 of 4 done", Help), the week strip with that day selected, the past-day banner, "Scheduled that day" rows and the footnote. The aside keeps only "Goals this week"; mood, level and the Sunday banner belong to today.
**L1-SignIn** / **L1-CheckEmail**: signed out, no sidebar. A 64px header (wordmark left, Help right, 2px ink rule), then two columns: the H1 at 72px (64px on Check your email) with its line on the left (7fr), and on the right (5fr, max 440px, under a 2px ink rule, bottom-aligned with the text) the form on Sign in, or the browser note and the two text links on Check your email. The phone's footer line (privacy, or the link lifetime) runs full width at the bottom over a 1px rule. Check your email puts a 44px "‹ Sign in" link above the mail icon. Below about 900px the columns stack. Same copy as the phone boards. The M1 laptop boards (`L1-TodayEmpty`, `L1-Help`) show the pill as "Saved on this device"; `L1-Today` and `L1-Goals` show "Synced" because they're drawn after sync ships.

---

## Page: Phase 2 · Daily use (M7–M14)

Nav at M7: Today · Goals · Tasks · Results · Settings (`P2-NavM7`; three over two below 20em). From M8: Today · Goals · Tasks · Journal · More (Results and Settings move into More; the laptop sidebar keeps them as items under a rule). The capture + joins the top bar.

### M7–M10 · Today grows
**P2-Today**: Phase 1 Today plus, in this default order: area rings row after the level line (M10); quantity habits use the stepper (M11); "Tasks due · N" section after habits (M7); freeze prompt when a recent day was missed and a freeze is available (M10); "Edit Today's sections" link at the end (M14).
**P2-Capture**: drops from the top: textarea (18/600), opens empty with the placeholder "What needs doing?", chips Today / Tomorrow / High priority / Project, Primary "Add to Inbox" ("Add to <Project>" once one is chosen). Two taps from anywhere: + then Add. Every state and the laptop dropdown: `P2-CaptureStates`.
**P2-Tasks**: segmented Inbox / Today / Upcoming / Projects; task rows; projects with done/total, bar and parent goal.
**P2-Project**: parent goal link, H1, done/total + bar, Open and Done sections, "Add task".
**P2-NavM7**: the five-tab nav for M7 and its 20em reflow (#100).
**P2-TaskRows**: task row states (done = filled circle + muted struck title; focus; High tag), due labels ("Due today", "Due tomorrow", "Due Thu", "Due Thu 17 Dec", "Due 4 Jan 2027"; earlier days the same, sorted first, never "overdue"), done labels, aria names, 3-line clamp, High joins the subline below 15.5em; a done task stays in place until the day ends, then lives on its project's Done list or the Inbox tab's collapsed "Done · N" (#101–#102).
**P2-TasksDueStates**: Today's "Tasks due · N": earlier days first, then today; no "Due today" in this section; at most 5 then "All N in Tasks › Today"; hidden when empty and in past-day mode; 2-line titles; laptop aside after Mood (#104).
**P2-CaptureStates**: capture empty (Add aria-disabled), chips (Today/Tomorrow exclusive, tap again clears), project picker inside the box, "Added to Inbox" toast with Undo, counter from 450, failure banner, offline silent, laptop dropdown under the + (480px, Esc returns focus), large text (#105).
**P2-TasksM7**: the Tasks screen at M7 on its Today tab: "Earlier" then "Today".
**P2-TasksTabs**: the four tabs (Inbox: no project and no goal, newest first; Today; Upcoming grouped by day for 13 days then "Later"; Projects with "N of M done" and "Done and archived · N"), empty lines, segmented stacking below 24em, automatic order (no manual reordering in M7) (#103).
**L2-Tasks**: laptop Tasks: sidebar (Tasks current), title row with + and Help, tabs (max 560px), list (max 720px), the task editor in a 400px right panel.
**P2-TaskEditor**: the task editor: done circle beside the Title, Due (None / Today / Tomorrow / Pick a day), High priority switch, Project and Goal rows (goal "From its project" when in one), Notes, "Save task", "Delete task".
**P2-TaskEditorStates**: fields, pickers (radio lists with None), errors ("Give the task a title."), save failed, the Notes-only unsaved guard ("Leave without saving?"), a done task, deleted project or goal ("Its project was deleted."), no swipe, the Inbox rule, laptop panel (#106).
**P2-ProjectStates**: New project and Edit project (Name, Goal, Status Active / Done / Archived), project page with no tasks ("0 tasks yet"), all done (banner "Every task here is done." → Mark project done, no auto-complete), goal gone; tasks don't move goal progress until M11 (#107).
**P2-TaskDeleteStates**: delete a task at once with Undo; delete a project after a confirmation that names its tasks, which are hidden with it and restored with it; Recently deleted rows for tasks and projects (#108).
**P2-TaskTickStates**: the task tick toast ("<Task> done", the project's new count or the goal, +5 / +10 XP once per task ever), no chip on a repeat, Undo, no toast on unticking, not-saved toast, game off (#109).
**P2-TaskGapStates**: the small M7 cases: project save, delete and restore failures; task and project not found or deleted (and deleted on another device while its editor is open); the delete sheet for 0 and 1 tasks; Restored toasts; Tasks due on the first-run Today; a laptop task opening in the right panel over a project page; Captured labels past 6 days (#111).
**P2-Area**: big ring + H1 area; one-line definition; contributing habits with this week's count and a bar; last 6 weeks as squares (current = ink).
**P2-Freeze**: sheet "Use a freeze on Friday?": freezes left ("You earn one for each perfect week, up to 3."); the day counts as covered in this week's area scores and the perfect-week check for the habits due that day (named); "Nothing is marked done. Your XP, goals and Results stay as they are."; Primary "Use 1 freeze"; text link "Log Friday as done instead".
**P2-FreezeStates**: what a freeze does (whole day, scores only), earning (perfect week, toast, cap 3), which days (yesterday to 6 days ago, due and not done), the Today prompt and balance row, Undo and failure, the reversed-spend banner, laptop panel and large text (#145–#147).
**P2-FrozenDay**: a covered day on the week strip (snowflake), the past day banner, Results line, area page line; goals and XP untouched (#151).
**P2-Areas**, **P2-AreaStates**: Settings › Areas: list with up/down, New/Edit area (name up to 30, 12 icons), errors and duplicates, delete (habits and goals keep no area until restored), empty, up to 8 (#148).
**P2-AreaPicker**: "Area" row in the habit and goal editors opening a picker (No area, areas, New area); no area counts in no ring; a goal's area starts as its first habit's (#149).
**P2-AreaRings**: rings in four columns (two rows up to 8), "–" when nothing is due, 0 and 100, hidden with no areas, two columns below 20em, laptop eight across; the area page with no habits, which habits count, part weeks, the last 6 weeks with empty squares (#150) and a solid “–” square for a week with nothing due (#162); route /areas/<id>, title "<Area> · GritHouse", "Edit areas" at the end of the page (the only link to Areas from it), deleted or unknown area (#159).
**L2-Area**: the area page on a laptop: Back "Today", the laptop H1 (kicker "This week · resets Monday") with Help, one 640px column (ring and line, Making up the score, Last 6 weeks, Edit areas), sidebar with Today current (#159).
P2-AreaStates 09–10: restoring an area at 8 areas (not-saved toast) or onto a taken name (restored as “<Name> 2”) (#162).
**P2-AreaAnswers**: behaviours confirmed for #161: × on the freeze prompt is per device, judging and earning a perfect week, the toast at 3, Undo as an "unspent" event, a goal's area following its first checked habit, where taps on areas go; and #163: the area restore toast, the covered day's name in the strip, freeze Help inside Today's Help, silent earning with the Game layer off, score rows that aren't links, the area beside a goal's status (icon and name, no border), Edit area's Back; and #164: the area page uses the shared title row on phone too (ring beside the definition line), habits asked nothing aren't listed, the picker's limit line, dated week labels, a deleted area shown nowhere.

### M8 · Journal
**P2-Journal**: H1 + Lock and New entry buttons; lock line "Encrypted on this device before it syncs"; tag filters; month headings; entries (date label, title, 2-line excerpt, tags and mood).
**P2-JournalEntry**: borderless title input with a 2px rule, body textarea (16/1.6), removable tag chips + "+ Tag", "+5 XP earned today", Delete; the date label is a button that changes the date. Saves on every pause; the status reads "Saved, encrypted".
**P2-JournalLock**: first use: set a passphrase twice, warning box "If you forget it, your journal is lost.", required acknowledgement checkbox, Primary "Turn on journal".
**P2-JournalConflict**: two versions: current (2px ink frame) and the other device's (dashed); Primary "Keep current", Secondary "Use the other version", text "Keep both as separate entries"; cards labelled "Current · this device" / "Other version · another device" with date and time.
**P2-JournalUnlock**, **P2-JournalUnlockStates**: the locked Journal tab (count only, passphrase with Show, Unlock, "Forgot your passphrase?"); Unlocking busy until 20 entries are readable; wrong passphrase (no lockout); locks on close/reload or 15 min hidden, Lock now in the header; a locked entry link; a new device; before the key check arrives; passphrase changed elsewhere; Start again (type "delete") with busy and failures (#118, #119).
**P2-JournalLockStates**: set-a-passphrase states: under 8 characters, not matching, Show, unticked box, Turning on…, needs a connection once, failed, turned on (toast, empty journal), laptop and large text (#120).
**P2-JournalSettings**, **P2-JournalSettingsStates**: Settings › Journal (Change passphrase, Turn off journal); change with re-encrypting count, interrupted (Finish banner), changed toast; turn off (type "delete"); export lines; the Settings row (#125).
**P2-JournalListStates**: empty, months and order, untitled/long/RTL rows, tag filters (7 + "More tags · N"), a filter with nothing left, an entry that can't be read, the two-devices marker, loading and "Show 50 older" (#121).
**P2-JournalEntryStates**: new entry, status line, title/body only, 300,000-character limit, date change (backdating), delete and restore, deleted elsewhere and not found, XP line (+5 once a day), Back and locking (#122, #127).
**P2-JournalTags**: inline tag field with suggestions, limits (30 characters, 10 per entry), case and duplicates, removing, large text; tags are encrypted with the entry (#123).
**P2-JournalConflictStates**: the Review banner, version labels, Show all, the three outcomes with toasts, three or more versions, an unreadable version, locked/laptop/large text (#124).
**P2-NavM8**, **P2-MoreM8**: phone nav Today · Goals · Tasks · Journal · More; More at M8 (Weekly results; Game, data and account); laptop sidebar Today, Goals, Tasks, Journal, rule, Results, Settings; page titles; capture on the list only (#126).
**P2-JournalFailures**: loading, a browser that can't encrypt, a key check from a newer version, a damaged key check, storage, signed out, not found (#128).
**L2-Journal**, **L2-JournalStates**: laptop list column (360px) beside the writing column (680px text); forms alone in the main column; review cards side by side; new, empty, delete, focus order, below 1000px (#129).

### M9, M11–M13
**P2-Reminders**: iPhone Home Screen banner; per-habit rows (name, cue, time button, switch); "Sunday review nudge" switch (Sunday 19:00). Reminder text never mentions misses.
**P2-RemindersM9**, **P2-MoreM9**, **L2-Reminders**, **P2-NavM9**: Reminders at M9: More › Settings row "Reminders" ("N on" / "Off"), route /reminders, Back "More"; laptop sidebar lower group Results, Reminders, Settings, the screen one 640px column. "Reminders on this device" switch, Habits rows (schedule · cue, native time box, switch), Weekly "Sunday review" row, the no-miss line (#134). P2-Reminders stays the M14 picture.
**P2-ReminderRowStates**: the row, the native time input, "Set time" (switch on sets 09:00), not-saved toasts, no habits, live habits only, long names, below 15.5em the time and switch drop under the text (#135).
**P2-ReminderPermission**: no pre-prompt screen; one note at the top for this device: not answered (Allow), blocked (How sheet per browser), couldn't set up (Try again), offline, browser can't; the device switch; quiet re-subscribe (#136, #138).
**P2-ReminderIPhone**: the Home Screen banner (iPhone/iPad outside the installed app, not dismissable, switches usable), the How sheet's three steps, iOS too old (#137).
**P2-ReminderNotification**: title = habit, body = cue ("Due today." without one), Sunday "Your week is ready to review." / "See how each habit did this week.", house-mark badge, no actions, tap opens Today on the habit or Results; send rules (once a day, due and not done, 15-minute late limit, no snooze); the Sunday review rules (#139, #140, #143).
**P2-HabitEditorReminder**: "Remind me" switch and Time under the cue in the habit editor; the device line; archive and schedule (#141).
**P2-ReminderDevices**: "Devices that get reminders" list with Remove and Undo; sign-out removes a device (#142).
**P2-GoalTypes**: the early picture of the five types (Streak renamed Run); the built editor is P2-GoalEditorM11.
**P2-M11Rules**: the owner's M11 counting rules (#170): an amount habit's day done at its target, its XP once a day, Amount goals same unit and whole numbers, Run goals (every due habit done, nothing-due days skipped, freezes bridge, longest run), Mixed shares, and the words (type "Run", never "streak").
**P2-HabitEditorQty**, **P2-HabitQtyStates**: "What counts" (Done or not / An amount) after Icon and colour; Target per day and Unit; How often captions with the target; errors; editing (new version from today, unit renames everywhere); kind locked once logged; laptop and reflow; Help (#165).
**P2-QtyStepper**: the phone stepper (+ over a count button, the count opens "Log <Habit>"), empty, part-way, at and over target, wide numbers, pressed and focus, the merging toast and its XP chip, not saved, the Log sheet and its errors, keyboard and touch routes, laptop − count +, motion, 320px at 200% (#166).
**P2-QtySurfaces**: amount habits on the week strip, past day, row names, All habits and reminders, Results, area page (days, not amounts), history, unchanged surfaces (#167).
**P2-GoalEditorM11**, **P2-GoalEditorTypes**: the five-type radio list, fields per type, Amount and Run habit lists with disabled rows and reasons, Mixed weights (rescaled, "Make equal", equal again on add or remove), targets and errors, read-backs, type lock, Help (#168); the Add projects sheet, a project's Goal set on Save (moving it from another goal), remove ×, archived and deleted items in a Mixed goal (#171).
**P2-GoalAmount**, **P2-GoalRun**, **P2-GoalMixed**, **L2-GoalRun**, **P2-GoalPagesM11**: the three new goal pages (figure, chart or run grid or shares, Fed by, What moved it), the Goals list block and Today goal line, tick toasts, Results, no habit, archived, unit changed, reaching the target, 320px at 200% (#169); Mixed editor open cases, equal weights 34/33/33, New habit from an Amount goal, singular words, archived projects, Results sentences, closed and reached lines, empty history, Today's line left out until worked out (#172).
**P2-Achievements**: 2-column grid; earned = 2px ink frame with the date; not yet = dashed with progress bar.
**P2-Quests**: up to 3 weekly quests built from the user's own habits: title, XP in signal, part bars; completed quest = ink fill.
**P2-Lists**: Reading / Ideas segmented; Now / Next / Finished; "Add book". Off by default (Appearance › Modules).

### M14 · Look and customisation
**P2-More**: Progress (Weekly results, Trends, Quests, Achievements), Lists (Reading, Ideas), Settings (Reminders, Today's sections, Appearance and names, Game, data and account).
**P2-Customize**: reorder rows with grip + up/down buttons + show switch. Default order: Level, Area scores, Mood, Habits, Tasks due, Freezes, Reading (off).
**P2-Appearance**: Theme (Light / Dark / Match phone, default Match phone); Accent (Red default, Blue, Green, Ink); Spacing (Comfy default, Compact: 8px row padding instead of 12, 12px gaps instead of 16); Game (Off / Subtle default / Full, with the one-line description); Names (hub, week start, section names, level names, mood scale, journal tags); Modules switches.
**P2-Trends**: 12 weeks / 6 months / Year; column charts for weekly targets hit and check-ins per week (latest in signal); mood weekly-average line.
**P2-TodayFull**: what Today becomes only when the user sets Game › Full: level card replaces the level line, the active quest card appears under it, XP shows on a row after its tick.
**L2-Today**: laptop Today with all Phase 2 modules, drawn in dark theme.

**M12–M14, final (#173–#190)**: these supersede P2-Achievements, P2-Quests, P2-Lists, P2-More, P2-Customize, P2-Appearance and P2-Trends.
- **P2-M12Rules**: the 18-achievement catalogue (keys, titles, thresholds), quest templates and XP, and every M12 rule. Achievements give no XP; quests and picks are derived in code, with no table.
- **P2-AchievementsM12 / L2-Achievements / P2-AchievementStates**: tile grid (minmax 9.5em; 11em on laptop) and tile states including "New". Also the detail sheet, order, empty/loading/error, Game Off and Help.
- **P2-QuestsM12 / L2-Quests / P2-QuestStates**: cards with part rows, the "Last week" block and the Today card (Full only). Also the "Can't be reached this week" case, empty states, and the week label "7–13 Dec · ends Sunday".
- **P2-M12Answers**:
  - Quests are listed in the level-up sentence. Results gets Quests and Achievements blocks.
  - A tap that earns 2+ achievements says "2 achievements earned".
  - Pick rules with a hash for ties. Game Off still accrues quest XP.
  - The laptop sidebar's lower group grows instead of having a More item.
  - Only achievements from the last 7 days are New on a fresh device; "Target hit".
- **P2-M12Moments**: toast lines for a quest done and an achievement earned, the "3 achievements earned" summary, the level-up source line, the Results block, and no push.
- **P2-ListsM13 / P2-IdeasM13 / P2-ListAdd / P2-ListItem / L2-Lists / P2-ListStates / P2-ListsModule**: Reading and Ideas.
  - Section names: Reading now · Next · Finished, and Working on · Later · Done.
  - Rows show the title and the note's first line. Add is a sheet; edit is a page (a panel on laptop). Reorder mode.
  - The module switch, and the Today Reading section.
- **P2-AppearanceM13 / P2-ListAnswers**:
  - At M13, Appearance and names holds only Modules (the Reading and Ideas switch).
  - Item addresses `/lists/<list>/<id>`; deleted item pages; Add as Finished shows the "Finished on" field.
  - "Finished 2 Nov 2025" in another year. Rules for the offline first sync, reordering and toast lines.
- **P2-ListAnswers2**:
  - The leave-without-saving guard is reused from the task editor.
  - "Finished on" errors; the restored toast; "Nothing being worked on now."
  - Every row shows (no "N more below"). Turning the module on shows no toast.
- **P2-M14Rules**: every preference is shared by the account and cached per device for first paint. Also modules, sections, nameable tabs, level bands and compact.
- **P2-CustomizeM14 / P2-SectionsStates**: the sections list.
  - Default order: Area scores, Mood, Habits, Tasks due, Freezes, Reading (off).
  - Level and the quest card are not sections.
  - Also drag, keyboard announcements, reflow, and the laptop aside rule.
- **P2-AppearanceM14 / P2-AppearanceStates / P2-DarkSet / P2-TodayCompact**:
  - Accent is a radiogroup; the chosen one has a tick.
  - Computed contrast per accent; the Ink-accent rule.
  - The dark pass; Compact.
  - Theme colour per theme. Game is no longer on this page.
- **P2-SettingsGame / P2-GameIntensity**: Off / Subtle / Full in Settings › Game, and a surface-by-surface table.
- **P2-ModulesM14**: five, four or three tabs. Off pages show "Tasks are off." and similar. The journal's destructive action becomes "Erase journal".
- **P2-GapsM14** (#225–#247; #240: a new device whose sync engine won't load; #241: the 10-device reminder limit; #242: a one-day week's Quests kicker; #243: laptop Journal title row keeps icon buttons, lock, New entry, capture +; #244: a word wider than its column breaks at that edge; #245: Settings draws the Journal row from the first frame, value empty until known, nothing moves; #246: the AGPL source code link on Settings and Sign in, and Help; #247: placed under the shield line on the text indent): singular quest counts; every open earlier week on Quests; the sync engine's failed-load banner; sign-out refused; one add per laptop screen; Achievements count with modules off; an empty Run goal; the goal line wraps; the Amount read-back; Mixed not started; Appearance's palette icon; reminders once per device a day; long names wrap, never cut.
- **P2-M14Answers**:
  - The leave guard on the names pages; counter "N / max"; the page stays after Save.
  - Tab names "Custom"; the Journal-off toast.
  - While Tasks or Journal is off: the Mixed editor and quests leave those parts out.
  - Settings keeps a "Journal" section (On/Off; stays while the module is hidden).
  - Full's "+N today" and the row XP note; the Game not-saved toast.
  - #224: Today's level line "Level 6 · Steady" (the name wraps at a space, XP stays right; under the name below 15.5em).
- **P2-NamesHub / P2-NamesTabs / P2-NamesLevels / P2-NamesStates**:
  - Limits: hub 30, tabs 16, levels 20.
  - Where each name shows.
- **P2-WeekStart / P2-WeekStartStates**: seven radios. A change applies from the next chosen day, and the week in progress ends short. Also every string that follows the week start.
  - #221: a one-day week when the new day falls after this week; cancelling a pending change. #222: day-free Help and the Reminders row.
  - #223: a short week in the Run grid keeps 7 columns, blank squares at the end; the grid label names it.
- **P2-MoodWords / P2-MoodWordsStates**: mood and energy words, 10 characters each, values 1–5.
- **P2-TagsM14 / P2-JournalTagsStates**: the tags in use, read after unlock. Rename and remove re-encrypt the entries; no tag list is stored in the clear.
  - #220: empty list, unfinished-change banner, Rename sheet, failed Undo.
- **P2-TrendsM14 / L2-Trends / P2-TrendsStates**:
  - Three charts and their ranges.
  - "Show as table"; the current period is outlined in signal.
  - Empty and gap rules. No insight line.
  - #219: Year titles, axis starts, a table for every chart, tapped-bar line, "Range".
- **P2-MoreFinal / P2-MoreStates**: the final More and Settings table (rows, routes, right text, when shown), the laptop sidebar (lower group, no More item; Today’s sections and Appearance at the top of the laptop Settings page), and Back labels.

---

## Page: Phase 3 · Others join

**P3-SignUp**: H1 "Every habit, counted towards a goal."; email (only field); "I'm 18 or older" checkbox (required); Primary "Email me a sign-in link"; no passkey (owner #191m); Sign in and Privacy notice links.
Onboarding, 4 steps with a 4-segment progress bar, back chevron and help, never asking for anything twice (WCAG 3.3.7):
- **P3-Onboard-Name**: hub name field + quick-pick chips.
- **P3-Onboard-Preset**: radio list Minimal / Builder / Student, each with what it adds.
- **P3-Onboard-Habits**: the preset's goal (editable) and its 2–3 habits with edit/remove; "+ Add a habit".
- **P3-Onboard-Theme**: Light / Dark previews + "Match my phone" (default); Primary "Go to Today".
**P3-Consent**: just-in-time sheet on the first mood tap (journal asks separately on first open): three plain promises, Primary "Yes, keep my mood", Secondary "Not now".
**P3-Privacy**: consent switches (turning mood off deletes mood history), export, privacy notice, delete account; the 24-month inactivity rule.
**P3-DeleteAccount**: what goes when (right away / within 35 days), "Export my data first", type DELETE, Primary "Delete my account", text "Keep my account".
**P3-Feedback**: message, optional reply email, Primary "Send", and exactly what is stored.
**P3-Support**: "GritHouse is free for everyone."; coffee box with Primary "Buy me a coffee" (opens the external page); links to feedback and privacy; version.

The XP experiment (game on or off at random for new accounts) has no UI: control accounts start with Game Off, game accounts with Subtle, and either can change it (P3-Rules j).

**P3 answers (#191–#198)**:
- **P3-Rules**: owner decisions on consent, withdrawal, the consent record (a new `consent_event` table), deletion, inactivity, the experiment, age and sign-up.
- **P3-SignUpStates / P3-CheckEmailCode / P3-Email**: sign-up states; the 6-digit code with the link; the sign-in email (HTML and plain text).
- **P3-OnboardStates**:
  - Preset contents: Minimal, Builder, Student, Start empty.
  - Per-step rules, drafts, saving.
- **P3-JournalConsent / P3-ConsentStates**: the journal consent page, the "Mood is off." row, and the withdraw sheets.
- **P3-PrivacyNotice / P3-PrivacyStates**: the notice's structure and versioning, switch states, and the ways in.
- **P3-DeleteStates**: field rules, re-authentication after 24 h, the done screen, and another device's "This account was deleted."
- **P3-InactiveStates**: the 30- and 7-day emails, the "It stays now" banner.
- **P3-FeedbackStates**: limit 2,000, sent/offline/rate states, signed-out use, and support link rules.
