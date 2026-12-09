// Answers to design requests #90–#99. Row 18 of the Phase 1 page.
const L = require('./lib.js');
const GE = require('./goal-editor-parts.js');
const { c, icon, label, LABEL, h1, h2, p, small, topBar } = L;

const wideHead = (title, sub) => `<div style="display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; border-bottom: 2px solid ${c('ink')}; padding-bottom: 14px;">
  ${h1(title, 48, 'letter-spacing: -0.04em;')}<span style="font-size: 14px; color: ${c('ink2')}; max-width: 560px; text-align: right; line-height: 1.45;">${sub}</span>
</div>`;
const slice = (n, title, inner, note) => `<div style="display: flex; flex-direction: column; gap: 10px; min-width: 0;">
  <span style="${LABEL}">${n ? `<span class="num">${n}</span> · ` : ''}${title}</span>
  <div style="border: 1px solid ${c('rule')}; padding: 16px; display: flex; flex-direction: column; gap: 14px;">${inner}</div>
  ${note ? p(note, 'font-size: 13px;') : ''}
</div>`;
const grid3 = (cells) => `<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 32px; align-items: start;">${cells.join('')}</div>`;
const rules = (items) => `<div style="display: flex; flex-direction: column; gap: 8px; font-size: 13px; line-height: 1.45;">${items.map((s) => `<span>${s}</span>`).join('')}</div>`;
const board = (title, sub, cells) => `<div style="padding: 48px 56px; display: flex; flex-direction: column; gap: 32px;">${wideHead(title, sub)}${grid3(cells)}</div>`;
const sub = (t) => `<span style="${LABEL} color: ${c('muted')};">${t}</span>`;
const rb = (...lines) => GE.readBack(lines);
const rbw = (...lines) => GE.readBack(lines, { warn: true });
const toast2 = (t, line, undo = true) => L.toast(`<span style="font-size: 14px; font-weight: 700;">${t}</span><span class="num" style="font-size: 13px;">${line}</span>`, { xp: null, undo });

// A laptop drawn at about a third of its size: sidebar strip, main column, optional right panel.
const lap = (main, { panel = '', toast = '', scrim = false, cap = '' } = {}) => `<div style="display: flex; flex-direction: column; gap: 6px;">${cap ? `<span class="num" style="font-size: 12px; color: ${c('muted')};">${cap}</span>` : ''}<div style="position: relative; height: 230px; border: 1px solid ${c('ink')}; display: flex; overflow: hidden; font-size: 10px;">
  <div style="width: 52px; flex: none; border-right: 1px solid ${c('rule')}; padding: 8px 6px; display: flex; flex-direction: column; gap: 6px;"><b style="font-size: 9px;">GritHouse</b>${['Today', 'Goals', 'Results', 'Settings'].map((t) => `<span style="font-size: 8px;">${t}</span>`).join('')}</div>
  <div style="flex: 1; min-width: 0; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px;">${main}</div>
  ${scrim ? `<div style="position: absolute; inset: 0; background: rgba(0,0,0,0.25);"></div>` : ''}
  ${panel ? `<div style="position: absolute; top: 0; right: 0; bottom: 0; width: 34%; background: ${c('paper')}; border-left: 2px solid ${c('ink')}; padding: 8px 10px; display: flex; flex-direction: column; gap: 6px;">${panel}</div>` : ''}
  ${toast ? `<div style="position: absolute; left: 64px; bottom: 6px; width: ${toast === 'wide' ? '46%' : '40%'}; min-height: 20px; background: ${c('ink')}; color: ${c('inv')}; font-size: 8px; padding: 5px 7px; box-sizing: border-box;">${toast === 'wide' ? 'Workout · 2 of 3 this week<br>Get fit by March 19 / 48 &nbsp;&nbsp; Undo' : 'Workout · 2 of 3 this week · Undo'}</div>` : ''}
</div></div>`;
const bar = (w, h = 6, fill = 'rule') => `<span style="display: block; width: ${w}; height: ${h}px; background: ${c(fill)};"></span>`;
const lines = (n, w = '90%') => Array(n).fill(bar(w)).join('');
const ptitle = (t) => `<div style="display: flex; justify-content: space-between; border-bottom: 2px solid ${c('ink')}; padding-bottom: 4px;"><b style="font-size: 10px;">${t}</b><span>✕</span></div>`;

