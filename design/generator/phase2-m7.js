// Answers to design requests #100–#110 (M7 tasks and projects). Rows 5 and 6 of the Phase 2 page.
const L = require('./lib.js');
const { c, icon, label, LABEL, h1, h2, p, small, sectionHead, bar, phone } = L;

const NAV_M7 = [['Today', 'home', 'P2-Today.dc.html'], ['Goals', 'flag', 'P1-Goals.dc.html'], ['Tasks', 'list', 'P2-TasksM7.dc.html'], ['Results', 'chart', 'P1-Results.dc.html'], ['Settings', 'gear', 'P1-Settings.dc.html']];
const SIDE_M7 = [['Today', 'home', 'L2-Today.dc.html'], ['Goals', 'flag', 'L1-Goals.dc.html'], ['Tasks', 'list', 'L2-Tasks.dc.html'], ['Results', 'chart', 'L1-Results.dc.html'], ['Settings', 'gear', 'L1-Settings.dc.html']];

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
const plain = (t, s) => `<div style="display: flex; flex-direction: column; gap: 4px; padding: 14px 0; border-bottom: 1px solid ${c('rule')};"><span style="font-size: 16px; font-weight: 600;">${t}</span>${s ? `<span style="font-size: 14px; color: ${c('muted')}; line-height: 1.4;">${s}</span>` : ''}</div>`;
const toast2 = (t, line, { xp = null, undo = true } = {}) => L.toast(`<span style="font-size: 14px; font-weight: 700;">${t}</span>${line ? `<span class="num" style="font-size: 13px;">${line}</span>` : ''}`, { xp, undo });

// ---------- task row (#102) ----------
const high = `<span style="font-size: 11px; font-weight: 700; letter-spacing: 0.04em; border: 1px solid ${c('ink')}; padding: 1px 6px; flex: none; align-self: flex-start; margin-top: 2px;">High</span>`;
const circle = (t, done, aria) => `<button aria-pressed="${done}" aria-label="${aria || t}" style="width: 44px; height: 44px; flex-shrink: 0; border: 0; background: transparent; padding: 0; display: flex; align-items: center; justify-content: center; align-self: flex-start;"><span style="width: 24px; height: 24px; border-radius: 50%; border: 2px solid ${c('ink')}; box-sizing: border-box; display: flex; align-items: center; justify-content: center; background: ${done ? c('ink') : 'transparent'}; color: ${c('inv')};">${done ? icon('check', 14, 3) : ''}</span></button>`;
const taskRow = (t, { done = false, sub: s = '', pr = false, last = false, focus = false, aria = '' } = {}) => `<div style="display: flex; align-items: flex-start; gap: 10px; min-height: 60px; padding: 8px 0; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`}">
  ${circle(t, done, aria)}
  <a href="P2-TaskEditor.dc.html" style="flex-grow: 1; min-width: 0; display: flex; gap: 8px; text-decoration: none; color: ${c('ink')}; padding-top: 10px; ${focus ? `outline: 2px solid ${c('ink')}; outline-offset: 2px;` : ''}"><span style="flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px;"><span style="font-size: 15px; font-weight: 600; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; ${done ? `color: ${c('muted')}; text-decoration: line-through;` : ''}">${t}</span>${s ? `<span class="num" style="font-size: 12px; color: ${c('muted')};">${s}</span>` : ''}</span>${pr ? high : ''}</a>
