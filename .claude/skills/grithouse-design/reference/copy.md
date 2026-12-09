# Copy

## Voice
- Plain adult tone. Short sentences. No exclamation marks, no emoji, no mascots, no "Great job".
- Say what happened and what it moved: "+1 → Get fit by March · 20/48".
- Never shame or warn about a miss. No "streak", "broken", "failed", "behind", "lost" (except the journal passphrase warning, where loss is real).
- Counts read "N of M this week", "19/48", "5/12 wks". Use tabular numerals.
- Dates: "Sunday 6 December" in labels, "Thu 3 Dec" in lists. Times 24-hour ("18:00") unless the device uses 12-hour.
- Sentence case for everything except 11px labels, which are uppercase via CSS (write them in sentence case in code).

## Do / don't
| Do | Don't |
|---|---|
| 3 of 4 this week | Streak: 0 days |
| Missed Thursday? Log it from the week strip. | You broke your streak! |
| +1 → Get fit by March · 20/48 | Great job!! You're on fire |
| Not counting towards anything · Link to goal | Unassigned habit |
| Welcome back. Everything you built is still here. | You've been gone 12 days. Let's get back on track! |
| That sign-in link has expired. Links last 15 minutes. · Send new | Error: invalid token |

## Page titles
Every screen sets `document.title` to "<Screen> · GritHouse" (WCAG 2.4.2), and sets it again when the screen changes. The help title uses the same screen name.

| Screen | Title |
|---|---|
| Sign in | Sign in · GritHouse |
| Check your email | Check your email · GritHouse |
| Today (and its first run) | Today · GritHouse |
| Past day | Thu 3 Dec · GritHouse |
| Welcome back | Welcome back · GritHouse |
| Goals | Goals · GritHouse |
| Goal detail | <Goal name> · GritHouse |
| New goal / editing | New goal · GritHouse / Edit goal · GritHouse |
| Not found (every state) | Not found · GritHouse |
| New habit / editing | New habit · GritHouse / Edit habit · GritHouse |
| Results (any week) | Results · GritHouse |
| Settings | Settings · GritHouse |
| Recently deleted | Recently deleted · GritHouse |
| All habits | Habits · GritHouse |

Rules: nav destinations use their nav name (Results, not "Last week"); other screens use their H1; editors use their top-bar label. Sheets, the toast and the level-up screen don't change the title. Errors don't change it either: banners and field errors are announced on their own.

## Fixed strings
- Today footnote: "Missed a day? Tap it in the week strip to log it: any of the last 7 days. Nothing resets."
- Sunday banner: "It's Sunday. Your week is ready to review." · action "Review"
- Past-day banner: "Logging for Thursday 3 Dec" · action "Back to today"
- Unlinked chip: "Not counting towards anything" · "Link to goal"
- Goal without habits: "No habits feed this yet · Link a habit" (active); achieved or dropped: "No habits fed this", no link
- Toast titles: "<Habit> done" ("<Habit> done for Thursday" in past-day mode) / "Weekly target hit" / "Target reached"; unlinked effect: "Not counting towards a goal yet"; already counted: "<Goal> · this week already counts · n/N wks"; more goals: " · and N more"
- Welcome back: "Welcome back." / "Nothing was reset. Everything you’ve logged is where you left it. This week starts fresh." (the same in every case) · label "N days since your last check-in" · "Still here" · over three goals "N more goals" · "Level" row "6 · 1,240 XP"
- Offline pill: "Offline · N waiting"; saved: "Saved on this phone"
- **"phone" or "device":** every string that says "this phone" (pill, sync sheet, errors) says "this device" on anything that isn't a phone: tablets and computers. "Saved on this device", "This device and your account match.", "Your data is safe on this device."
- Sync notices: "Your freeze balance changed after syncing. One freeze spent on Tue was undone." · "“<Entry>” was edited on two devices. Both versions are kept."
- Errors: "That sign-in link has expired. Links last 15 minutes."
- Sign-in (`P1-SignInStates`):
  - Busy button: "Sending link…"
  - Invalid email (field): "Enter a full email address, like name@example.com."
  - Offline: "You’re offline. Sign-in needs a connection: connect, then send again."
  - Rate limit: "Too many links asked for. You can send another in a minute." · button "Send again in 0:45"
  - Other failure: "We couldn’t send the link. Try again in a moment." · action "Try again"
  - Link opened in a browser that didn't ask for it (banner on Sign in): "That link only works in the browser where you asked for it, and it’s now used up. Send a new link from here to sign in on this device."
- Check your email, link-only (M1, `P1-CheckEmailStates`):
  - Lead: "We sent a sign-in link to <address>. Open the email on this device and tap the link."
  - Note: "The link only works in this browser, where you asked for it. Opened anywhere else, it’s used up and you’ll need a new one."
  - Footer: "The link lasts 15 minutes and works once."
  - Sent again (status): "New link sent. Only the newest link works."
  - Waiting, after every send including the first: "Send again in 1:00" counting down (m:ss), then "Send it again"
  - Expired: "That sign-in link has expired. Links last 15 minutes." · action "Send new"
  - Used: "That link has already been used. Send a new one to sign in." · action "Send new"
  - Offline: "You’re offline. Sending a new link needs a connection: connect, then try again."
  - Other failure: "We couldn’t send the link. Try again in a moment." · action "Try again"
  - Used: "That link has already been used. Send a new one to sign in." · action "Send new"
  - Expired: "That sign-in link has expired. Links last 15 minutes." · action "Send new"