// ---------- #90–#92 read-back cases ----------
const readCases = {
  file: 'P1-GoalReadBackCases.dc.html', title: 'Goal editor: every read-back case', w: 1200, h: 2580, row: 18,
  body: board('This goal, every case', 'Requests #90–#92. The sentence is built from parts in a fixed order: what counts, the dates, the Aim, then at most two short lines: a cut-week line and the warning. Each part below is the whole set of strings.', [
    slice('01', 'Total, by dates (#90a, d)', `${sub('Start and end')}${rb('Every tick of Workout counts, from 4 January 2027 to 28 March 2027. Aim: 48 workouts, about 4 a week.')}${sub('Start, no end')}${rb('Every tick of Workout counts, from 4 January 2027. Aim: 48 workouts, no end date.')}${sub('End date passed')}${rbw('Every tick of Workout counts, from today to 28 November 2026. Aim: 48 workouts.', 'The end date has passed, so nothing more will count. Move it, or leave it to keep the goal as it ended.')}${sub('Target already reached (editing)')}${rb('Every tick of Workout counts, from the day it was linked to 28 February 2027. Aim: 48 workouts; 50 counted already.')}`, 'A start date ahead or behind reads “from &lt;date&gt;”. Pace needs weeks left and something to go; otherwise the Aim ends at the target. A start later than today still paces over the weeks from the start.'),
    slice('02', 'Consistency, by dates (#90b, e)', `${sub('End, no start · new')}${rb('A week counts when Code for an hour hits its weekly target. Aim: 10 of the 12 weeks from this week to 28 March 2027: 2 weeks to spare.')}${sub('Editing, something counted')}${rb('A week counts when Code for an hour hits its weekly target. Aim: 10 weeks. 4 counted so far and 9 weeks left to 28 March 2027: 3 weeks to spare.')}${sub('Start, no end, cut first week')}${rb('A week counts when Code for an hour hits its weekly target. Aim: 12 weeks, no end date.', 'The first week starts on a Wednesday, so it asks only for what fits in the days left.')}`, 'No start date counts from now, so the weeks are this week (it is not cut: a link made today counts its days from today the same way) to the end. Once anything has counted, the Aim switches to the goal page’s facts: counted so far, weeks left, spare. The cut-week line needs only the date that cuts.'),
    slice('03', 'Dates that can’t work (#90c)', `${rb('A week counts when Code for an hour hits its weekly target.')}`, 'End before start: the dates and the Aim are left out until they are fixed; nothing else is added (Save shows the field error, P1-GoalEditorStates 03). The same for a half-typed date or one outside 2000–9999.'),
    slice('04', 'Lines together (#91a–c)', `${sub('First week cut and too many')}${rbw('A week counts when Code for an hour hits its weekly target.', 'The first week starts on a Wednesday, so it asks only for what fits in the days left.', 'Aim: 14 weeks, but 6 January 2027 to 28 March 2027 holds 12. Lower the target or move the end date.')}${sub('Both ends cut')}${rb('A week counts when Code for an hour hits its weekly target. Aim: 10 of the 12 weeks from 6 January 2027 to 25 March 2027: 2 weeks to spare.', 'The first week starts on a Wednesday and the last ends on a Thursday, so each asks only for what fits in its days.')}${sub('Last week cut')}${rb('… Aim: 10 of the 12 weeks from 4 January 2027 to 25 March 2027: 2 weeks to spare.', 'The last week ends on a Thursday, so it asks only for what fits in the days up to then.')}`, 'Order: sentence, cut-week line, warning (the warning is always last and the only line with the icon).'),
    slice('05', 'No habit, one week, big numbers (#91d–f)', `${sub('No habit, target set')}${rb('Nothing feeds this goal yet, so nothing will count. Tick a habit above, or link one later from its editor. Aim: 48 workouts, about 4 a week.')}${sub('A one-week goal')}${rb('A week counts when Run hits its weekly target. Aim: the one week from 4 January 2027 to 10 January 2027, so it has to count.')}${rbw('A week counts when Run hits its weekly target.', 'Aim: 2 weeks, but 4 January 2027 to 10 January 2027 holds 1 week. Lower the target or move the end date.')}${sub('Large target')}${rb('Every tick of Workout counts, from today. Aim: 1,000,000 ticks, no end date.')}`, 'Confirmed: the Aim stays after the no-habit sentence. A goal whose dates hold one week uses this wording whatever the target; “holds 1 week” in the singular, “holds 12” otherwise. Numbers take thousands separators everywhere in the sentence.'),
    slice('06', 'Habit rows and captions (#92)', `${GE.check('Piano', 'Tue · its week counts when that day is ticked', false)}${GE.check('Call home', '1 time a week · its week counts at 1 tick', false)}${GE.check('Stretch, 10 min', 'Daily · its week counts at 7 ticks', false, true)}${sub('Habit editor caption, Times a week at 1')}${small('Any day counts.')}`, '(a) One set day: “&lt;Day&gt; · its week counts when that day is ticked”; two or more: “at all N”. (b) Confirmed: “1 time a week · its week counts at 1 tick”. (c) “Daily”, as everywhere; P1-GoalEditorGuide 05 is corrected. (d) Confirmed: “Any day counts.” at 1, “Any N days count.” from 2.'),
    slice('07', 'Consistency with no start, edge cases (#113)', `${sub('End passed')}${rbw('A week counts when Code for an hour hits its weekly target. Aim: 10 weeks, to 28 November 2026.', 'The end date has passed, so nothing more will count. Move it, or leave it to keep the goal as it ended.')}${sub('Too many weeks')}${rbw('A week counts when Code for an hour hits its weekly target.', 'Aim: 14 weeks, but this week to 28 March 2027 holds 12. Lower the target or move the end date.')}${sub('One week')}${rb('A week counts when Run hits its weekly target. Aim: the one week from this week to 13 December 2026, so it has to count.')}${sub('Editing: reached, or short')}${rb('A week counts when Code for an hour hits its weekly target. Aim: 10 weeks; 11 counted already.')}${rb('A week counts when Code for an hour hits its weekly target. Aim: 10 weeks. 4 counted so far and 3 weeks left to 28 March 2027: 3 weeks short.')}`, 'No start date reads “this week” where a start date would go, so every case of 02, 04 and 05 has its no-start form; none is left out.'),
    slice('08', 'Dates and the other combinations (#113)', rules([
      '<b>Dates.</b> One rule for the read-back: day, month and year, never a weekday (“28 February 2027”), the current year included. P1-GoalEditorGuide 02 is corrected. The goal page keeps its own weekday dates.',
      '<b>End date today.</b> Total: “… from today to 9 December 2026. Aim: 48 workouts.” No pace (no week left to pace over) and no warning: today still counts.',
      '<b>End passed and target reached.</b> The reached Aim (“Aim: 48 workouts; 50 counted already.”), then the end-passed warning. Both are true.',
      '<b>Target empty or invalid.</b> The cut-week line still shows: it depends only on the dates. The Aim is left out until the Target is valid.',
    ]), ''),
  ]),
};