</div>`;

const navFive = (active, { rows = false } = {}) => {
  const cell = ([t, ic], i) => `<a href="#" ${t === active ? 'aria-current="page"' : ''} style="${rows ? `grid-column: span ${i < 3 ? 2 : 3};` : ''} display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; min-height: 60px; font-size: ${rows ? 22 : 11}px; font-weight: ${t === active ? 700 : 500}; text-decoration: none; color: ${t === active ? c('ink') : c('muted')}; ${t === active ? `box-shadow: inset 0 3px 0 ${c('ink')};` : ''} ${rows && i >= 3 ? `border-top: 1px solid ${c('rule')};` : ''}">${icon(ic, rows ? 28 : 20, 2)}${t}</a>`;
  return `<nav aria-label="Main" style="display: grid; grid-template-columns: repeat(${rows ? 6 : 5}, minmax(0, 1fr)); border-top: 2px solid ${c('ink')}; background: ${c('paper')};">${NAV_M7.map(cell).join('')}</nav>`;
};

// ---------- #100 nav ----------
const navBoard = {
  file: 'P2-NavM7.dc.html', title: 'Navigation from M7', w: 1200, h: 480, row: 5,
  body: board('Navigation from M7', 'Request #100. Tasks gets a tab now; nothing waits for Journal. The nav grows to five, and folds back to five when Journal and More arrive in M8.', [
    slice('01', 'M7: five tabs', `<div style="width: 320px;">${navFive('Tasks')}</div>`, 'Today · Goals · Tasks · Results · Settings, in that order. Same cell as the four-tab nav (60px, 20px icon, 11px label, ink bar on top of the current one). At 320px each cell is 64px: “Settings” keeps 8px each side.'),
    slice('02', 'Large text: three over two', `<div style="width: 320px;">${navFive('Tasks', { rows: true })}</div>`, 'Below 20em of nav width (the .nav-box container query, as P1-NavReflow), two rows on a 6-column grid: Today, Goals, Tasks over Results, Settings, each at least 44px tall. The scroll-padding reserve grows to the two-row height on every layout, as today.'),
    slice('03', 'M8 and after', rules([
      '<b>Phone:</b> Today · Goals · Tasks · Journal · More. Results moves into More › Progress as “Weekly results”; Settings becomes More’s Settings section (P2-More), with the Phase 1 Settings screen as its rows.',
      '<b>Laptop sidebar:</b> the same five as the phone at each milestone, Tasks third. From M8 the sidebar keeps Results and Settings as their own items under a rule after More’s items, because a sidebar has room: Today, Goals, Tasks, Journal, then Results, Settings.',
      '<b>Until M8</b> nothing mentions Journal or More.',
    ]), ''),
  ]),
};

// ---------- #101, #102 rows ----------
const rowsBoard = {
  file: 'P2-TaskRows.dc.html', title: 'Task rows: done, due dates, High, long text', w: 1200, h: 1060, row: 5,
  body: board('Task rows', 'Requests #101–#102. The circle marks done; the rest of the row opens the task. Nothing about a task’s date reads as a miss: an earlier date is listed first and says its day, never “overdue”, never red.', [
    slice('01', 'States', `${taskRow('Write the sync conflict tests', { sub: 'Sync engine · Due today', pr: true })}${taskRow('Book a physio session', { sub: 'Inbox · Due Tue 8 Dec' })}${taskRow('Buy resistance bands', { done: true, sub: 'Done today' })}${taskRow('HLC clock for check-ins', { sub: 'Sync engine', focus: true, last: true })}`, 'Done: filled circle with a tick, title muted and struck through (two cues, not colour alone). Focus: a 2px ink outline around the part that has focus (the circle or the body). High: the bordered tag at the right, top-aligned with the title.'),
    slice('02', 'Due labels', rules([
      'Today: “Due today” · tomorrow: “Due tomorrow”.',
      'The next 6 days: “Due Thu”. Later this year: “Due Thu 17 Dec”. Another year: “Due 4 Jan 2027”.',
      'Earlier days (still open): the same date format, “Due Tue 8 Dec”, and the row sorts first. No “overdue”, no “late”, no colour.',
      'Done: “Done today”, “Done yesterday”, “Done Thu 3 Dec”, “Done 3 Dec 2025”.',
      'Subline order: where it lives (project name, else goal name, else “Inbox”), then the date. Either part may be missing: “Sync engine”, “Due today”.',
    ]), ''),
    slice('03', 'Names for screen readers', rules([
      'Circle: aria-label “&lt;Title&gt;, high priority, due today”, with aria-pressed for done; parts that don’t apply are left out.',
      'Body: a link named by the title, with the subline as its description.',
      'Both are 44px targets; the circle sits at the top of a wrapped title.',
    ]), ''),
    slice('04', 'Long titles', `${taskRow('Write the sync conflict tests for journal versions edited on two devices at once, including the case where one is offline for a week and comes back with a passphrase change', { sub: 'Sync engine · Due today', pr: true, last: true })}`, 'Lists clamp the title at 3 lines with an ellipsis; the task editor shows all of it (up to 500 characters). Words never break; a word wider than the row wraps anywhere.'),
    slice('05', 'Large text (below 15.5em)', `<div style="width: 280px;"><div style="display: flex; gap: 10px; padding: 8px 0;">${circle('', false)}<div style="display: flex; flex-direction: column; gap: 4px; padding-top: 6px;"><span style="font-size: 30px; font-weight: 600; line-height: 1.3;">Write the sync conflict tests</span><span class="num" style="font-size: 24px; color: ${c('muted')}; line-height: 1.3;">High · Sync engine · Due today</span></div></div></div>`, 'The High tag leaves the title’s line and leads the subline as the word “High”, like a list row’s value (P1-ReflowStates). The circle keeps 44px.'),
    slice('06', 'Where a done task goes (#101)', rules([
      '<b>It stays put until the day ends.</b> Ticked in Tasks due, Tasks › Today, the Inbox or a project’s Open list, a task stays where it was, shown done, until midnight (or until the screen is opened again on another day). Nothing jumps under the finger, and Undo has a row to come back to.',
      '<b>Then</b> Inbox, Today and Tasks due drop it. It lives on its project’s Done list, or, with no project, in a collapsed “Done · N” group at the end of the Inbox tab.',
      '<b>Project Done list:</b> newest first by completion day, the first 5, then “Show N more”, which shows the rest in place.',
    ]), ''),
  ]),
};

// ---------- #104 Today's Tasks due ----------
const dueBoard = {
  file: 'P2-TasksDueStates.dc.html', title: 'Today: Tasks due', w: 1200, h: 640, row: 5,
  body: board('Tasks due on Today', 'Request #104. The section is for what is due now: today and any earlier day still open. It appears only when it has something in it.', [
    slice('01', 'Earlier and today', `<div style="display: flex; flex-direction: column;">${sectionHead('Tasks due', '3')}${taskRow('Book a physio session', { sub: 'Inbox · Due Tue 8 Dec' })}${taskRow('Write the sync conflict tests', { sub: 'Sync engine', pr: true })}${taskRow('Order the new bar', { sub: 'Get fit by March', last: true })}</div>`, 'Order: earlier days first (oldest first), then today; High before normal within a day; then the order they were made. A task due today doesn’t repeat “Due today” here (the heading says it); an earlier one says its day. Subline: project, else goal, else “Inbox”, the same on phone and laptop.'),
    slice('02', 'More than five', `<div style="display: flex; flex-direction: column;">${sectionHead('Tasks due', '8')}${taskRow('Book a physio session', { sub: 'Inbox · Due Tue 8 Dec' })}${taskRow('Write the sync conflict tests', { sub: 'Sync engine', pr: true, last: true })}<div style="padding-top: 6px;">${L.btnText('All 8 in Tasks › Today', { href: 'P2-TasksM7.dc.html' })}</div></div>`, 'At most 5 rows (2 drawn here), then a text link “All N in Tasks › Today”. Done ones count among the 5 until the day ends (P2-TaskRows 06).'),
    slice('03', 'Nothing due, past days, game off', rules([
      '<b>Nothing due:</b> the section is left out, heading and all. No empty line.',
      '<b>Past-day mode:</b> left out (tasks are not back-dated).',
      '<b>Long titles:</b> 2 lines here (Today is a glance), 3 elsewhere.',
      '<b>Game off:</b> the same section; only the tick toast loses its XP chip (P2-TaskTickStates).',
      '<b>Laptop:</b> in the aside after Mood, same rows, same cap.',
    ]), ''),
  ]),
};

// ---------- #105 capture ----------
const chip = (t, on = false, ic = '') => `<button aria-pressed="${on}" style="min-height: 44px; padding: 0 12px; border: 2px solid ${c('ink')}; background: ${on ? c('ink') : 'transparent'}; color: ${on ? c('inv') : c('ink')}; font-size: 13px; font-weight: 600; display: inline-flex; align-items: center; gap: 6px;">${ic ? icon(ic, 14, 2) : ''}${t}</button>`;
const capBox = (text, { chips = '', btn = 'Add to Inbox', extra = '', count = '', off = false } = {}) => `<div style="display: flex; flex-direction: column; gap: 12px; border-bottom: 2px solid ${c('ink')}; padding-bottom: 14px;">
  <div style="display: flex; justify-content: space-between; align-items: center;">${label('Capture')}${icon('x', 20, 2)}</div>
  <div style="display: flex; flex-direction: column; gap: 4px;"><div style="min-height: 52px; border: 2px solid ${c('ink')}; padding: 12px; font-size: 18px; font-weight: 600; ${text ? '' : `color: ${c('muted')}; font-weight: 500;`} box-sizing: border-box;">${text || 'What needs doing?'}</div>${count ? `<span class="num" style="align-self: flex-end; font-size: 12px; color: ${c('muted')};">${count}</span>` : ''}</div>
  <div style="display: flex; gap: 8px; flex-wrap: wrap;">${chips || `${chip('Today')}${chip('Tomorrow')}${chip('High priority')}${chip('Project', false, 'list')}`}</div>
  ${extra}
  <button ${off ? 'aria-disabled="true"' : ''} style="min-height: 52px; background: ${off ? 'transparent' : c('ink')}; color: ${off ? c('muted') : c('inv')}; border: 2px solid ${off ? c('rule') : c('ink')}; font-size: 15px; font-weight: 700; display: flex; align-items: center; justify-content: center; gap: 8px;">${icon('inbox', 18, 2)}${btn}</button>