- Sign-in code (`P1-CodeStates`) · **later, not M1:** use none of these strings until the email carries a code:
  - Check your email: "We sent a sign-in link and a 6-digit code to <address>. Tap the link on this device, or type the code here." · footer "The link and the code last 15 minutes and work once."
  - Field label "6-digit code" · hint "From the same email. Use it if the link opened somewhere else."
  - Busy button: "Signing in…"
  - Short (field): "Enter all 6 digits from the email."
  - Wrong (field): "That code doesn’t match. Use the code from the newest email."
  - Expired: "That code has expired. Codes last 15 minutes." · action "Send new"
  - Used: "That code has already been used. Send a new one to sign in." · action "Send new"
  - Too many tries: "Too many wrong codes. You can try again in a few minutes." · button "Try again in 4:52"
  - Offline: "You’re offline. Signing in needs a connection: connect, then try again."
- Sign-in email (`P1-SignInEmail`) · **later, not M1** (M1 sends the auth provider's built-in email), from "GritHouse":
  - Subject: "GritHouse sign-in code: <code>" (digits ungrouped, so phones can offer it as autofill)
  - HTML: "Sign in to GritHouse" · "Tap the button on the device where you asked to sign in." · button "Sign in" · "Or type this code" · <code> · "Type it on the Check your email screen. Use it when this email opened on a different device or browser." · "The link and the code last 15 minutes and work once. If you didn’t ask to sign in, ignore this email: nothing happens." · "GritHouse · No ads, no trackers. Your data is never sold."
  - Plain text: the same lines in the same order, with the link written out on its own line after "Tap this link on the device where you asked to sign in:".
- Sync edge states (`P1-SyncEdgeStates`):
  - Pill: "Synced · N not sent" · "Offline" (nothing waiting)
  - First sync (Syncing): "Copying everything from your account to this device for the first time. You can use the app meanwhile." · "Last synced · Not yet"
  - Retrying (Saved on this phone): "Everything is saved here. Your account isn’t answering right now, so GritHouse will try again on its own." · facts "Waiting to sync", "Next try" ("In 2 min"), "Last synced"
  - Clock off (Saved on this phone): "This phone’s clock is more than a day off, so your account can’t take its changes yet. Set the date and time to automatic in the phone’s settings. Everything is saved here meanwhile."
  - Not sent (title "Synced, except N changes"): "N changes couldn’t be sent to your account. They’re kept on this device and everything else is synced. This is almost always a fault on our side, and GritHouse tries them again after each update." · fact "Not sent"
  - Offline, nothing waiting: "This device is offline. Anything you log is saved here and syncs the next time it’s online." (never synced: "Your account will copy here the next time this device is online.")
  - Signed out with changes waiting (Sign in banner): "You were signed out. N changes are saved on this device and will sync after you sign in as <address>."
- Recently deleted (`P1-DeletedStates`):
  - Footnote (phone and laptop): "Restoring brings back its check-ins and schedule too." Once goals ship, whatever the list holds: "Restoring brings it back exactly as it was, with its history and links."
  - Empty: "Nothing deleted." / "Deleted items stay here for 30 days, on every device, then they’re gone for good."
  - Days: "N days left" · "1 day left" · "Last day". Counted down to the purge (30 days after the delete reached the account, or 30 from now while it hasn’t synced), never from the deletion; "Last day" holds until the row leaves, never 0 or negative. The meta date ("deleted Thu 3 Dec") is the day it was deleted.
  - Restored toast: "<Habit> restored" / "Back on Today" or "Back in All habits, archived" (no Undo)
  - Settings row: "Kept for 30 days" · right count or "None"
  - Delete failed: "This habit couldn’t be deleted on this device. Tap Delete habit to try again." · storage full: "This habit wasn’t deleted: this device is out of storage. Free up some space, then try again."
  - Undo on delete not saved: "<Habit> is still deleted" · "This device is out of storage. Free up some space, then restore it." or "That change wasn’t saved on this device." · action "Recently deleted"
  - Restore on a habit already purged: title "<Habit> can’t be restored" · line "Its 30 days ran out, so it’s gone for good." · no action, stays until closed
  - Restore not saved: "<Habit> is still deleted" · "That change wasn’t saved on this device. Tap Restore to try again." or "This device is out of storage. Free up some space, then tap Restore again."
- Sync sheet (`P1-SyncStates`), title = pill text:
  - Saved on this phone, before sync (M1–M2): "Everything you log is saved on this device and works offline. Syncing with your other devices arrives in a later update." · fact "This device"
  - Saved on this phone: "Everything you log is saved here first, so it’s instant and works offline. It copies to your account in the background." · facts "Waiting to sync", "Last synced"
  - Syncing: "Copying your changes to your account. Keep using the app; nothing waits on this." · facts "Sending", "Last synced"
  - Synced: "This phone and your account match. Changes from your other devices show up within a few minutes while GritHouse is open, and as soon as you open it." · facts "Last synced", "Signed in as"
  - Offline: "Keep ticking as usual. Your changes are saved on this phone and will sync the next time it’s online. Nothing is lost." · facts "Waiting to sync", "Last synced"
  - "Last synced": "Just now", "N min ago" under an hour, then "Sat 5 Dec, 21:40". Counts are changes ("2 changes").
- Empty screens: Goals "No goals yet" / "A goal gives your habits somewhere to go." · Results "Nothing to count yet."
- Pending note: "<Thing> arrives in a later update." ("Adding habits…", "Creating goals…"). Never a milestone name or a date.
- Privacy line: "No ads, no trackers. Your data is never sold." Settings footer: "No ads, no trackers, data never sold. GritHouse <version>"
- Habits (`P1-Habits`, `P1-HabitEditorStates`, `P1-TodayM2`):
  - Today actions: "+ Add a habit" · "All habits"
  - How often captions: Daily "Every day of the week counts." · Times a week "Any N days count." (at 1: "Any day counts.") · Set days "Only the days you pick count." Editing adds " Changes apply from today; past weeks keep the schedule they had."
  - Errors: name "Give the habit a name, like “Read 20 pages”." · days "Pick at least one day, or choose Daily."
  - Editing: top bar "Edit habit" · "Save changes" · "Archive habit"
  - Archived: "Archived on <Wed 2 Dec>. It’s off Today; its check-ins are kept." · "Unarchive habit" · "Delete habit" · list subline "Archived <Wed 2 Dec> · check-ins kept"
  - Every habit archived (Today first run): Text action "All habits · N archived"
  - Save failed, storage full: "This habit wasn’t saved: this device is out of storage. Free up some space, then tap Save again." · other: "This habit couldn’t be saved on this device. Tap Save to try again."
  - Archive failed, storage full: "This habit wasn’t archived: this device is out of storage. Free up some space, then try again." · other: "This habit couldn’t be archived on this device. Tap Archive habit to try again."
  - Local data can't open: "GritHouse can’t open your data in this browser." / "Nothing has been deleted. This happens in a private window, when the device is out of storage, when the browser blocks site data, or while GritHouse is updating in another tab." · "Try again" · "Still stuck? Close other GritHouse tabs and windows, then try again."
  - Screen can't load (#65), full screen: offline "This screen isn’t on this device yet." / "GritHouse saves each screen for offline use after it first downloads, and this one hasn’t yet. Connect to the internet, then try again." · other "This screen couldn’t load." / "Something went wrong while downloading it. Try again in a moment." · "Try again" · signed in only: "Go to Today" and "Nothing you’ve logged is affected." · tab title "Couldn’t load · GritHouse"
  - Sheet can't load: offline "This isn’t on this device yet." / "Connect to the internet, then try again." · other "This couldn’t load." / "Something went wrong while downloading it. Try again in a moment." · "Try again" · busy "Trying again…" · second failure, online: "This still couldn’t load." / "Reloading the page usually fixes it, but what you’ve typed on this screen will be cleared." (nothing unsaved behind: "Reloading the page usually fixes it.") · "Reload page" · "Close"
  - Tick not saved (error toast): title "<Habit> wasn’t marked done" (untick: "<Habit> is still marked done"); past-day mode adds the day: "<Habit> wasn’t marked done for Thursday". Line, storage full: "This device is out of storage. Free up some space, then tap the box again." · other: "That change wasn’t saved on this device. Tap the box to try again."
  - Undo on the archive toast not saved: title "<Habit> is still archived" · line, storage full: "This device is out of storage. Free up some space, then unarchive it." · other: "That change wasn’t saved on this device." · action "All habits"
  - All habits footnote: "Archived habits are off Today and the week strip. Their check-ins are kept. Open one to bring it back."
  - All habits, every habit archived (under the Active head, no count): "No active habits." / "Add one with +, or open an archived habit to bring it back."
  - Empty days: "Nothing due today." / "Your habits are set for other days." · "Nothing was scheduled on <Thursday>." / "Habits count only on their set days, and only from the day they were added."
- Goals (`P1-GoalEditorStates`, `P1-GoalDetailStates`, `P1-GoalActions`, `P1-GoalsListStates`, `P1-LinkStates`, `P1-GoalDeleteStates`):
  - Editor: "New goal" / "Create goal" · editing "Edit goal" / "Save changes" · locked type "Locked once something has counted. To count another way, start a new goal."
  - Hints: Target (Total) "How many ticks in all, from every habit above." · Target (Consistency) "How many weeks should count. A week counts when any one habit above hits its own weekly target." · Unit "What one tick is, like “workouts”. Empty: “ticks”." · Starts "Optional. Empty: it counts from now." · Ends "Optional. Empty: no end date."
  - Errors: "Give the goal a name, like “Get fit by March”." · "Keep the name to 200 characters." · "Enter a whole number from 1 to 1,000,000." · "The end can’t be before the start." · Starts or Ends half-typed (`validity.badInput`): "Finish the date, or clear it." · outside 2000–9999: "Enter a date from 2000 to 9999." (precedence: unfinished, out of range, end before start) (wins over the end-before-start error) · focus order Goal, Target, Starts, Ends
  - Save failed: "This goal wasn’t saved: this device is out of storage. Free up some space, then tap Save again." · "This goal couldn’t be saved on this device. Tap Save to try again."
  - No habits to link in the editor: "No habits yet." / "Add one from Today, then link it here or from its editor."
  - Type cards (#89): Total "Adds up ticks." / "Workout ticked 3 times this week: +3." · Consistency "Adds up weeks." / "Code for an hour hits its 4 a week: that week +1."
  - Habit rows under Consistency: "<How often> · its week counts at <N> ticks" ("Mon, Wed, Fri · its week counts at all 3"); under Total the How often only. Beside Target: the Unit as typed, "ticks" when empty, "weeks" for Consistency.
  - This goal (read-back, `P1-GoalEditorGuide`): Total "Every tick of <A and B> counts, from today to <Sunday 28 February 2027>. Aim: 48 workouts, about 4 a week." (no end: "…from today. Aim: 48 workouts, no end date."; editing: "from the day it was linked", "about 2.4 a week from now") · Consistency "A week counts when <A or B> hits its weekly target. Aim: 10 of the 12 weeks from <4 January 2027> to <28 March 2027>: 2 weeks to spare." ("1 week to spare", "every week has to count"; no end "Aim: 12 weeks, no end date.") · too many: "Aim: 14 weeks, but <4 January 2027> to <28 March 2027> holds 12. Lower the target or move the end date." · cut week: "The first week starts on a Wednesday, so it asks only for what fits in the days left." / "The last week ends on a Thursday, …" · no habit: "Nothing feeds this goal yet, so nothing will count. Tick a habit above, or link one later from its editor." Habit lists: "A, B or C", four or more "A, B, C or 2 more" (Total: "and"). The Aim part is left out while Target isn't valid.
  - More read-back cases (`P1-GoalReadBackCases`, #90–#92): Total with a start "from <4 January 2027> to <28 March 2027>." / "from <4 January 2027>." · end passed: Aim ends at the target, then warning "The end date has passed, so nothing more will count. Move it, or leave it to keep the goal as it ended." · reached (editing): "Aim: 48 workouts; 50 counted already." · Consistency no start (new): "…of the 12 weeks from this week to <28 March 2027>…" · editing once counted: "Aim: 10 weeks. 4 counted so far and 9 weeks left to <28 March 2027>: 3 weeks to spare." · both ends cut: "The first week starts on a Wednesday and the last ends on a Thursday, so each asks only for what fits in its days." · last only: "The last week ends on a Thursday, so it asks only for what fits in the days up to then." · one week: "Aim: the one week from <A> to <B>, so it has to count." / "…holds 1 week." · end before start or a bad date: dates and Aim left out. Order: sentence, cut-week line, warning (last, the only line with the icon). Numbers with thousands separators. Read-back dates are "<28 February 2027>": never a weekday, always the year (#113). Consistency with no start (#113): end passed "Aim: 10 weeks, to <28 November 2026>." + the end-passed warning · too many "Aim: 14 weeks, but this week to <28 March 2027> holds 12. Lower the target or move the end date." · one week "Aim: the one week from this week to <13 December 2026>, so it has to count." · reached "Aim: 10 weeks; 11 counted already." · short "Aim: 10 weeks. 4 counted so far and 3 weeks left to <28 March 2027>: 3 weeks short." End date today: no pace, no warning. End passed and reached: reached Aim, then the warning. One set day: "<Tue> · its week counts when that day is ticked".
  - Rule sentence: "Each tick adds 1." (with or without a unit) · "A week counts when <Habit> hits its weekly target." ("<Habit> or <Habit>"; "any habit that feeds it") · then "Starts …", "Ends …", "Ended …" or "No end date." · closed: "Achieved <Sunday 6 December 2026>, at 48 of 48." / "Dropped <date>, at 3 of 8 weeks."
  - Facts: To go · Weeks left · Pace needed ("2.4 a week", "This week", "4 this week") · Consistency: To go · Weeks left · Spare weeks ("None") · no end date: To go · Running · Average / Counted ("5 of 9 weeks") · not started: Starts in · Lasts · Pace needed
  - Detail lines: "Nothing counts before <Mon 4 Jan>." / "Ticks of its habits start counting that day." · "Nothing has moved it yet." / "Each tick of <Habit> adds 1." · "No habits feed this yet." / "Link one and its ticks start counting from today." + "Link a habit" (active) · closed: "No habits fed this." / "Reopen the goal to link one." (no link), and "Nothing moved it." / "It was dropped before anything counted." ("achieved" for an achieved goal) · "You’ve reached your target of <48> <workouts>." + "Mark achieved" (names the target and its unit, "ticks" with no unit, "weeks" for Consistency; the same sentence past the target, since the count above shows the live number) · "The end date has passed. Mark it achieved or drop it, or move the end date in Edit goal." · end before start: "This goal ends before it starts, so nothing counts towards it. Fix the dates to start counting." + "Edit goal" · its empty Fed by: "No habits feed this yet." / "Link one now; its ticks count once the dates are fixed." + "Link a habit" · a linked habit's row: "Not counting" · "Show 10 more"
  - Actions: "Mark achieved" · "Drop this goal" · "Reopen goal" · "Delete goal" · toasts "<Goal> achieved" / "Find it under Achieved" + Undo · "<Goal> dropped" / "Find it under Dropped" + Undo · "<Goal> reopened" / "Back under Active"
  - Action failed: "This goal couldn’t be marked achieved on this device. Tap Mark achieved to try again." (dropped / reopened / deleted alike; storage full: "This goal wasn’t <dropped>: this device is out of storage. Free up some space, then try again.") · Undo failed: "<Goal> is still achieved" / "That change wasn’t saved on this device. Tap Reopen goal to try again."
  - Not found: "This goal isn’t here." / "It may have been deleted, or it belongs to another account. Deleted goals stay in Recently deleted for 30 days." · "Go to Goals" · "Recently deleted"
  - Empty filters: "Nothing achieved yet." / "Goals you mark achieved stay here." · "Nothing dropped." / "Goals you drop stay here, and you can reopen them." · "No active goals." / "Start one with +, or reopen one from Achieved or Dropped."
  - Units: "tick"/"ticks" and "week"/"weeks" (Today and toasts "wk"/"wks") agree with the number they follow: "/ 1 tick", "1 of 1 week", "1/1 wk", "To go 1 week", "1 / 12 weeks". A unit the user typed is shown exactly as typed, at 1 too, never singularised ("/ 1 workouts"); sentences that would need its singular use "tick" instead ("Each tick adds 1.").
  - Meta: "Total · ends 28 Feb 2027" · "starts …" · "ended …" · "no end date" · "achieved 6 Dec 2026" · "dropped 3 Dec 2026"
  - Linking: captions — sheet "Counts from today. Ticks from earlier days don’t count towards a newly linked goal." · habit editor "A goal counts this habit’s ticks from the day you link it. Untick a goal and it stops counting from today; what it already counted stays." · goal editor "A habit counts from the day you link it. Untick one and it stops counting from today; what it already counted stays."
  - Link sheet: Primary "Link goals" / "Link 1 goal" / "Link N goals" (habits: "Link habits to “<Goal>”", "Link 1 habit") · none picked "Pick a goal to link, or tap Not now." · no goals "No goals yet." / "Make one and this habit will count towards it from today." + "New goal" · failed "This link couldn’t be saved on this device. Tap Link 1 goal to try again." (storage full: "This link wasn’t saved: this device is out of storage. Free up some space, then try again."; "These links …" for more) · closed goal "Also linked to <Goal>, which is dropped. It counts again if you reopen the goal."
  - Delete: "<Goal> deleted" / "Restore it from Recently deleted within 30 days" + Undo · restored "<Goal> restored" / "Back in Goals, dropped" (or "Back in Goals") · row meta "Goal · deleted Thu 3 Dec · N days left" · Recently deleted footnote once goals ship: "Restoring brings it back exactly as it was, with its history and links."
- Mood words: Rough, Low, Okay, Good, Great. Energy: Drained, Low, Steady, Good, High.
- Mood (`P1-MoodStates`):
  - Row title "How’s today?" · energy button "Add energy" / "Energy · <Steady>" (accessible name "Energy, <Steady>. Change")
  - Sheet titles: "Mood saved" (after a pick) · "Energy" (from the button) · "Energy (optional)" · "Done" · "Mood stays in your account. It is never sent to analytics."
  - Live messages: "Mood changed to <Great>" · "Mood cleared"
  - Not saved (error toast): "Your mood wasn’t saved" (clear: "Your mood is still <Good>") · storage full "This device is out of storage. Free up some space, then tap it again." · other "That change wasn’t saved on this device. Tap it again to try again."
  - Energy not saved (banner above the control): "Energy wasn’t saved: this device is out of storage. Free up some space, then pick it again." · other "Energy wasn’t saved on this device. Pick it again to try again."
- Settings › Game: "Game layer" / "XP and levels as feedback on progress. Goal progress shows either way." · "Celebrations" / "Tick and level-up animations. Off automatically when your phone asks for reduced motion." (game off: "The tick animation. Off automatically when your phone asks for reduced motion.") · "Haptics" / "A short buzz on each tick."
- Settings switch not saved (error toast): "<Switch> is still on" / "… is still off" · storage full "This device is out of storage. Free up some space, then try again." · other "That change wasn’t saved on this device. Tap the switch to try again."
- Level-up sentence: "<1,500> XP. It came from <61 ticks>, <4 weekly targets> and <9 mood check-ins> over <23> days. XP never goes down." · one day: "It came from <10 ticks>, all today." · singulars "1 tick", "1 weekly target", "1 mood check-in", "1 weekly review"
- Level names (default, editable in M14): Starter (1–2), Regular (3–4), Steady (5–6), Consistent (7–9), Seasoned (10+).
- Reminder notification (M9): title the habit's name, body its cue with a full stop ("After work, 6 pm."), no cue "Due today." · Sunday: title "Your week is ready to review." / body "See how each habit did this week." No action buttons.
- Reminders screen (M9): "Reminders on this device" / "Reminders for every switch below come here too." (off: "Your switches still work on your other devices.") · section "Habits" ("on their due days") · row subline "<schedule> · <cue>" · "Set time" · Weekly "Sunday review" / "Sundays · “Your week is ready to review.”" · footer "Reminders never say you missed something. Each habit gets one a day, only when it’s due and not yet done." · More row "Reminders" with "N on" / "Off" · empty "No habits yet. Each habit you add can remind you on its due days." → "+ Add a habit" · toast "<Habit>’s reminder wasn’t saved" / "This device is out of storage. Free up some space, then try again." (other: "That change wasn’t saved on this device. Try again.")
- Reminder device notes: "This device can’t show reminders until you allow notifications." → "Allow" · "Notifications are blocked for GritHouse in this browser." → "How" (sheet "Allow notifications": Chrome/Edge "Tap the icon left of the address, then Permissions or Site settings › Notifications › Allow." · Firefox "Tap the icon left of the address, then clear the block next to Notifications." · Safari Mac "Safari › Settings › Websites › Notifications, then set GritHouse to Allow." · iPhone/iPad "Open Settings › Notifications › GritHouse and turn on Allow Notifications." · then "Come back here: reminders start by themselves.") · "Reminders couldn’t be set up on this device." → "Try again" · "Reminders start on this device once it’s online." · "This browser can’t show reminders. Your switches still work on your other devices." · iPhone "On iPhone, reminders only work after you add GritHouse to your Home Screen." → "How" (sheet "Add GritHouse to your Home Screen": "Tap Share in Safari’s toolbar (the square with an arrow)." / "Scroll and tap Add to Home Screen, then Add." / "Open GritHouse from its new icon, and turn on a reminder there." / "You stay signed in. Everything you’ve logged is there.") · "This iPhone needs iOS 16.4 or later for reminders."
- Habit editor reminder: "Remind me" / "On its due days, at a time you pick." · "Time" · "This device can’t show reminders. Fix it in Reminders."
- Devices: "Devices that get reminders" · "This device" / "Last seen 2 days ago" · "Remove" · toast "<Device> won’t get reminders" + Undo.

## Results and export (M6)

- H1: "This week" (Results opened on a Sunday, the week ending today), "Last week", then "2 weeks ago", "3 weeks ago"… Date label above it: "23 – 29 November", "30 November – 6 December"; the year on both ends only when either end isn't in the current year ("29 December 2025 – 4 January 2026").
- Summary label: "A goal-consistent week" (every linked habit hit) · "Linked habits" · "Your week" (no linked habit; counts every habit: "2 of 3 habits hit their weekly target.").
- Summary line: "3 of 4 linked habits hit their weekly target." · singular "1 of 1 linked habit hit its weekly target."
- Goal sentences: "Workout moved Get fit by March from 16 to 19." · "Workout and Stretch moved…" · "Workout, Stretch and Run moved…". At most three, then "2 more goals moved." (singular "1 more goal moved.").
- No habit that week: "No habits ran that week." / "Weeks before your first habit, or when every habit was paused, have nothing to count."
- Mood note: "Average 3.7 (Good)." · none logged: "No mood logged this week."
- Footer: "Reviewed on Sunday · +25 XP" · game off "Reviewed on Sunday" · late "Reviewed on Tuesday" · not reviewed: no line.
- Export: busy "Preparing…" · toast "Export ready" / "grithouse-2026-12-06.json" (CSV "grithouse-2026-12-06-csv.zip") · failure banner "The export couldn’t be made: GritHouse couldn’t read your data on this device. Tap JSON or CSV to try again." Never a connection message.

## Waiting, not found, unarchive, updates (#94–#97)

- First sync on Today (nothing stored yet): H2 "Getting your habits from your account…" / "This is the first sync on this device. It takes a moment." · offline: "Your habits will appear when this device is online." (H2 alone) · first sync failed online: the H2 stays, line "Your account can’t be reached right now. GritHouse keeps trying." (#116)
- Not found (page title "Not found · GritHouse"): "This page isn’t here." / "The link may be old or mistyped." → "Go to Today" (signed out "Go to sign in") · deleted: "This habit was deleted." / "“<Workout>” is in Recently deleted for <23> more days. Restore it to bring back its history." → "Open Recently deleted" (goal: "This goal was deleted."); the count steps like the Recently deleted rows (#40): "for <N> more days" from 48 hours, "for 1 more day" from 24 to 48, "for less than a day" after, 30 until the server has seen the delete; tasks and projects the same (#112) · unknown: "This habit isn’t here." / "It may have been deleted for good, or it belongs to another account." (goal: "This goal isn’t here.", → "Go to Goals").
- Unarchive: busy "Unarchiving…" · toast "<Habit> is back on Today" / "Counts from today" (no Undo) · failed banner "This habit wasn’t brought back: this device is out of storage. Free up some space, then tap Unarchive habit again." / "This habit couldn’t be brought back on this device. Tap Unarchive habit to try again."
- Update waiting over 24 hours (Today banner): "GritHouse has an update. It takes a second." → "Update".

## Tasks and projects (M7)

- Due: "Due today" · "Due tomorrow" · "Due Thu" (next 6 days) · "Due Thu 17 Dec" · "Due 4 Jan 2027". Earlier open tasks use the same format; never "overdue" or "late". Done: "Done today" · "Done yesterday" · "Done Thu 3 Dec" · "Done 3 Dec 2025". Inbox: "Captured today" · "Captured yesterday" · "Captured Fri" (last 6 days) · "Captured 1 Dec" · "Captured 28 Dec 2025".
- Sections: "Tasks due" (Today) · "Earlier" · "Today" · "Tomorrow" · "Fri 11 Dec" · "Later" · "Done · N" · "Done and archived · N" · link "All N in Tasks › Today" · tabs "Inbox · N", "Today · N", "Upcoming", "Projects" (over 99: "99+").
- Empty: "Inbox is clear." / "Anything you capture with + lands here." · "Nothing due today." · "Nothing coming up." / "Give a task a date to see it here." · "No projects yet." / "A project groups tasks towards one result, like “Sync engine”." · Inbox hint "Open a task to give it a date, a priority, a project or a goal."
- Capture: placeholder "What needs doing?" (label "Task") · chips "Today", "Tomorrow", "High priority", "Project" (chosen: the project's name) · picker head "Add to a project", first row "No project · Inbox" · Add "Add to Inbox" / "Add to <Project>" · counter "482 / 500" from 450 · toast "Added to Inbox" (or "Added to <Project>") / the title + Undo · failure "This task wasn’t saved: this device is out of storage. Free up some space, then tap Add again." / "This task couldn’t be saved on this device. Tap Add to try again."
- Task editor: top bar "Task" · fields "Title", "Due" (None / Today / Tomorrow / Pick a day), "High priority", "Project", "Goal" ("From its project"), "Notes" ("Optional") · "Save task" · "Delete task" · error "Give the task a title." · failure "This task wasn’t saved: this device is out of storage. Free up some space, then tap Save task again." / "This task couldn’t be saved on this device. Tap Save task to try again." · guard "Leave without saving?" / "Your changes to this task’s notes will be lost." → "Keep editing" / "Leave" · done "Done Thu 3 Dec. Tap the circle to reopen it." · gone "Its project was deleted." / "Its goal was deleted." · pickers "No projects yet." + "New project" · "No goals yet."
- Projects: "New project" / "Edit project" · "Name" ("Give the project a name.") · "Goal" · "Status" Active / Done / Archived · "Create project" / "Save changes" · "Delete project" · count "5 of 8 done" / "No tasks yet" · page "0 tasks yet" · banner "Every task here is done." → "Mark project done" · "Its goal was deleted." · "Add task".
- Delete: toast "<Task> deleted" / "Find it in Recently deleted" + Undo · sheet "Delete <Project>?" / "Its 8 tasks go with it. You can restore the project and its tasks from Recently deleted for 30 days." → "Delete project" / "Cancel" · Recently deleted sublines "Project · 8 tasks · 29 days left", "Task · 12 days left".
- Tick toast: "<Task> done" / "<Project> · 6 of 8 done" (or the goal's name, or no line) + XP chip "+5 XP" / "+10 XP" the first time only + Undo · not saved "<Task> wasn’t marked done" / reopen "<Task> is still marked done".
- Small cases (#111): project save banner "This project wasn’t saved: this device is out of storage. Free up some space, then tap Save changes again." / "This project couldn’t be saved on this device. Tap Save changes to try again." (Create project on a new one) · toasts "<Project> wasn’t deleted" / "<Project> wasn’t restored" (tasks: "<Task> wasn’t deleted" / "<Task> wasn’t restored") · not found "This task isn’t here." / "This project isn’t here." / "It may have been deleted for good, or it belongs to another account." → "Go to Tasks"; deleted "This task was deleted." / "“<Task>” is in Recently deleted for N more days. Restore it to bring it back." → "Open Recently deleted" · editor banner "This task was deleted on another device. Saving brings it back." · delete sheet, 0 tasks "It has no tasks. You can restore it from Recently deleted for 30 days."; 1 task "Its 1 task goes with it. You can restore the project and its task from Recently deleted for 30 days." · restored "<Task> restored" / "Back in <Project>" or "Back in the Inbox"; "<Project> restored" / "Back in Projects with its N tasks" ("its 1 task"; none: "Back in Projects"), no Undo.

## Journal (M8)

- Locked: "Your journal is locked." / "12 entries are waiting. Enter your passphrase to read and write." (1: "1 entry is waiting"; none: "Enter your passphrase to write in it.") · field "Passphrase" + "Show"/"Hide" · "Unlock" / "Unlocking…" · "Forgot your passphrase?" · wrong "That isn’t the passphrase. Check it and try again." · entry link "This entry is locked." / "Enter your passphrase to read it." · new device "Unlock your journal on this device" / "It’s encrypted with your passphrase. Enter it once here to read and write." ("12 entries are here.") · arriving "Getting your journal from your account…" / "This is the first sync on this device. It takes a moment."; offline "Your journal will appear when this device is online." · changed elsewhere banner "Your passphrase was changed on another device. Enter the new one."
- Start again: "Start the journal again?" / "Nobody can open your journal without the passphrase, including us. Starting again deletes all 12 entries on every device, then asks for a new passphrase." / "Your habits, goals, tasks and mood stay as they are." · "Type “delete” to confirm" ("Type delete to confirm.") → "Delete 12 entries" / "Cancel" · no entries: "Nobody can open your journal without the passphrase, including us. You have no entries, so nothing is lost: set a new passphrase." → "Set a new passphrase" / "Cancel" (#130) · "Deleting…" · failures "Your journal wasn’t deleted: this device is out of storage. Free up some space, then tap Delete again." / "Your journal couldn’t be deleted on this device. Tap Delete to try again."
- Set a passphrase: errors "Use at least 8 characters. Four or more words is easiest to remember." · "The two don’t match. Type it again." · "Tick this to turn on the journal." · "Turning on…" · "Turning on the journal needs a connection once, to check it isn’t already on for your account. Your passphrase isn’t sent." · failures "The journal wasn’t turned on: this device is out of storage. Free up some space, then tap Turn on journal again." / "The journal couldn’t be turned on on this device. Tap Turn on journal to try again." · toast "Journal is on" / "Only you can read it".
- Settings › Journal: "Change passphrase" · "Turn off journal" · "It locks when GritHouse closes, or after 15 minutes in the background." · change: "Current passphrase", "New passphrase", "Type it again" → "Change passphrase" · "Re-encrypting 124 of 380…" (under 50: "Changing…") / "Keep GritHouse open. Your entries stay readable while this runs." · banner "Finishing your passphrase change: 124 of 380 done." → "Finish" · toast "Passphrase changed" / "Your other devices will ask for the new one" · failures "The passphrase wasn’t changed: this device is out of storage. Free up some space, then tap Change passphrase again." / "The passphrase couldn’t be changed on this device. Tap Change passphrase to try again." (#131) · "Changing the passphrase needs a connection." · turn off: "Turn off the journal?" / "This deletes all 12 entries on every device, and the passphrase with them. They can’t be brought back." / "Export your data first if you want a copy you can read." → "Delete 12 entries" (none: "This deletes the passphrase." → "Turn off journal") · toast "Journal is off" / "Its entries are deleted" · Settings row "Journal" with "On" / "Off" · export "Includes your journal as plain text. Keep the file somewhere safe." / locked "Your journal is locked, so it’s left out. Unlock it to include it."
- List: empty "Nothing written yet." / "Write about today, the week, or nothing in particular. Only you can read it." → "Write the first entry" · month heading "December 2026" · "More tags · 4" · "No entries tagged “work”." → "Show all entries" · unreadable "This entry can’t be read" / "It was saved with a different passphrase, or it’s damaged." · marker "Edited on two devices" · "Show 50 older" · buttons "Lock journal", "New entry".
- Entry: placeholders "Title", "Write here" · status "Saving…" / "Saved, encrypted" / "Not saved: this device is out of storage. It tries again at your next pause." · "282,000 / 300,000 characters" / "This entry is full. Start a new one to keep writing." · date button "Sunday 6 December" · XP "+5 XP for writing today" / "+5 XP earned today" · delete toast "<Title> deleted" (untitled "Entry deleted") / "Find it in Recently deleted" + Undo · Recently deleted "Journal · 29 days left" (locked: "Journal entry · Sun 6 Dec") · "<Title> restored" / "Back in Journal" (restored while locked: "Journal entry restored"; Restore needs no unlock, #133) · deleted elsewhere "This entry was deleted on another device. Writing brings it back." · not found "This entry was deleted." / "“<Title>” is in Recently deleted for N more days. Restore it to bring it back." · "This entry isn’t here." → "Go to Journal".
- Tags: field "Tag" · suggestion "“he” as a new tag" · "Tags are up to 30 characters." · "An entry has up to 10 tags."
- Two devices: banner "Edited on two devices. Both versions are kept." → "Review" · "Current · this device" / "Other version · another device" · "Sun 6 Dec, 21:42" ("Today, 21:42") · "Show all" / "Show less" · "Keep current" / "Use the other version" / "Keep both as separate entries"; with more: "Use this version" / "Keep as its own entry" · toasts "Kept the current version" / "The other one is deleted"; "Using the other version" / "The one it replaced is deleted"; "Kept both" / "The other is now its own entry"; "Deleted 2 other versions" · new entry title "<Title> (other version)" · "This version can’t be read: it was saved with a different passphrase." · while the entry is open (#132): the same Review banner above the title; the typing on screen stays current.
- Failures: "This browser can’t encrypt your journal." / "The journal needs a browser that can encrypt on the device. Open GritHouse in an up-to-date Chrome, Safari, Firefox or Edge." · "This journal needs a newer GritHouse." / "It was set up on a device with a newer version. Update to open it here." → "Update" · "Your journal can’t be opened." / "Its key check is damaged. If another device still opens your journal, change the passphrase there to repair it. Otherwise you can start again." → "Start again".
- Page titles: Journal (list, locked, entry, review) "Journal · GritHouse" (never an entry’s title) · "Set a passphrase · GritHouse" · "Journal settings · GritHouse" · "More · GritHouse".