// ---------- #93 laptop toasts ----------
const lapToasts = {
  file: 'L1-Toasts.dc.html', title: 'Toasts on laptop', w: 1200, h: 1040, row: 18,
  body: board('Toasts on laptop', 'Request #93. One place for every toast: the bottom-left corner of the main column, the same corner on every screen, so the eye learns it. The page reserves its height so the toast never covers the last row.', [
    slice('01', 'Today', lap(`<b style="font-size: 14px;">Today</b>${lines(5)}`, { toast: 'narrow' }), 'Fixed to the viewport, 16px from the bottom; its left edge is the main column’s content edge (after the sidebar and the main padding). Width: the list column, at most 480px. Above the content, below panels.'),
    slice('02', 'Goal pane open', lap(`<b style="font-size: 14px;">Goals</b><div style="display: flex; gap: 8px;"><div style="flex: 1;">${lines(4)}</div><div style="flex: 1; border-left: 1px solid ${c('rule')}; padding-left: 6px;">${lines(4)}</div></div>`, { toast: 'narrow' }), 'Still the main column’s left edge, under the list, never under the goal pane; at most 480px, or the list column if narrower.'),
    slice('03', 'Editor with an aside', lap(`<b style="font-size: 14px;">New goal</b><div style="display: flex; gap: 8px;"><div style="flex: 3;">${lines(5)}</div><div style="flex: 2;">${lines(2, '80%')}</div></div>`, { toast: 'narrow' }), 'Same corner, under the form column. An editor that saves navigates away first, so its toast shows on the screen it lands on.'),
    slice('04', 'At 200% text', lap(`<b style="font-size: 14px;">Today</b>${lines(4)}`, { toast: 'wide' }), 'The width stays at most 480px; the toast grows upwards and wraps as on phone (P1-ReflowStates: Undo drops under the text). The reserved space follows its real height.'),
    slice('05', 'With a panel open', lap(`<b style="font-size: 14px;">Today</b>${lines(4)}`, { panel: `${ptitle('Help · Today')}${lines(5)}`, toast: 'narrow' }), 'The right panel (Help, Sync, a load failure) never shifts it: the toast is on the left, the panel on the right, and the toast’s width is capped to the space left of the panel, keeping the main padding (40px) between the toast and the panel’s edge. Both stay usable. The task panel is non-modal (no scrim, the page shifts): toasts show beside it the same way.'),
    slice('06', 'With a modal panel (scrim)', lap(`<b style="font-size: 14px;">Today</b>${lines(4)}`, { panel: `${ptitle('Link to goal')}${lines(4)}`, scrim: true }), 'While a modal panel is open, a new toast waits and shows when it closes (it is the result of the panel’s action). A not-saved error from inside the panel is a banner in the panel instead, as on phone. An error toast raised behind the panel (a background write) waits too: it has no timeout, so it shows when the panel closes. Modal: Link, Mood saved, Confirm, Picker.'),
  ]),
};

