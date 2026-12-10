# Help text

The Help button opens one component with per-screen text: the **Help sheet** on phone (`P1-Help`) and the **Help panel** on laptop (`L1-Help`). Specs are in `components.md`. This file is the text.

## Rules

- Title: "Help · <Screen>". The screen name is the same one the page title uses (`copy.md` › Page titles), e.g. "Help · Results", not "Help · Last week".
- Questions are what the user would ask, in their words. Answers are one or two short sentences, in the voice of `copy.md`.
- Ship the text with the app (no network fetch), so help works offline.
- **Show only what is built.** Each answer is tagged _Needs:_ with the feature it describes. Show an answer only once that feature has shipped. Some answers have a clause in [brackets] with its own tag: drop the clause until that feature ships.
- **Fewer than two answers left?** Add the **Any other screen** answers after them. A screen not listed here uses those answers alone.
- Markup: `<dl>`, a `<dt>` (15/700) per question and a `<dd>` (14, ink2) per answer, 1px rule between pairs.

## Sign in · P1-SignIn, P1-CheckEmail, L1-SignIn, L1-CheckEmail

- **Why is there no password?** GritHouse emails you a sign-in link instead. Open the email on this device and tap the link. _Needs: sign-in_
- **I opened the link on another device.** The link only works in the browser where you asked for it, and opening it elsewhere uses it up. Send a new link from the device you want to use. _Needs: sign-in_
- **The email hasn't arrived.** Check your spam folder, then use “Send it again”. Each link lasts 15 minutes and works once. _Needs: sign-in_
- **What do you store about me?** Only your email address. No name. _Needs: sign-in_

Once the email carries a 6-digit code (`P1-CodeStates`), the first two answers become: “GritHouse emails you a sign-in link and a 6-digit code instead. Tap the link, or type the code on the Check your email screen.” and “The link only works where you asked for it. Come back here and type the 6-digit code from the same email.”

## Today · P1-Today, P1-TodayEmpty, L1-Today, L1-TodayEmpty

- **Where do I start?** Add one habit you already half-do and link it to a goal you care about. _Needs: habit editor._ Shown only while there are no habits.
- **How do I mark a habit done?** Tap its box. A tick and the word “Done” appear. Tap again to undo. _Needs: check-ins_
- **I missed a day.** Nothing resets. Tap the day in the week strip at the top to log it: any of the last 7 days. _Needs: past-day logging_
- **What's the line under a habit?** The goal it counts towards and how far along that goal is. Each tick moves it. _Needs: goal links_
- **What does “3 of 4 this week” mean?** Ticks so far this week against the habit's weekly target. A week starts on the day set in Week starts on (Monday unless you change it). _Needs: check-ins_
- **How do I change or archive a habit?** Open All habits at the end of the list and pick the habit. _Needs: habit editor_

## Past day · P1-PastDay

- **How far back can I log?** Any of the last 7 days, today included: the days in the week strip. _Needs: past-day logging_
- **Which habits are listed?** The ones scheduled that day, under the schedule you had then. _Needs: past-day logging_
- **Does a late tick count?** Yes. It counts in that day's week[, and its goal moves _(Needs: goal links)_]. _Needs: past-day logging_

## Goals · P1-Goals, P1-GoalsEmpty, L1-Goals

- **What's the difference between Total and Consistency?** Total: each tick adds 1, as in “Exercise 48 times by end of Feb”. Consistency: each week a habit hits its target counts 1, as in “4 sessions a week for 12 weeks”. _Needs: goals_
- **How does a habit count towards a goal?** Link it, from the goal's “Link a habit” or the habit's “Link to goal”. Every tick of that habit then moves the goal. _Needs: goal links_
- **Why didn't an older tick count?** A habit counts towards a goal from the day you link it. Ticks from before that day stay out of the goal. _Needs: goal links_
- **What are Achieved and Dropped?** Goals you've marked achieved or dropped. They're kept in those filters; nothing is deleted. _Needs: goals_

## Goal detail · P1-GoalDetail

- **What's “Pace needed”?** How many a week you need from now on to reach the target by the end date. _Needs: goals_
- **What are “Spare weeks”?** On a consistency goal, how many weeks can pass without counting and the goal can still be reached by its end date. _Needs: goals_
- **Why does an entry say “logged Fri”?** It was logged later, for that day, from the week strip. _Needs: past-day logging_
- **Does the week I link a habit count?** Yes. That week asks only for the days left in it: the due days from the day you link it, or for “times a week”, no more ticks than days left. The same goes for a goal’s first and last weeks. _Needs: consistency goals_

## Goal editor · P1-GoalEditor

- **Total or Consistency?** Same answer as on Goals. _Needs: goals_
- **Can I change it later?** Yes. Use “Edit goal” on the goal's page. _Needs: goals_
- **What is a habit's weekly target?** It's the How often you set on the habit: 4 times a week means 4 ticks in one week. A Consistency goal counts a week when any one linked habit reaches it. Change it in the habit, not the goal. _Needs: goals_