</div>`;
const captureBoard = {
  file: 'P2-CaptureStates.dc.html', title: 'Capture: every state, laptop', w: 1200, h: 1520, row: 5,
  body: board('Capture', 'Request #105. Two taps from anywhere: + then Add. It writes to the device, so it never waits and never mentions the network.', [
    slice('01', 'Empty', capBox('', { off: true }), 'Opens empty, focus in the text box, keyboard up. Visible placeholder “What needs doing?” (the label “Task” stays for screen readers). Add is aria-disabled until there is text; tapping it then does nothing. Enter adds; Shift+Enter is ignored and pasted line breaks become spaces: a task title is one line.'),
    slice('02', 'Chips', capBox('Book a physio session', { chips: `${chip('Today', true)}${chip('Tomorrow')}${chip('High priority', true)}${chip('Sync engine', true, 'list')}`, btn: 'Add to Sync engine' }), 'Today and Tomorrow set the one due date: pressing one releases the other; pressing a pressed chip clears it. High priority toggles. Project opens the picker (03); once chosen the chip reads the project’s name, pressed, and Add says “Add to &lt;Project&gt;”.'),
    slice('03', 'Project picker', `<div style="display: flex; flex-direction: column;">${sectionHead('Add to a project')}${['No project · Inbox', 'Sync engine', 'Today screen', 'Home gym corner'].map((t, i) => `<label style="display: flex; align-items: center; gap: 12px; min-height: 48px; ${i < 3 ? `border-bottom: 1px solid ${c('rule')};` : ''}"><input type="radio" name="cp" ${i === 1 ? 'checked' : ''} style="width: 22px; height: 22px; margin: 0; accent-color: ${c('ink')};"><span style="font-size: 15px; font-weight: 600;">${t}</span></label>`).join('')}</div>`, 'Replaces the chips and Add inside the capture box (no second sheet); picking one returns to the box with the chip set. Active projects only, in the Projects tab’s order. With no projects the Project chip is left out.'),
    slice('04', 'Added', `${toast2('Added to Inbox', 'Book a physio session')}${toast2('Added to Sync engine', 'Write the sync conflict tests')}`, 'The box closes and focus returns to the + that opened it. Toast: “Added to Inbox” (or “Added to &lt;Project&gt;”) with the title as its line, and Undo, which deletes it at once (no Recently deleted entry for an undone capture).'),
    slice('05', 'Long, failed, offline', `${capBox('Write the sync conflict tests for journal versions edited on two devices at once, including…', { count: '482 / 500' })}${L.banner('alert', 'This task wasn’t saved: this device is out of storage. Free up some space, then tap Add again.')}`, 'From 450 characters a counter “482 / 500” shows under the box; the box stops at 500 (maxlength). A failed write: a banner above Add inside the box, text kept (other errors: “This task couldn’t be saved on this device. Tap Add to try again.”). Offline: nothing shows; it saves.'),
    slice('06', 'Laptop', `<div style="position: relative; height: 300px; border: 1px solid ${c('ink')}; font-size: 10px;"><div style="position: absolute; left: 0; top: 0; bottom: 0; width: 64px; border-right: 1px solid ${c('rule')};"></div><div style="position: absolute; left: 80px; right: 12px; top: 10px; display: flex; justify-content: space-between; align-items: center;"><b style="font-size: 16px;">Today</b><span style="width: 18px; height: 18px; background: ${c('ink')};"></span></div><div style="position: absolute; right: 12px; top: 36px; width: 200px; border: 2px solid ${c('ink')}; background: ${c('paper')}; padding: 8px; display: flex; flex-direction: column; gap: 6px;"><span style="${LABEL} font-size: 8px;">Capture</span><span style="display: block; height: 16px; border: 2px solid ${c('ink')};"></span><span style="font-size: 8px;">Today · Tomorrow · High · Project</span><span style="display: block; height: 14px; background: ${c('ink')};"></span></div></div>`, 'The + in the main column’s title row opens the same box as a dropdown under it, right-aligned to it, 480px wide, 2px ink border, no scrim (the page stays readable but inert: it is a modal dialog). Esc or a click outside closes it; focus returns to the +.'),
    slice('07', 'Large text', rules([
      'Chips wrap onto as many lines as they need; each keeps 44px.',
      'The box is at most the visual viewport tall (100dvh with the keyboard up) and scrolls inside; Add stays at its bottom, above the keyboard.',
      'At 320 · 200% the counter goes under the box, left-aligned.',
    ]), ''),
    slice('', 'Rules', rules([
      'The footnote is left out: once Tasks is in the nav the Inbox is one tap away.',
      '“Prefilled with what was typed” is dropped: capture always opens empty, except from a project’s Add task, which opens it with that project chosen.',
      'A capture lands in the Inbox unless a project is chosen. Today/Tomorrow set its date and it shows in Tasks due as well.',
    ]), ''),
  ]),
};

// ---------- #103 Tasks screen ----------
const projCard = (n, g, d, t, last = false) => `<a href="P2-Project.dc.html" style="display: flex; flex-direction: column; gap: 8px; padding: 12px 0; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`} text-decoration: none; color: ${c('ink')};"><div style="display: flex; justify-content: space-between; gap: 8px;"><span style="font-size: 15px; font-weight: 700;">${n}</span><span class="num" style="font-size: 13px; font-weight: 600;">${t ? `${d} of ${t} done` : 'No tasks yet'}</span></div>${bar(t ? Math.round(d / t * 100) : 0, { h: 3 })}${g ? `<span style="font-size: 12px; color: ${c('muted')}; display: flex; align-items: center; gap: 6px;">${icon('flag', 12, 2)}${g}</span>` : ''}</a>`;
const tasksM7 = {
  file: 'P2-TasksM7.dc.html', title: 'Tasks · Today tab', w: 390, h: 900, row: 6,
  body: phone(`
    ${L.topBar('GritHouse', { right: `${L.syncPill('saved')}<span style="width: 44px; height: 44px; background: ${c('ink')}; color: ${c('inv')}; display: flex; align-items: center; justify-content: center;">${icon('plus', 22, 2.5)}</span>` })}
    ${h1('Tasks', 48)}
    ${L.segmented(['Inbox · 3', 'Today · 3', 'Upcoming', 'Projects'], 1, { compact: true })}
    <div style="display: flex; flex-direction: column;">${sectionHead('Earlier')}${taskRow('Book a physio session', { sub: 'Inbox · Due Tue 8 Dec', last: true })}</div>
    <div style="display: flex; flex-direction: column;">${sectionHead('Today', 'Wednesday 9 December')}${taskRow('Write the sync conflict tests', { sub: 'Sync engine', pr: true })}${taskRow('Buy resistance bands', { done: true, sub: 'Home gym corner · Done today', last: true })}</div>
  `, { nav: 'Tasks', navItems: NAV_M7 }),
};
const tabsBoard = {
  file: 'P2-TasksTabs.dc.html', title: 'Tasks: tabs, empty states, order', w: 1200, h: 1300, row: 6,
  body: board('Tasks tabs', 'Request #103. Four tabs, one question each: what to sort (Inbox), what is due now (Today), what is coming (Upcoming), what it is for (Projects). Lists order themselves; there is no manual reordering in M7.', [
    slice('01', 'Inbox', `<div style="display: flex; flex-direction: column;">${taskRow('Book a physio session', { sub: 'Captured today · Due today' })}${taskRow('Look into PowerSync free tier', { sub: 'Captured Fri' })}${taskRow('Buy resistance bands', { sub: 'Captured Wed', last: true })}</div>${small('Open a task to give it a date, a priority, a project or a goal.')}`, 'Tasks with no project and no goal, newest capture first. A date alone keeps a task here (it also shows in Today or Upcoming). Giving it a project or a goal moves it out; clearing both brings it back. The tab label counts open ones: “Inbox · 3”.'),
    slice('02', 'Today', rules(['Drawn on P2-TasksM7: “Earlier” (open tasks due before today, oldest first), then “Today” (High first, then the order they were made).', 'Done ones stay in place until the day ends. Tab label “Today · N” counts open ones.']), ''),
    slice('03', 'Upcoming', `<div style="display: flex; flex-direction: column;">${sectionHead('Tomorrow')}${taskRow('HLC clock for check-ins', { sub: 'Sync engine', last: true })}${sectionHead('Fri 11 Dec')}${taskRow('Order the new bar', { sub: 'Get fit by March', last: true })}${sectionHead('Later')}${taskRow('Renew the domain', { sub: 'Inbox · Due 4 Jan 2027', last: true })}</div>`, 'Grouped by day for the next 13 days (“Tomorrow”, then “Fri 11 Dec”), then one “Later” group with each row’s date. Tasks with no date aren’t here. No count on the tab.'),
    slice('04', 'Projects', `<div style="display: flex; flex-direction: column;">${projCard('Sync engine', 'Ship GritHouse Phase 1', 5, 8)}${projCard('Home gym corner', 'Get fit by March', 1, 4)}${projCard('Garden', '', 0, 0, true)}</div>${L.btnSecondary('New project', { ic: 'plus' })}`, 'Active projects, most recently changed first, then a collapsed “Done and archived · N” link at the bottom that lists the rest. “N of M done” (the bar goes empty, not missing, at 0 of 0: “No tasks yet”). A goal line only when it has one.'),
    slice('05', 'Empty tabs', `${plain('Inbox is clear.', 'Anything you capture with + lands here.')}${plain('Nothing due today.', '')}${plain('Nothing coming up.', 'Give a task a date to see it here.')}${plain('No projects yet.', 'A project groups tasks towards one result, like “Sync engine”.')}`, 'Plain lines between rules, no button except Projects’ “New project” (as drawn in 04). Nothing reads as a miss.'),
    slice('06', 'Segmented at 320 · 200%', `<div style="width: 280px; display: flex; flex-direction: column;">${['Inbox · 3', 'Today · 3', 'Upcoming', 'Projects'].map((t, i) => `<button aria-pressed="${i === 1}" style="min-height: 52px; border: 2px solid ${c('ink')}; ${i ? 'margin-top: -2px;' : ''} background: ${i === 1 ? c('ink') : 'transparent'}; color: ${i === 1 ? c('inv') : c('ink')}; font-size: 28px; font-weight: 600; text-align: left; padding: 0 14px;">${t}</button>`).join('')}</div>`, 'The four tabs follow the segmented rule: one row while the control is at least 24em wide (four labels with counts to “99”), stacked below it. A count over 99 reads “99+”.'),
    slice('07', 'Loading and failure', rules(['The screen and its tabs follow P1-LoadingStates (title row first) and P1-ScreenLoadStates (a screen that can’t load). Switching tabs never waits: every list reads the same local data.']), ''),
    slice('', 'Order rules', rules([
      'Within a day: High first, then the order tasks were made.',
      'No drag handles and no up/down buttons in M7: <code>sort_order</code> stays unused until a design asks for manual order.',
    ]), ''),
  ]),
};

// ---------- laptop tasks ----------
const lapTasks = {
  file: 'L2-Tasks.dc.html', title: 'Tasks · laptop', w: 1280, h: 900, row: 6, expand: true,
  body: `<div style="display: flex; flex-wrap: wrap; flex-grow: 1; align-items: stretch;">
  ${L.sidebar('Tasks', SIDE_M7)}
  <main style="flex: 999 1 560px; min-width: 0; padding: 32px 40px; display: flex; flex-direction: column; gap: 24px;">
    <div style="display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; border-bottom: 2px solid ${c('ink')}; padding-bottom: 12px;">${h1('Tasks', 56)}<div style="display: flex; gap: 16px; align-items: center;"><span style="width: 44px; height: 44px; background: ${c('ink')}; color: ${c('inv')}; display: flex; align-items: center; justify-content: center;">${icon('plus', 22, 2.5)}</span>${L.helpBtnSimple()}</div></div>
    <div style="max-width: 560px;">${L.segmented(['Inbox · 3', 'Today · 3', 'Upcoming', 'Projects'], 1, { compact: true })}</div>
    <div style="display: flex; gap: 40px; align-items: flex-start;">
      <div style="flex: 1; min-width: 0; max-width: 720px; display: flex; flex-direction: column; gap: 20px;">
        <div style="display: flex; flex-direction: column;">${sectionHead('Earlier')}${taskRow('Book a physio session', { sub: 'Inbox · Due Tue 8 Dec', last: true })}</div>
        <div style="display: flex; flex-direction: column;">${sectionHead('Today', 'Wednesday 9 December')}${taskRow('Write the sync conflict tests', { sub: 'Sync engine', pr: true })}${taskRow('Buy resistance bands', { done: true, sub: 'Home gym corner · Done today', last: true })}</div>
      </div>
    </div>
  </main>
  <aside aria-label="Task" style="flex: 0 0 400px; box-sizing: border-box; border-left: 2px solid ${c('ink')}; padding: 24px; display: flex; flex-direction: column; gap: 16px;">
    <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid ${c('ink')}; padding-bottom: 10px;"><b style="font-size: 18px;">Task</b>${icon('x', 22, 2)}</div>
    ${L.field('Title', 'Write the sync conflict tests', { id: 'lt-t' })}
    ${L.segmented(['None', 'Today', 'Tomorrow', 'Pick a day'], 1, { lbl: 'Due', compact: true })}
    ${L.toggle('High priority', true)}
    ${L.listRow('Project', { right: 'Sync engine', href: '#' })}
    ${L.listRow('Goal', { right: 'From its project', href: '#', last: true })}
    ${L.btnPrimary('Save task', { ic: null })}
  </aside>