// ---------- #94 loading ----------
const phMini = (inner, cap) => `<div style="display: flex; flex-direction: column; gap: 6px;"><span class="num" style="font-size: 12px; color: ${c('muted')};">${cap}</span><div style="width: 200px; height: 300px; border: 1px solid ${c('ink')}; padding: 10px 12px; box-sizing: border-box; display: flex; flex-direction: column; gap: 8px; font-size: 10px;">${inner}</div></div>`;
const wm = `<div style="display: flex; justify-content: space-between; border-bottom: 1px solid ${c('rule')}; padding-bottom: 6px;"><b style="font-size: 11px;">GritHouse</b></div>`;
const loading = {
  file: 'P1-LoadingStates.dc.html', title: 'Waiting: first open, screens, sheets, first sync', w: 1200, h: 1240, row: 18,
  body: board('While it waits', 'Request #94. Nothing moves and nothing spins. Most waits end in a frame or two, so nothing is shown for the first 300 ms; after that, only what is already known: the wordmark, a title. Never a skeleton.', [
    slice('01', 'First open', `<div style="display: flex; gap: 16px;">${phMini('', '0–300 ms')}${phMini(wm, 'After 300 ms')}</div>`, 'While the session and the local database open: the background colour (as now) for 300 ms, then the wordmark row of L1/P1-ScreenLoad, drawn by index.html’s own CSS (no JS, a few hundred bytes). Today replaces it. Laptop: the same row at the top left, no sidebar yet.'),
    slice('02', 'A screen’s first visit', `<div style="display: flex; gap: 16px;">${phMini(`${wm}<span style="${LABEL} font-size: 8px;">Today</span>${lines(5)}`, 'Tap Goals: Today stays')}${phMini(`${wm}<b style="font-size: 18px;">Goals</b>`, 'After 300 ms')}</div>`, 'The old screen stays and the nav marks the new tab at once. After 300 ms the new screen’s title row (its H1, from the route table; no body) replaces it. When the chunk arrives the body fills in. Failure follows #65 (L1/P1-ScreenLoad). Laptop: the same in the main column.'),
    slice('03', 'A sheet or panel', `<div style="display: flex; gap: 16px;">${phMini(`${lines(3)}<div style="margin-top: auto; border-top: 2px solid ${c('ink')}; padding-top: 6px; display: flex; flex-direction: column; gap: 6px;"><b style="font-size: 11px;">Link to goal</b></div>`, 'Opens at once')}</div>`, 'The sheet (phone) or right panel (laptop) opens at once with its title and close button, the body empty; the body fills in when the chunk arrives. Failure follows #66–67 (SheetFailed inside it). Focus goes to the title, so a screen reader hears where it is.'),
    slice('04', 'Today on a new device', `${phMini(`${wm}<span style="${LABEL} font-size: 8px;">Tuesday 8 December</span><b style="font-size: 18px;">Today</b><span style="font-size: 11px; font-weight: 600;">Getting your habits from your account…</span><span style="font-size: 9px; color: ${c('muted')};">This is the first sync on this device. It takes a moment.</span>`, 'First sync, nothing pulled yet')}`, 'Shown only while the first sync runs and nothing is stored: H2 “Getting your habits from your account…” and the line. Rows appear as they are stored. If the first sync ends with no habits: P1-TodayEmpty. Offline before anything arrives: “Your habits will appear when this device is online.” (same place, no line).'),
    slice('', 'Rules', rules([
      '<b>300 ms.</b> The first-open row and a screen’s title row show after 300 ms; a sheet or panel opens at once, because it answers the tap (03). Nothing animates in (reduced motion or not).',
      '<b>Title row.</b> The H1 the screen will show: an item’s own name from the store (the goal’s name, the task’s title, the project’s name), never a generic “Goal”. An editor shows its top bar with Back and the label (“New habit”, “Edit goal”): Back works while it waits.',
      '<b>First sync fails online.</b> Today keeps “Getting your habits from your account…” with the line “Your account can’t be reached right now. GritHouse keeps trying.” Never the empty Today until a pull has finished. Offline: the H2 “Your habits will appear when this device is online.” alone.',
      '<b>No spinner, no skeleton,</b> no progress bar. A wait that turns into a failure becomes the drawn failure screens.',
      '<b>Budget.</b> Only the first-open row is in index.html; the rest reuse components already in the entry chunk.',
    ]), ''),
  ]),
};

