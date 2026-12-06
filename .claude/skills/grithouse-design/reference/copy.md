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
| Missed Thursday? Log it, up to 7 days back. | You broke your streak! |
| +1 → Get fit by March · 20/48 | Great job!! You're on fire |
| Not counting towards anything · Link to goal | Unassigned habit |
| Welcome back. Everything you built is still here. | You've been gone 12 days. Let's get back on track! |
| That sign-in link has expired. Links last 15 minutes. · Send new | Error: invalid token |

## Fixed strings
- Today footnote: "Missed a day? Tap it in the week strip to log it, up to 7 days back. Nothing resets."
- Sunday banner: "It's Sunday. Your week is ready to review." · action "Review"
- Past-day banner: "Logging for Thursday 3 Dec" · action "Back to today"
- Unlinked chip: "Not counting towards anything" · "Link to goal"
- Goal without habits: "No habits feed this yet · Link a habit"
- Toast titles: "<Habit> done" / "Weekly target hit"; unlinked effect: "Not counting towards a goal yet"
- Welcome back: "Welcome back." / "Nothing was reset. Your goals, XP and level are where you left them. This week starts fresh."
- Offline pill: "Offline · N waiting"; saved: "Saved on this phone"
- Sync notices: "Your freeze balance changed after syncing. One freeze spent on Tue was undone." · "“<Entry>” was edited on two devices. Both versions are kept."
- Errors: "That sign-in link has expired. Links last 15 minutes." · "Export needs a connection. Your data is safe on this phone."
- Sign-in (`P1-SignInStates`):
  - Busy button: "Sending link…"
  - Invalid email (field): "Enter a full email address, like name@example.com."
  - Offline: "You’re offline. Sign-in needs a connection: connect, then send again."
  - Rate limit: "Too many links asked for. You can send another in a minute." · button "Send again in 0:45"
  - Other failure: "We couldn’t send the link. Try again in a moment." · action "Try again"
  - Not a link (field): "That isn’t a GritHouse sign-in link. Copy the whole link from the email."
  - Used: "That link has already been used. Send a new one to sign in." · action "Send new"
  - Expired: "That sign-in link has expired. Links last 15 minutes." · action "Send new"
- Sync sheet (`P1-SyncStates`), title = pill text:
  - Saved on this phone, before sync (M1–M2): "Everything you log is saved on this device and works offline. Syncing with your other devices arrives in a later update." · fact "This device"
  - Saved on this phone: "Everything you log is saved here first, so it’s instant and works offline. It copies to your account in the background." · facts "Waiting to sync", "Last synced"
  - Syncing: "Copying your changes to your account. Keep using the app; nothing waits on this." · facts "Sending", "Last synced"
  - Synced: "This phone and your account match. Changes from your other devices show up here whenever this phone is online." · facts "Last synced", "Signed in as"
  - Offline: "Keep ticking as usual. Your changes are saved on this phone and will sync the next time it’s online. Nothing is lost." · facts "Waiting to sync", "Last synced"
  - "Last synced": "Just now", "N min ago" under an hour, then "Sat 5 Dec, 21:40". Counts are changes ("2 changes").
- Empty screens: Goals "No goals yet" / "A goal gives your habits somewhere to go." · Results "Nothing to count yet."
- Pending note: "<Thing> arrives in a later update." ("Adding habits…", "Creating goals…"). Never a milestone name or a date.
- Privacy line: "No ads, no trackers. Your data is never sold." Settings footer: "No ads, no trackers, data never sold. GritHouse <version>"
- Mood words: Rough, Low, Okay, Good, Great. Energy: Drained, Low, Steady, Good, High.
- Level names (default, editable in M14): Starter (1–2), Regular (3–4), Steady (5–6), Consistent (7–9), Seasoned (10+).
- Reminder pattern: "<Habit>: <cue>." e.g. "Workout: after work, 6 pm." Sunday: "Your week is ready to review."
