# Help text

The Help button (top right on every screen) opens one component with per-screen text: the **Help sheet** on phone (`P1-Help`) and the **Help panel** on laptop (`L1-Help`). Specs are in `components.md`. This file is the text.

## Rules

- Title: "Help · <Screen>", using the screen's H1 ("Help · Today", "Help · Goals").
- 2–4 questions per screen. Questions are what the user would ask, in their words. Answers are one or two short sentences, in the voice of `copy.md`.
- Ship the text with the app (no network fetch), so help works offline.
- **Leave out any answer about a feature that isn't built yet.** For example, before M5 the Settings help has no Game answer; before M3 there is no sync answer about other devices.
- A screen not listed here uses **Any other screen**.
- Markup: `<dl>`, a `<dt>` (15/700) per question and a `<dd>` (14, ink2) per answer, 1px rule between pairs.

## Sign in · P1-SignIn, P1-CheckEmail

- **Why is there no password?** GritHouse emails you a sign-in link instead. Tap it, or paste it on the Check your email screen.
- **The email hasn't arrived.** Check your spam folder, then use “Send it again”. Each link lasts 15 minutes and works once.
- **What do you store about me?** Only your email address. No name.

## Today · P1-Today, P1-TodayEmpty, L1-Today

- **How do I mark a habit done?** Tap its box. A tick and the word “Done” appear. Tap again to undo.
- **I missed a day.** Nothing resets. Tap the day in the week strip at the top to log it, up to 7 days back.
- **What's the line under a habit?** The goal it counts towards and how far along that goal is. Each tick moves it.
- **What does “3 of 4 this week” mean?** Ticks so far this week against the habit's weekly target. Weeks run Monday to Sunday.

First run (no habits yet) uses only the first and third answers, plus:

- **Where do I start?** Add one habit you already half-do and link it to a goal you care about.

## Past day · P1-PastDay

- **How far back can I log?** Up to 7 days, using the week strip.
- **Which habits are listed?** The ones scheduled that day, under the schedule you had then.
- **Does a late tick count?** Yes. It counts in that day's week, and its goal moves.

## Goals · P1-Goals, P1-GoalsEmpty, L1-Goals

- **What's the difference between Total and Consistency?** Total: each tick adds 1, as in “Exercise 48 times by end of Feb”. Consistency: each week a habit hits its target counts 1, as in “4 sessions a week for 12 weeks”.
- **How does a habit count towards a goal?** Link it, from the goal's “Link a habit” or the habit's “Link to goal”. Every tick of that habit then moves the goal.
- **What are Achieved and Dropped?** Goals you've marked achieved or dropped. They're kept in those filters; nothing is deleted.

## Goal detail · P1-GoalDetail

- **What's “Pace needed”?** How many a week you need from now on to reach the target by the end date.
- **Why does an entry say “logged Fri”?** It was logged later, for that day, from the week strip.

## Goal editor · P1-GoalEditor

- **Total or Consistency?** Same answer as on Goals.
- **Can I change it later?** Yes. Use “Edit goal” on the goal's page.

## Habit editor · P1-HabitEditor

- **Why does it ask “When will you do it?”** A clear “when”, like “after dinner”, makes a habit far more likely to happen. It's optional.
- **Times a week or set days?** Times a week: any days, as long as the count is reached. Set days: only the days you pick.
- **How do I remove a habit?** Archive it with “Archive habit” under Save. Its past check-ins are kept.

## Results · P1-Results, P1-ResultsEmpty

- **What's a goal-consistent week?** It counts how many of your goal-linked habits hit their weekly target that week.
- **What does “2 short” mean?** That habit was 2 check-ins under its weekly target. Missed days can still be logged up to 7 days back.
- **When does a week end?** Sunday night. The review is ready on Sunday.

## Settings · P1-Settings

- **What does Game change?** (M5+) Off hides the level line and XP. On shows a thin level line on Today and XP in the tick message.
- **What's Recently deleted?** (M3+) Things you delete stay there for 30 days, so you can restore them.
- **What does Export give me?** (M6+) Everything you've logged, as JSON or CSV.

## Any other screen

- **Is my data safe offline?** Yes. Everything you log is saved on this device first and works offline.
- **Does missing a day reset anything?** No. Nothing resets, and you can log up to 7 days back.