// ---------- #95 not found ----------
const nf = (h, line, btn, extra = '') => `${topBar('GritHouse', { sync: null })}${h2(h)}${p(line)}${extra}${btn}`;
const notFound = {
  file: 'P1-NotFoundStates.dc.html', title: 'Not found: addresses, habits, goals', w: 1200, h: 1120, row: 18,
  body: board('Not found', 'Request #95. A wrong address never lands somewhere else silently: it says what isn’t here and offers one way on. Page title “Not found · GritHouse”. Laptop: the same text in the main column, sidebar showing, no tab current.', [
    slice('01', 'Unknown address', nf('This page isn’t here.', 'The link may be old or mistyped.', L.btnPrimary('Go to Today', { href: 'P1-Today.dc.html' })), 'Any path the router doesn’t know (/foo, /goals/x/y). The URL stays as typed. Signed out: the same screen with Primary “Go to sign in”.'),
    slice('02', 'A habit or goal that was deleted', nf('This habit was deleted.', '“Workout” is in Recently deleted for 23 more days. Restore it to bring back its history.', L.btnPrimary('Open Recently deleted', { href: 'P1-Deleted.dc.html' }), ''), 'A known id with a tombstone, for the habit editor, the goal page and the goal editor alike (“This goal was deleted.”, with its name). Recently deleted opens with that row focused. The count steps with the row’s (#40): “for 23 more days”, “for 1 more day” (24 to 48 hours), then “for less than a day” in the last 24 hours; 30 until the server has seen the delete. Tasks and projects say the same.'),
    slice('03', 'Unknown or another account’s', nf('This habit isn’t here.', 'It may have been deleted for good, or it belongs to another account.', L.btnPrimary('Go to Today', { href: 'P1-Today.dc.html' })), 'An id this device has never stored or that was purged: the existing goal copy (“This goal isn’t here.”) now also for the goal editor, and the same for habits. A goal opens with Primary “Go to Goals”.'),
    slice('', 'Rules', rules([
      '<b>Signed out.</b> Any app address opens Sign in, and after signing in the app goes to that address; then it is judged as above. An unknown address signed out: 01’s text under the wordmark row of the load-failed screen, no nav; laptop the same in a 480px column at the top left, no sidebar.',
      '<b>Addresses.</b> /index.html opens Today; every other unknown path is 01. The page title is “Not found · GritHouse” in every state.',
      '<b>One way on.</b> Each state has one button only: an unknown goal loses its second link (“Recently deleted”), since a deleted one now has 02.',
      '<b>Before the first sync.</b> On a new device an id may simply not have arrived yet: while the first sync runs, the screen shows the title row only (P1-LoadingStates 02) and is judged when the sync ends.',
      '<b>Nav.</b> These screens show the nav (phone) or sidebar (laptop) with nothing current; Help is the Today help.',
    ]), ''),
  ]),
};