## Habit editor · P1-HabitEditor

- **Why does it ask “When will you do it?”** A clear “when”, like “after dinner”, makes a habit far more likely to happen. It's optional. _Needs: habit editor_
- **Times a week or set days?** Times a week: any days, as long as the count is reached. Set days: only the days you pick. _Needs: habit editor_
- **How do I remove a habit?** Archive it with “Archive habit” under Save. Its past check-ins are kept. _Needs: archive_

## Habits · P1-Habits

- **What does archiving do?** It takes a habit off Today and the week strip. Its check-ins are kept. _Needs: archive_
- **How do I bring a habit back?** Open it under Archived and use “Unarchive habit”. _Needs: archive_

## Results · P1-Results, P1-ResultsEmpty

- **What's a goal-consistent week?** It counts how many of your goal-linked habits hit their weekly target that week. _Needs: results_
- **What does “2 short” mean?** That habit was 2 check-ins under its weekly target. [Missed days can still be logged if they're in the last 7 days. _(Needs: past-day logging)_] _Needs: results_
- **When does a week end?** At midnight on its last day, the day before your week starts. The review is ready on that last day. _Needs: results_

## Settings · P1-Settings

- **What do you store about me?** Only your email address. No name. _Needs: sign-in_
- **What does Game change?** Off hides the level line and XP. On shows a thin level line on Today and XP in the tick message. _Needs: game_
- **What's Recently deleted?** Things you delete stay there for 30 days, so you can restore them. _Needs: recently deleted_
- **What does Export give me?** Everything you've logged, as JSON or CSV. _Needs: export_

## Tasks · P2-Tasks, L2-Tasks (M7)

- **What goes in the Inbox?** Anything you capture with +, until you give it a project or a goal. A date alone keeps it there. _Needs: tasks_
- **What's the difference between Today and Upcoming?** Today holds what is due today and anything from earlier still open. Upcoming shows the days ahead. _Needs: tasks_
- **Do tasks earn XP?** Yes: 5 for a task, 10 for a high-priority one, once per task. _Needs: tasks, game on_

## Task · P2-TaskEditor (M7)

- **Why can't I pick a goal here?** A task in a project uses its project's goal. Change it on the project. _Needs: projects_
- **Does finishing a task move my goal?** Not yet. A goal counts its habits; tasks show progress on their project. _Needs: tasks_

## Project · P2-Project (M7)

- **What happens when every task is done?** Nothing by itself: mark the project done when you're ready. _Needs: projects_
- **If I delete a project, what happens to its tasks?** They go with it, and come back if you restore it from Recently deleted within 30 days. _Needs: projects_

Capture has no Help button: it is a two-tap dialog, and Tasks' Help covers it.

## Area page · P2-Area, L2-Area (M10)

- **How is the score worked out?** Each habit in the area against its weekly target, averaged. 100 means every target in the area was hit this week. It starts again each week. _Needs: areas_
- **Why does an area show "–"?** None of its habits is due this week, so there is nothing to score. _Needs: areas_
- **How do I put a habit in an area?** Pick the area in the habit's editor. Areas themselves are in Settings › Areas. _Needs: areas_

## Areas · P2-Areas (M10)

- **What is an area?** A group of habits, like Health or Craft, with its own score each week and a ring on Today. _Needs: areas_
- **What happens to a deleted area's habits?** They stay, with no area. Restore the area from Recently deleted within 30 days and they're back in it. _Needs: areas_

## Freezes · P2-Freeze (M10)

Shown in Help · Today, after Today's own answers, while the Freezes section shows on Today (Game layer on, not hidden in Customize). The freeze sheet has no Help button.

- **What does a freeze do?** It covers a past day in this week's area scores and the perfect-week check, so that day isn't asked of your habits. Nothing is marked done, and XP and goals don't change. _Needs: freezes_
- **How do I earn one?** One for each perfect week: every habit due that week hit its weekly target. You can hold up to 3. _Needs: freezes_
- **Which days can I cover?** Yesterday back to 6 days ago, when a habit was due and not done. _Needs: freezes_

## Habit editor, amounts · P2-HabitEditorQty (M11)

- **What’s an amount habit?** One you log in steps, like 8 glasses of water or 20 minutes of reading. Tap + as you go; the day counts once it reaches its target. _Needs: amount habits_
- **Can I change it to a tick later?** Only before its first check-in. After that, make a new habit. _Needs: amount habits_

## Goal editor, new types · P2-GoalEditorM11 (M11)

- **What’s an Amount goal?** It adds up what your amount habits log, like minutes. Only habits counting in the goal’s unit feed it. _Needs: amount goals_
- **What’s a Run goal?** It counts the longest run of days on which every linked habit that was due got done. A day off doesn’t end a run when nothing was due. _Needs: run goals_
- **What’s a Mixed goal?** Habits and projects together. A project counts its tasks done; a habit counts its due days done up to the end date. Weights say how much each matters. _Needs: mixed goals_

## Reminders · P2-RemindersM9, L2-Reminders (M9)

- **What does a reminder say?** The habit's name and its "when" cue, on the days it's due, once, and only if it isn't done yet. It never says you missed something. _Needs: reminders_
- **Why does iPhone need the Home Screen?** Safari only delivers reminders to a site added to the Home Screen. Add GritHouse there, open it from the icon, and turn a reminder on. _Needs: reminders_
- **I said no to notifications. Can I change my mind?** Yes, in the browser's settings for this site; How shows where. Your switches still work on your other devices meanwhile. _Needs: reminders_
- **Which devices get them?** Every device where you allowed notifications and "Reminders on this device" is on. _Needs: reminders_

## Journal · P2-Journal, P2-JournalEntry, L2-Journal (M8)

- **Who can read my journal?** Only you. Each entry is encrypted on this device with your passphrase before it syncs, tags included; the server keeps text it can't read. _Needs: journal_
- **What if I forget my passphrase?** Nobody can open the journal without it, including us. "Forgot your passphrase?" lets you start again, which deletes every entry. _Needs: journal_
- **Why does it lock?** When GritHouse closes, or after 15 minutes in the background, so a phone left open doesn't show it. Unlocking takes about a second. _Needs: journal_
- **Does writing earn XP?** 5 XP once a day, the first time you write that day. _Needs: journal, game on_
- **What does "Edited on two devices" mean?** The entry changed on two devices before they synced. The later one is current and the other is kept; review them when you like. _Needs: journal, sync_

## Achievements and Quests · P2-AchievementsM12, P2-QuestsM12 (M12)

- **What are achievements?** Milestones from your own history, like your first 7-day run. They give no XP. _Needs: achievements_
- **Can I lose one?** No. Once earned it stays, even if you undo a tick or delete the habit. _Needs: achievements_
- **What is a quest?** A small goal for this week, picked from your own habits, with bonus XP. _Needs: quests_
- **Do I have to do them?** No. Skipping one costs nothing, and a late tick, up to 6 days back, still counts. New ones come at the start of each week. _Needs: quests_

## Reading and Ideas · P2-ListsM13 (M13)

- **What are Reading and Ideas?** Two simple lists: books to read and ideas to keep. Turn them on in Appearance and names › Modules; turning them off hides the lists and keeps them. _Needs: lists_
- **Can I reorder?** Yes, with Reorder in each section. Finished moves an item out of the way and keeps the date. _Needs: lists_

## Customization · P2-CustomizeM14, P2-AppearanceM14 (M14)

- **How do I reorder Today?** Edit Today’s sections, at the end of Today: drag a handle, or use the arrows. Habits can’t be hidden; hiding never deletes anything. _Needs: customization_
- **What do Off, Subtle and Full do?** Off: no XP or levels. Subtle: a level line and XP in the toast. Full: also a level card, the week’s quest and XP on each row. _Needs: game intensity_
- **What does turning a module off do?** Hides it everywhere. Nothing is deleted. _Needs: customization_
- **Can my week start on Sunday?** Yes. It applies from that day on; the week in progress ends early and past weeks stay as they were. _Needs: week start_
- **Can I rename Today?** Yes, in Tab names. Help keeps the usual names; clearing a name brings the default back. _Needs: customization_
- **What do the Trends bars mean?** Each bar is a week (a month in Year). The current one is outlined because it isn’t over. _Needs: trends_

## Privacy and your account · P3-Privacy (P3)

- **Why am I asked about mood and journal?** They count as health information, so we keep them only with your yes. “Not now” saves nothing; turning it off later deletes that history everywhere, and your XP stays. _Needs: consent_
- **Who can read my journal?** No one but you: it’s encrypted with your passphrase before it leaves this device. _Needs: journal_
- **Can I get a deleted account back?** No. Export first if you might want your data. Backups clear within 35 days. _Needs: account deletion_
- **Why would my account be deleted?** After 24 months with no use, with emails 30 and 7 days before. Opening the app counts as use. _Needs: inactivity rule_

## Any other screen

- **Is my data safe offline?** Yes. Everything you log is saved on this device first and works offline.
- **Does missing a day reset anything?** No. Nothing resets[, and you can log any of the last 7 days _(Needs: past-day logging)_].

## What M1 shows

So nobody has to work it out: in M1 (sign-in, empty screens, no habits or goals yet) Help shows:

| Screen | Answers |
|---|---|
| Sign in, Check your email | Its four answers |
| Today, Goals, Results | Any other screen: “Is my data safe offline?” and “Does missing a day reset anything? No. Nothing resets.” |
| Settings | “What do you store about me?”, then the two Any other screen answers |

## Open source

Only on Settings' and Sign in's Help, last; it doesn't count toward the two-answer rule (#247).

- **Is GritHouse open source?** Yes, under the AGPL-3.0 license. The code is on GitHub: github.com/dansarpong/grithouse.