</div>`,
};

// ---------- #106 task editor ----------
const editorTitle = (done = false) => `<div style="display: flex; align-items: flex-start; gap: 10px;">${circle('Write the sync conflict tests', done, done ? 'Done. Mark not done' : 'Mark done')}<div style="flex: 1; display: flex; flex-direction: column; gap: 6px;"><label for="te-t" style="font-size: 13px; font-weight: 600;">Title</label><div id="te-t" style="min-height: 52px; border: 2px solid ${c('ink')}; padding: 12px; font-size: 18px; font-weight: 600; line-height: 1.35; box-sizing: border-box; ${done ? `color: ${c('muted')}; text-decoration: line-through;` : ''}">Write the sync conflict tests</div>${done ? small('Done Thu 3 Dec. Tap the circle to reopen it.') : ''}</div></div>`;
const editorFields = (done = false) => `${editorTitle(done)}
  ${L.segmented(['None', 'Today', 'Tomorrow', 'Pick a day'], 1, { lbl: 'Due', compact: true })}
  ${L.toggle('High priority', true)}
  <div style="display: flex; flex-direction: column;">${L.listRow('Project', { right: 'Sync engine', href: '#' })}${L.listRow('Goal', { right: 'Ship GritHouse Phase 1', sub: 'From its project', href: '#', last: true })}</div>
  <div style="display: flex; flex-direction: column; gap: 6px;"><label style="font-size: 13px; font-weight: 600;">Notes</label><div style="min-height: 96px; border: 2px solid ${c('ink')}; padding: 12px; font-size: 15px; line-height: 1.45; box-sizing: border-box; color: ${c('muted')};">Optional</div></div>`;
const taskEditor = {
  file: 'P2-TaskEditor.dc.html', title: 'Task', w: 390, h: 1000, row: 6,
  body: phone(`
    ${L.topBar('Task', { sync: null, back: 'P2-TasksM7.dc.html' })}
    ${editorFields()}
    <div style="margin-top: auto; display: flex; flex-direction: column; gap: 8px;">${L.btnPrimary('Save task', { ic: null })}<div>${L.btnText('Delete task')}</div></div>
  `, { pad: '0 20px 28px' }),
};
const editorStates = {
  file: 'P2-TaskEditorStates.dc.html', title: 'Task editor: states, pickers, laptop', w: 1200, h: 1080, row: 6,
  body: board('Task editor states', 'Request #106. Opening a task opens its editor: a full screen on phone, the right panel on laptop (L2-Tasks). Same rules as the other editors, plus a guard for unsaved notes.', [
    slice('01', 'Fields', rules([
      '<b>Title</b> (required, up to 500, wraps; Enter does nothing) · <b>Due</b>: None / Today / Tomorrow / Pick a day (shows a native date input under it, focus moves to it) · <b>High priority</b> switch · <b>Project</b> and <b>Goal</b> rows open pickers · <b>Notes</b> (optional, up to 10,000, grows with its text).',
      '<b>Done</b> is the circle beside the title: it saves at once like a tick (with the tick toast), not on Save.',
      'Save “Save task” returns to where the task was opened. Back leaves.',
    ]), ''),
    slice('02', 'Goal follows the project', `${L.listRow('Goal', { right: 'Ship GritHouse Phase 1', sub: 'From its project', href: '#', last: true })}`, 'A task in a project takes the project’s goal, shown read-only with “From its project” (change it on the project). A task with no project picks its own goal. That keeps one goal per task.'),
    slice('03', 'Pickers', `<div style="display: flex; flex-direction: column;">${sectionHead('Project')}${['None', 'Sync engine', 'Today screen'].map((t, i) => `<label style="display: flex; align-items: center; gap: 12px; min-height: 48px; ${i < 2 ? `border-bottom: 1px solid ${c('rule')};` : ''}"><input type="radio" name="tp" ${i === 1 ? 'checked' : ''} style="width: 22px; height: 22px; margin: 0; accent-color: ${c('ink')};"><span style="font-size: 15px; font-weight: 600;">${t}</span></label>`).join('')}</div>`, 'A sheet (phone) or the panel’s own sub-view (laptop): a radio list with None first, active projects (or open goals) after. Picking closes it. No projects: “No projects yet.” and a text link “New project”; no goals: “No goals yet.”.'),
    slice('04', 'Errors and saving', `${L.fieldError('Title', '', 'Give the task a title.', { id: 'te-e' })}${L.banner('alert', 'This task wasn’t saved: this device is out of storage. Free up some space, then tap Save task again.')}`, 'An empty title on Save: field error, focus there. A failed save: banner above Save, role="alert", every field kept (other errors: “This task couldn’t be saved on this device. Tap Save task to try again.”). No busy label: the write is local.'),
    slice('05', 'Unsaved changes', `${h2('Leave without saving?')}${p('Your changes to this task’s notes will be lost.')}${L.btnPrimary('Keep editing', { ic: null })}${L.btnSecondary('Leave')}`, 'Only the task editor asks, and only when Notes changed (long text is the one thing costly to lose): Back shows this sheet with “Keep editing” and “Leave”. Other changes leave silently, as in every editor.'),
    slice('06', 'Done, gone counterparts', `${editorTitle(true)}${L.listRow('Project', { right: 'None', sub: 'Its project was deleted.', href: '#', last: true })}`, 'A done task opens with the filled circle, struck title and “Done &lt;day&gt;. Tap the circle to reopen it.”; the fields stay editable. A deleted project or goal reads “None” with the line “Its project was deleted.” (or goal); an achieved or dropped goal keeps its name.'),
    slice('07', 'Swipe', rules(['There is no swipe in M7. “Swipe or open a task…” becomes “Open a task to give it a date, a priority, a project or a goal.” Every action is a button in the editor.']), ''),
    slice('08', 'Inbox rule', rules(['A task is in the Inbox while it has no project and no goal (<code>in_inbox</code> follows that on every save). A date or High alone keeps it there.']), ''),
    slice('09', 'Laptop', rules(['The right panel of L2-Tasks: 400px, the same fields top to bottom, Save at the bottom of the panel, Delete task under it. Opening another task asks to save first only under the Notes rule (05). Esc closes the panel like Back.']), ''),
  ]),
};

// ---------- #107 projects ----------
const projectStates = {
  file: 'P2-ProjectStates.dc.html', title: 'Projects: editor, goal, ends', w: 1200, h: 960, row: 6,
  body: board('Projects', 'Request #107. A project groups tasks towards one result and may serve one goal. Its progress is its tasks: in M7 tasks do not move a goal’s count (that waits for Mixed goals, M11).', [
    slice('01', 'New project', `${L.topBar('New project', { sync: null, back: '#' })}${L.field('Name', 'Home gym corner', { id: 'pe-n' })}${L.listRow('Goal', { right: 'Get fit by March', sub: 'Optional', href: '#', last: true })}${L.btnPrimary('Create project', { ic: null })}`, 'From Projects’ “New project” and the pickers’ “New project” link (which returns to the picker with it chosen). Name required, up to 200 (“Give the project a name.”). The Goal row opens the same single-choice picker as the task editor.'),
    slice('02', 'Editing', `${L.topBar('Edit project', { sync: null, back: '#' })}${L.field('Name', 'Home gym corner', { id: 'pe-n2' })}${L.listRow('Goal', { right: 'Get fit by March', href: '#', last: true })}${L.segmented(['Active', 'Done', 'Archived'], 0, { lbl: 'Status' })}${L.btnPrimary('Save changes', { ic: null })}<div>${L.btnText('Delete project')}</div>`, 'From “Edit project” on the project page. Status: Done and Archived both leave the Projects list for “Done and archived”; Done says it finished, Archived that it stopped. Neither touches its tasks.'),
    slice('03', 'Project page states', `${sub('No tasks')}<div style="display: flex; align-items: baseline; gap: 6px;"><span class="num" style="font-size: 40px; font-weight: 800;">0</span><span style="font-size: 15px; color: ${c('muted')};">tasks yet</span></div>${bar(0, { h: 6 })}${sub('All done')}${L.banner('check', 'Every task here is done.', { action: 'Mark project done' })}${sub('Goal gone')}${small('Its goal was deleted.')}`, 'No tasks: “0 tasks yet”, the empty track, then Add task. All done: no auto-complete (more tasks may come); this banner offers it. Goal deleted: the goal link is replaced by that line; achieved or dropped: the link stays with the status tag.'),
    slice('04', 'Header and actions', rules([
      'The goal link above the H1 opens that goal’s page. Under the count: “Add task” opens capture with this project chosen (P2-CaptureStates 02).',
      'Top bar right: “Edit project” (text button). Open list in the Tasks order rules; Done list per P2-TaskRows 06.',
    ]), ''),
    slice('05', 'Laptop', rules(['Main column: goal link, H1, count and bar, Open, Done. Aside (max 320px): “Edit project” and “Add task” as Secondary buttons. A task opens in the right panel over the aside, as on L2-Tasks.']), ''),
    slice('06', 'Confirmed', rules(['Goal progress is not moved by tasks in M7. A goal page shows nothing new; a project’s link to it is for finding and grouping only. Mixed goals (M11) will count tasks with a weight.']), ''),
  ]),
};

// ---------- #108 delete ----------
const deleteBoard = {
  file: 'P2-TaskDeleteStates.dc.html', title: 'Deleting tasks and projects', w: 1200, h: 780, row: 6,
  body: board('Deleting tasks and projects', 'Request #108. A task is small: delete at once with Undo. A project carries its tasks: ask once, say what goes, and keep all of it restorable for 30 days.', [
    slice('01', 'Delete a task', `${toast2('Write the sync conflict tests deleted', 'Find it in Recently deleted')}`, '“Delete task” in the editor: no confirmation; back to the list with this toast and Undo (which restores it).'),
    slice('02', 'Delete a project', `${h2('Delete Sync engine?')}${p('Its 8 tasks go with it. You can restore the project and its tasks from Recently deleted for 30 days.')}${L.btnPrimary('Delete project', { ic: null })}${L.btnSecondary('Cancel')}`, 'A confirmation sheet (laptop: the task panel). Tasks are not moved to the Inbox: they are hidden with the project (its tombstone hides them, like a habit’s check-ins) and come back with it. Toast “Sync engine deleted” / “Find it in Recently deleted” + Undo.'),
    slice('03', 'Recently deleted rows', `<div style="display: flex; flex-direction: column;">${L.listRow('Sync engine', { sub: 'Project · 8 tasks · 29 days left', right: 'Restore', href: '#' })}${L.listRow('Buy resistance bands', { sub: 'Task · 12 days left', right: 'Restore', href: '#', last: true })}</div>`, 'Tasks and projects join habits and goals in one list, newest first, with the kind first in the subline. A project’s tasks are not listed one by one. Restore a project: it and all its tasks return. Days left as request #40.'),
    slice('04', 'Restoring a task alone', rules(['A task deleted on its own whose project was deleted after it: restoring it brings it back to the Inbox (its project link is cleared). Its goal stays if the goal is still there.']), ''),
    slice('05', 'Laptop', rules(['L1-Deleted’s list with the same rows; the project confirmation uses the right panel with its scrim.']), ''),
  ]),
};

// ---------- #109 ticks ----------
const tickBoard = {
  file: 'P2-TaskTickStates.dc.html', title: 'Ticking a task: toast, XP, failure', w: 1200, h: 660, row: 6,
  body: board('Ticking a task', 'Request #109. The same rhythm as a habit tick: the circle fills under 100 ms, the 10 ms buzz, one toast. XP is paid once per task, ever.', [
    slice('01', 'In a project', `${toast2('Write the sync conflict tests done', 'Sync engine · 6 of 8 done', { xp: '+10 XP' })}`, 'Title “&lt;Task&gt; done”. Line: the project’s new count; a task with a goal and no project: the goal’s name; neither: no line. XP chip +5, or +10 for High.'),
    slice('02', 'Ticked again', `${toast2('Book a physio session done', '', { xp: null })}`, 'A task completed before (reopened, then done again) pays nothing more: no chip. The toast never says why.'),
    slice('03', 'Undo and unticking', rules(['Undo reopens it (XP stays). Unticking a done task from its circle shows no toast, like a habit. Level-up can follow a task tick exactly as a habit tick: the toast waits under it (#80).']), ''),
    slice('04', 'Not saved', `${L.toastError('Book a physio session wasn’t marked done', 'This device is out of storage. Free up some space, then tap it again.')}`, 'The circle goes back. Reopen failing: “&lt;Task&gt; is still marked done”. Other errors: “That change wasn’t saved on this device. Tap it again.”'),
    slice('05', 'Game off', `${toast2('Write the sync conflict tests done', 'Sync engine · 6 of 8 done', { xp: null })}`, 'Same toast without the chip. The buzz follows Haptics, the fill follows Celebrations, as for habits.'),
  ]),
};

// ---------- #111 small gaps ----------
const nfBox = (h, line, btn) => `${L.topBar('GritHouse', { sync: null })}${h2(h)}${p(line)}${btn}`;
const gaps = {
  file: 'P2-TaskGapStates.dc.html', title: 'Tasks: failures, not found, restored, first run', w: 1200, h: 1080, row: 7,
  body: board('Tasks: the small cases', 'Request #111. Each one reuses a pattern already drawn for habits and goals, with the task or project named.', [
    slice('a', 'Project failures', `${L.banner('alert', 'This project wasn’t saved: this device is out of storage. Free up some space, then tap Save changes again.')}${L.toastError('Sync engine wasn’t deleted', 'That change wasn’t saved on this device. Try again.')}${L.toastError('Sync engine wasn’t restored', 'This device is out of storage. Free up some space, then tap Restore again.')}`, 'Save or Create: banner above the Primary (other errors: “This project couldn’t be saved on this device. Tap Save changes to try again.”, or Create project). Delete and Restore: the not-saved toast, title saying what stuck. A task’s Delete and Restore use the same toasts with the task’s title.'),
    slice('b', 'Not found', `${nfBox('This task was deleted.', '“Book a physio session” is in Recently deleted for 23 more days. Restore it to bring it back.', L.btnPrimary('Open Recently deleted', { href: '#' }))}`, 'As P1-NotFoundStates: a deleted task or project offers Recently deleted (row focused); an unknown one reads “This task isn’t here.” / “This project isn’t here.” with “It may have been deleted for good, or it belongs to another account.” and Primary “Go to Tasks”. Deleted on another device while its editor is open: the editor stays, with a banner above the fields, “This task was deleted on another device. Saving brings it back.”'),
    slice('c', 'Deleting a small project', `${h2('Delete Garden?')}${p('It has no tasks. You can restore it from Recently deleted for 30 days.')}${small('One task: “Its 1 task goes with it. You can restore the project and its task from Recently deleted for 30 days.”')}`, 'Zero, one and many each have their sentence; the buttons don’t change.'),
    slice('d', 'Restored', `${toast2('Book a physio session restored', 'Back in the Inbox', { undo: false })}${toast2('Sync engine restored', 'Back in Projects with its 8 tasks', { undo: false })}`, 'Task: “Back in &lt;Project&gt;” or “Back in the Inbox”. Project: “Back in Projects with its N tasks” (1: “its 1 task”; 0: “Back in Projects”). No Undo, as for habits.'),
    slice('e', 'First-run Today with tasks due', rules(['Today with no habits (P1-TodayEmpty) still shows “Tasks due · N” when something is due: under the empty block’s buttons, same rows and cap. Nothing else changes.']), ''),
    slice('f', 'Laptop: task from a project', rules(['On the laptop project page a task opens in the right panel over the aside, and the page stays (P2-ProjectStates 05). Closing or saving returns focus to its row. Same from Today’s aside: the panel opens over Today.']), ''),
    slice('g', 'Captured, older', rules(['“Captured today”, “Captured yesterday”, “Captured Fri” (last 6 days), then “Captured 1 Dec”, another year “Captured 28 Dec 2025”, as the Due and Done labels.']), ''),
  ]),
};

module.exports = [navBoard, rowsBoard, dueBoard, captureBoard, tasksM7, lapTasks, tabsBoard, taskEditor, editorStates, projectStates, deleteBoard, tickBoard, gaps];
module.exports.NAV_M7 = NAV_M7;