// ---------- #96 unarchive ----------
const unarchive = {
  file: 'P1-UnarchiveStates.dc.html', title: 'Unarchive with edits', w: 1200, h: 880, row: 18,
  body: board('Unarchive with edits', 'Request #96. Unarchive is one write: the edits and the return to Today save together or not at all, so there is never a half-done state to explain.', [
    slice('01', 'Edited, ready', `${L.field('Name', 'Workout, 30 min', { id: 'u1' })}${small('Archived 3 November. Its check-ins are kept.')}${L.btnPrimary('Unarchive habit', { ic: null })}`, 'Fields stay editable on an archived habit. Primary “Unarchive habit” saves what changed and brings it back in the same write. Back leaves without saving (as any editor).'),
    slice('02', 'An invalid field', `${L.fieldError('Name', '', 'Give the habit a name, like “Read 20 pages”.', { id: 'u2' })}${L.btnPrimary('Unarchive habit', { ic: null })}`, 'Same messages and focus as Save (P1-HabitEditorStates): the first invalid field gets focus; nothing is saved and the habit stays archived.'),
    slice('03', 'Busy, then back', `<button aria-busy="true" style="min-height: 52px; width: 100%; background: ${c('ink')}; color: ${c('inv')}; border: 2px solid ${c('ink')}; font-size: 15px; font-weight: 700;">Unarchiving…</button>${toast2('Workout, 30 min is back on Today', 'Counts from today', false)}`, '“Unarchiving…” with aria-busy while it writes. Then Today with the toast “<Habit> is back on Today” / “Counts from today”, edits or not, using the saved name. No Undo (archive it again from the editor).'),
    slice('04', 'Failed', `${L.banner('alert', 'This habit wasn’t brought back: this device is out of storage. Free up some space, then tap Unarchive habit again.')}${L.btnPrimary('Unarchive habit', { ic: null })}${L.banner('alert', 'This habit couldn’t be brought back on this device. Tap Unarchive habit to try again.')}`, 'Above the Primary, role="alert". Nothing was saved, the habit is still archived, and every field keeps what was typed.'),
    slice('05', 'Laptop', rules(['L1-HabitEditor’s form column holds the same states in the same places: the banner above the Primary, the busy label on it, errors on their fields. The toast follows L1-Toasts on Today.']), ''),
    slice('', 'Rules', rules([
      'A schedule edit made here is a version effective today, written in the same transaction as the unarchive.',
      'If only Unarchive is wanted, nothing changes but the archive flag: the same button, the same toast.',
    ]), ''),
  ]),
};

// ---------- #97 updates ----------
const updates = {
  file: 'P1-UpdateStates.dc.html', title: 'A new version is ready', w: 1200, h: 460, row: 18,
  body: board('A new version', 'Request #97. A new version never interrupts. It waits for a moment when a reload costs nothing, and asks only when that moment doesn’t come.', [
    slice('01', 'When it reloads by itself', rules([
      'Only when no input is at risk: no editor open (edited or not, focused or not), no sheet or panel open, no field focused.',
      'And at a quiet moment: the tab is hidden (visibilitychange) on any screen that passes the line above, or the app is on Today and has had no input for 60 s (a pointer, key, wheel or touch anywhere in the page).',
      'After the reload nothing is announced: the page looks as it did. Scroll position on Today is kept.',
    ]), ''),
    slice('02', 'When it can’t find a moment', `${L.banner('sync', 'GritHouse has an update. It takes a second.', { action: 'Update', tone: 'plain' })}`, 'After 24 hours waiting, this banner on Today (where the Sunday banner sits, under it if both). Update reloads at once. Not dismissable; it goes after the reload. Past-day mode too. Not on the first-run Today (no habits): the idle reload takes care of it. Laptop: top of the list column, above the rows (the Sunday banner is in the aside).'),
    slice('03', 'Offline and other screens', rules([
      'Offline: the new version is already installed, so the reload works offline; the same rules apply.',
      'The Sync panel and the load-failed screen are not changed: a reload asked for by “Try again” there takes the new version too.',
      'A reload never happens while LoadFailed or the Level-up screen shows.',
    ]), ''),
  ]),
};

// ---------- #98 laptop panels ----------
const lapPanels = {
  file: 'L1-PanelStates.dc.html', title: 'Laptop panels: sync, can’t load, export', w: 1200, h: 740, row: 18,
  body: board('Laptop panels', 'Request #98. Every phone sheet state is the same content in the laptop right panel: min(400px, 100%) wide, full height, 2px ink left edge, title row with the state’s icon and a 44px close over a 2px rule. Non-modal, like Help.', [
    slice('01', 'Sync', lap(`<b style="font-size: 14px;">Settings</b>${lines(5)}`, { panel: `${ptitle('Synced')}${lines(2)}<span style="font-size: 8px; color: ${c('muted')};">Last synced · 2 min ago</span><span style="font-size: 8px; color: ${c('muted')};">Waiting to sync · Nothing</span>` }), 'P1-SyncStates and P1-SyncEdgeStates as they are, top to bottom: paragraph, fact list, then the action (Try again full width of the panel, its busy “Syncing…” and failure banner above it). The pill in the sidebar opens it.'),
    slice('02', 'Can’t load', lap(`<b style="font-size: 14px;">Today</b>${lines(4)}`, { panel: `${ptitle('Link to goal')}<span style="font-size: 9px; font-weight: 600;">This couldn’t load.</span><span style="display: block; height: 16px; background: ${c('ink')};"></span>`, scrim: false }), 'A panel that fails to load keeps its own title and shows SheetFailed inside (P1-ScreenLoadStates sheet slices), Try again full width. Task panels keep their scrim.'),
    slice('03', 'Export', lap(`<b style="font-size: 14px;">Settings</b>${lines(2)}<div style="display: flex; gap: 4px; justify-content: flex-end;"><span style="border: 1px solid ${c('ink')}; padding: 2px 6px; font-size: 8px;">Preparing…</span><span style="border: 1px solid ${c('rule')}; color: ${c('muted')}; padding: 2px 6px; font-size: 8px;">CSV</span></div>${lines(2)}`, { toast: 'narrow' }), 'Export stays in its Settings row (it is not a panel). P1-ExportStates’ busy and failure apply to the content-width buttons at the right of the row; the failure banner sits above the row at the column’s width; “Export ready” is a toast (L1-Toasts).'),
    slice('', 'Large text', rules(['At 200% the panel stays min(400px, 100%) and scrolls as one column; fact rows stack label over value below 15.5em, as a list row’s value joins its subline.']), ''),
  ]),
};

// ---------- #99 laptop states ----------
const lapStates = {
  file: 'L1-EditorStates.dc.html', title: 'Laptop: editor and sheet states', w: 1200, h: 820, row: 18,
  body: board('Laptop states', 'Request #99. Every phone state board applies on laptop inside the matching laptop layout, with the copy unchanged. These are the only differences.', [
    slice('01', 'Editors (habit, goal)', lap(`<b style="font-size: 14px;">New goal</b><div style="display: flex; gap: 8px;"><div style="flex: 3; display: flex; flex-direction: column; gap: 5px;"><span style="font-size: 8px; font-weight: 600;">Goal</span><span style="display: block; height: 12px; border: 2px solid ${c('ink')};"></span><span style="font-size: 8px; font-weight: 600;">⚠ Give the goal a name.</span>${lines(3)}</div><div style="flex: 2; border-top: 2px solid ${c('ink')}; padding-top: 4px;">${lines(3, '80%')}</div></div>`), 'Field errors, save-failed banners (above the Primary), the locked goal type, the archived habit and Unarchive: all in the form column, in the phone’s order. Focus on Save goes to the first invalid field, which scrolls into view under the title row; the sticky “This goal” aside stays where it is and keeps reading back.'),
    slice('02', 'Link panel, Recently deleted', lap(`<b style="font-size: 14px;">Recently deleted</b>${lines(5)}`, { panel: `${ptitle('Link to goal')}${lines(4)}`, scrim: true }), 'P1-LinkStates inside L1-LinkGoal’s 400px panel (banners above its Save). P1-DeletedStates inside L1-Deleted’s list column (max 720px), Restore’s toast per L1-Toasts.'),
    slice('03', 'Welcome back, tick failed', lap(`<b style="font-size: 14px;">Welcome back</b>${lines(4)}`, { toast: 'narrow' }), 'P1-WelcomeBackStates inside L1-WelcomeBack’s layout. The tick-failed toast is the not-saved toast in L1-Toasts’ place; its close stays top-right.'),
    slice('', 'Rules', rules([
      '<b>Widths.</b> Banners span their column (form column, list column, panel), never the whole main area.',
      '<b>Focus order.</b> Main column top to bottom, then the aside, then an open panel.',
      '<b>Large text.</b> At 200% the aside drops under the form column (the flex-wrap already there), after Create goal; it stops being sticky.',
    ]), ''),
  ]),
};

module.exports = [readCases, lapToasts, loading, notFound, unarchive, updates, lapPanels, lapStates];
