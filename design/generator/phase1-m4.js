// Answers to design requests #41–#46 (M4 goals). Rows 11 and 12 of the Phase 1 page.
const L = require('./lib.js');
const { HC, HABITS, GOALS, weekLabel } = require('./data.js');
const { c, icon, label, LABEL, h1, h2, p, small, sectionHead, phone, topBar, bar, SIDE_P1, lapHead, backLink } = L;

const wideHead = (title, sub) => `<div style="display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; border-bottom: 2px solid ${c('ink')}; padding-bottom: 14px;">
  ${h1(title, 48, 'letter-spacing: -0.04em;')}<span style="font-size: 14px; color: ${c('ink2')}; max-width: 560px; text-align: right; line-height: 1.45;">${sub}</span>
</div>`;
const slice = (n, title, inner, note) => `<div style="display: flex; flex-direction: column; gap: 10px; min-width: 0;">
  <span style="${LABEL}"><span class="num">${n}</span> · ${title}</span>
  <div style="border: 1px solid ${c('rule')}; padding: 16px; display: flex; flex-direction: column; gap: 14px;">${inner}</div>
  ${note ? p(note, 'font-size: 13px;') : ''}
</div>`;
const grid3 = (cells) => `<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 32px; align-items: start;">${cells.join('')}</div>`;
const rules = (items) => `<div style="display: flex; flex-direction: column; gap: 8px; font-size: 13px; line-height: 1.45;">${items.map((s) => `<span>${s}</span>`).join('')}</div>`;
const board = (title, sub, cells) => `<div style="padding: 48px 56px; display: flex; flex-direction: column; gap: 32px;">${wideHead(title, sub)}${grid3(cells)}</div>`;
const toast2 = (title, line, undo = true) => L.toast(`<span style="font-size: 14px; font-weight: 700;">${title}</span><span class="num" style="font-size: 13px;">${line}</span>`, { xp: null, undo });
const errLine = (id, msg) => `<span id="${id}" style="display: flex; gap: 6px; align-items: flex-start; font-size: 13px; font-weight: 600; line-height: 1.35;">${icon('alert', 16, 2, 'margin-top: 1px;')}${msg}</span>`;
const plain = (t, s) => `<div style="display: flex; flex-direction: column; gap: 4px; padding: 14px 0; border-bottom: 1px solid ${c('rule')};"><span style="font-size: 16px; font-weight: 600;">${t}</span><span style="font-size: 14px; color: ${c('muted')}; line-height: 1.4;">${s}</span></div>`;
const rowOf = (h, over = {}) => Object.assign({ name: h.name, color: h.color, cue: h.cue, week: weekLabel(h), done: h.done, goal: h.goal, unlinked: h.unlinked }, over);
const sub = (t) => `<span style="${LABEL} color: ${c('muted')};">${t}</span>`;

const CAP_SHEET = 'Counts from today. Ticks from earlier days don’t count towards a newly linked goal.';
const CAP_HABIT = 'A goal counts this habit’s ticks from the day you link it. Untick a goal and it stops counting from today; what it already counted stays.';
const CAP_GOAL = 'A habit counts from the day you link it. Untick one and it stops counting from today; what it already counted stays.';

const check = (n, s, on, last, err = '') => `<label style="display: flex; align-items: center; gap: 12px; min-height: 56px; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`}"><input type="checkbox" ${on ? 'checked' : ''} ${err ? `aria-describedby="${err}"` : ''} style="width: 24px; height: 24px; margin: 0; accent-color: ${c('ink')};"><span style="flex-grow: 1; display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 15px; font-weight: 600;">${n}</span>${s ? `<span class="num" style="font-size: 12px; color: ${c('muted')};">${s}</span>` : ''}</span></label>`;
const typeCells = (sel) => `<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1px; background: ${c('ink')}; border: 1px solid ${c('ink')};">
  ${[['Total', 'Each tick adds 1. “Exercise 48 times by end of Feb.”'], ['Consistency', 'Each week a habit hits its target counts 1. “4 sessions a week for 12 weeks.”']].map(([t, d], i) => `<div style="background: ${i === sel ? c('ink') : c('paper')}; color: ${i === sel ? c('inv') : c('ink')}; padding: 10px 12px; display: flex; flex-direction: column; gap: 4px;"><b style="font-size: 13px;">${t}</b><span style="font-size: 12px; line-height: 1.35; ${i === sel ? '' : `color: ${c('ink2')};`}">${d}</span></div>`).join('')}
</div>`;
const lockedType = (t, s) => `<div style="display: flex; flex-direction: column; gap: 6px;"><span style="font-size: 13px; font-weight: 600;">How habits count</span><div style="display: flex; align-items: center; gap: 10px; min-height: 48px; box-sizing: border-box; border: 1px solid ${c('rule')}; padding: 8px 12px;">${icon('lock', 16, 2)}<span style="display: flex; flex-direction: column; gap: 2px;"><b style="font-size: 15px;">${t}</b><span style="font-size: 12px; color: ${c('muted')};">${s}</span></span></div>${small('Locked once something has counted. To count another way, start a new goal.')}</div>`;
const HINT_START = 'Optional. Empty: it counts from now.';
const HINT_END = 'Optional. Empty: no end date.';
const HINT_TOTAL = 'Ticks in total, from the habits that feed it.';
const HINT_CONS = 'Weeks in which a habit that feeds it hits its weekly target.';
const HINT_UNIT = 'What one tick is, like “workouts”. Empty: “ticks”.';
const dates = (s, e) => `<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;">${L.field('Starts', s, { id: 'ge-s-' + s, type: 'date', hint: HINT_START })}${L.field('Ends', e, { id: 'ge-e-' + e, type: 'date', hint: HINT_END })}</div>`;
const habitsFeed = (items, cap = CAP_GOAL) => `<div style="display: flex; flex-direction: column;">${sectionHead('Habits that feed it', 'optional')}${items.map(([n, s, on], i) => check(n, s, on, i === items.length - 1)).join('')}<div style="padding-top: 8px;">${small(cap)}</div></div>`;

// ---------- goal detail parts ----------
const tagRow = (status, type) => `<div style="display: flex; gap: 8px; align-items: center;">${L.statusTag(status)}<span class="num" style="font-size: 12px; color: ${c('muted')};">${type}</span></div>`;
const detailHead = (status, type, name, rule, size = 32) => `<div style="display: flex; flex-direction: column; gap: 8px;">${tagRow(status, type)}${h1(name, size)}${small(rule)}</div>`;
const factRow = (pairs) => `<div class="num" style="display: grid; grid-template-columns: repeat(${pairs.length}, minmax(0, 1fr)); gap: 8px; font-size: 13px;">${pairs.map(([a, b]) => `<div style="display: flex; flex-direction: column; gap: 2px;"><span style="color: ${c('muted')};">${a}</span><b>${b}</b></div>`).join('')}</div>`;
const countBlock = (n, of, unit, pct, after = '', size = 56) => `<div style="display: flex; flex-direction: column; gap: 10px; padding: 14px 0; border-top: 2px solid ${c('ink')}; border-bottom: 1px solid ${c('rule')};"><div style="display: flex; align-items: baseline; gap: 8px;"><span class="num" style="font-size: ${size}px; font-weight: 800; letter-spacing: -0.04em; line-height: 0.9;">${n}</span><span class="num" style="font-size: ${size > 60 ? 20 : 18}px; font-weight: 600; color: ${c('muted')};">/ ${of} ${unit}</span></div>${bar(pct, { h: 8 })}${after}</div>`;
const moveRow = (d, w, n, last) => `<div class="num" style="display: grid; grid-template-columns: 84px minmax(0, 1fr) auto; gap: 8px; padding: 10px 0; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`} font-size: 14px;"><span style="color: ${c('muted')};">${d}</span><span>${w}</span><span style="font-weight: 700; white-space: nowrap;">+1 → ${n}</span></div>`;
const SQ = {
  hit: `background: ${c('ink')};`,
  open: `border: 1px solid ${c('muted')};`,
  nowhit: `background: ${c('signal')};`,
  now: `border: 2px solid ${c('signal')};`,
  ahead: `border: 1px dashed ${c('rule')};`,
};
const squares = (cells, lbl) => `<div role="img" aria-label="${lbl}" style="display: grid; grid-template-columns: repeat(10, 22px); gap: 6px;">${cells.map((k) => `<span style="width: 22px; height: 22px; box-sizing: border-box; ${SQ[k]}"></span>`).join('')}</div>`;
const legend = `<div class="num" style="display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 12px; color: ${c('muted')};">${[['hit', 'Counted'], ['open', 'Not counted'], ['now', 'This week'], ['ahead', 'Ahead']].map(([k, t]) => `<span style="display: inline-flex; align-items: center; gap: 6px;"><span style="width: 12px; height: 12px; box-sizing: border-box; ${SQ[k]}"></span>${t}</span>`).join('')}</div>`;
const SHIP_CELLS = ['hit', 'hit', 'open', 'hit', 'open', 'hit', 'open', 'hit', 'now', ...Array(11).fill('ahead')];
const btnRow = (a, b) => `<div style="display: flex; gap: 10px;">${a}${b || ''}</div>`;

// ---------- #41 goal editor ----------
const editorStates = {
  file: 'P1-GoalEditorStates.dc.html', title: 'Goal editor: editing, errors, dates, unit', w: 1200, h: 1760, row: 11,
  body: board('Goal editor states', 'Request #41. Same rules as the habit editor: validated on Save, the first invalid field gets focus, a failed save keeps everything typed. No Area until areas ship.', [
    slice('01', 'Editing a goal', `${topBar('Edit goal', { sync: null, back: 'P1-GoalDetail.dc.html' })}${L.field('Goal', 'Get fit by March', { id: 'ge1-name' })}${lockedType('Total', 'Each tick adds 1')}${L.field('Target', '48', { id: 'ge1-t', mono: true, hint: HINT_TOTAL })}${L.btnPrimary('Save changes', { ic: null })}`, 'Opened from “Edit goal”. Back leaves without saving. The type stays editable (the segmented control) until anything has counted; then it shows as this locked row. Primary “Save changes” returns to the goal page.'),
    slice('02', 'Errors on Save', `${L.fieldError('Goal', '', 'Give the goal a name, like “Get fit by March”.', { id: 'ge2-name' })}${L.fieldError('Target', '2.5', 'Enter a whole number from 1 to 1,000,000.', { id: 'ge2-t' })}${L.btnPrimary('Create goal', { ic: null })}`, 'Order and focus: Goal, Target, Starts, Ends; focus goes to the first invalid one. Over 200 characters: “Keep the name to 200 characters.” Empty, 0, decimals, letters and over 1,000,000 all use the Target message. Each error clears as its field is edited.'),
    slice('03', 'Dates', `${dates('', '')}<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;">${L.field('Starts', '2026-12-01', { id: 'ge3-s', type: 'date' })}${L.fieldError('Ends', '2026-11-01', 'The end can’t be before the start.', { id: 'ge3-e', type: 'date' })}</div><div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;">${L.fieldError('Starts', '0026-03-01', 'Enter a date from 2000 to 9999.', { id: 'ge3-s2', type: 'date' })}${L.fieldError('Ends', '28 / 02 / yyyy', 'Finish the date, or clear it.', { id: 'ge3-e2' })}</div>`, 'Native date inputs (<code>type="date"</code>, <code>min="2000-01-01"</code>, <code>max="9999-12-31"</code>): the browser shows its own format and picker; no placeholder of ours. A half-typed date (the browser’s <code>validity.badInput</code>, which it otherwise reports as empty) is a field error on Save, “Finish the date, or clear it.”, never a silent “no date”. A typed year outside 2000–9999 (a slip like 0026 or 12026) is “Enter a date from 2000 to 9999.”. Precedence: unfinished, then out of range, then the end before the start. Each is on Starts or Ends, never the save-failed banner; it wins over “The end can’t be before the start.”. Empty Starts: no start date, so it counts from when each habit is linked. Empty Ends: no end date. A start date ahead makes the goal Not started until that day.'),
    slice('04', 'Target and unit, by type', `${sub('Total')}${L.field('Target', '48', { id: 'ge4-t', mono: true, hint: HINT_TOTAL })}${L.field('Unit', 'workouts', { id: 'ge4-u', hint: HINT_UNIT })}${sub('Consistency')}${L.field('Target', '12', { id: 'ge4-t2', mono: true, hint: HINT_CONS })}`, 'Unit is optional and Total only: it names the count (“19 / 48 workouts”). Empty, the count reads “ticks”. Consistency has no Unit field: its count is always weeks. Unit is plain text up to 30 characters, lower case as typed.'),
    slice('05', 'Save failed', `${L.banner('alert', 'This goal wasn’t saved: this device is out of storage. Free up some space, then tap Save again.')}${L.btnPrimary('Create goal', { ic: null })}${L.banner('alert', 'This goal couldn’t be saved on this device. Tap Save to try again.')}${L.btnPrimary('Save changes', { ic: null })}`, 'Above the Primary, the control that retries. role="alert". Every field keeps its value. “Save” in the copy stays “Save” for both labels.'),
    slice('06', 'Habits that feed it, none yet', `<div style="display: flex; flex-direction: column;">${sectionHead('Habits that feed it', 'optional')}${plain('No habits yet.', 'Add one from Today, then link it here or from its editor.')}</div>`, 'Plain text between rules. No button: leaving the editor would lose the form.'),
    slice('', 'Rules', rules([
      'Field order: Goal · How habits count · Target · Unit (Total only) · Starts · Ends · Habits that feed it · Primary.',
      '<b>No Area field.</b> Areas arrive later (SKILL rule 8): leave it out of the editor and out of every meta line until they ship.',
      'New: top bar “New goal”, Primary “Create goal”. Editing: “Edit goal”, “Save changes”.',
      'Opened from a habit’s “+ New goal”, that habit starts checked under Habits that feed it.',
    ]), ''),
  ]),
};

const lapGoalEditor = {
  file: 'L1-GoalEditor.dc.html', title: 'New goal · laptop', w: 1280, h: 900, row: 11, expand: true,
  body: `<div style="display: flex; flex-wrap: wrap; flex-grow: 1; align-items: stretch;">
  ${L.sidebar('Goals', SIDE_P1)}
  <main style="flex: 999 1 560px; min-width: 0; padding: 32px 40px; display: flex; flex-direction: column; gap: 28px;">
    ${lapHead(backLink('Goals', 'L1-Goals.dc.html'), 'New goal')}
    <div style="display: flex; flex-wrap: wrap; gap: 40px; align-items: flex-start;">
      <div style="flex: 3 1 420px; min-width: 0; max-width: 560px; display: flex; flex-direction: column; gap: 20px;">
        ${L.field('Goal', 'Get fit by March', { id: 'lge-name' })}
        <div style="display: flex; flex-direction: column; gap: 10px;">${L.segmented(['Total', 'Consistency'], 0, { lbl: 'How habits count' })}${typeCells(0)}</div>
        <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;">${L.field('Target', '48', { id: 'lge-t', mono: true, hint: HINT_TOTAL })}${L.field('Unit', 'workouts', { id: 'lge-u', hint: HINT_UNIT })}</div>
        <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;">${L.field('Starts', '', { id: 'lge-s', type: 'date', hint: HINT_START })}${L.field('Ends', '2027-02-28', { id: 'lge-e', type: 'date', hint: HINT_END })}</div>
        ${L.btnPrimary('Create goal', { ic: null })}
      </div>
      <aside style="flex: 2 1 300px; min-width: 0;">${habitsFeed([['Workout', '3 times a week', true], ['Stretch, 10 min', 'Daily', false], ['Code for an hour', '4 times a week', false]])}</aside>
    </div>
  </main>
</div>`,
};

// ---------- #42 goal detail ----------
const shipDetail = {
  file: 'P1-GoalDetailConsistency.dc.html', title: 'Goal detail · consistency', w: 390, h: 1060, row: 11,
  body: phone(`
    ${topBar('Goals', { back: 'P1-Goals.dc.html' })}
    ${detailHead('In progress', 'Consistency', 'Ship GritHouse Phase 1', 'A week counts when Code for an hour hits its weekly target. Ends Sunday 28 February 2027.', 40)}
    ${countBlock('5', '12', 'weeks', 42, factRow([['To go', '7 weeks'], ['Weeks left', '12'], ['Spare weeks', '5']]), 72)}
    <div style="display: flex; flex-direction: column; gap: 10px;">${sectionHead('Weeks', 'since 12 Oct')}${squares(SHIP_CELLS, '5 of 12 weeks counted so far; this week not yet; 11 weeks ahead.')}${legend}</div>
    <div style="display: flex; flex-direction: column;">${sectionHead('Fed by')}${L.listRow('Code for an hour', { sub: '4 times a week · after dinner, at the desk', right: '3 of 4', href: 'P1-HabitEditor.dc.html', last: true })}</div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('What moved it', 'latest first')}
      ${moveRow('w/c 30 Nov', 'Code for an hour · 4 of 4', '5')}${moveRow('w/c 16 Nov', 'Code for an hour · 4 of 4 · logged Sat', '4')}${moveRow('w/c 2 Nov', 'Code for an hour · 4 of 4', '3')}${moveRow('w/c 26 Oct', 'Code for an hour · 4 of 4', '2', true)}
    </div>
    ${btnRow(L.btnSecondary('Edit goal', { href: 'P1-GoalEditor.dc.html', ic: 'pen' }), L.btnSecondary('Mark achieved', { ic: 'check' }))}
    <div>${L.btnText('Drop this goal')}</div>
  `, { nav: 'Goals' }),
};

const detailStates = {
  file: 'P1-GoalDetailStates.dc.html', title: 'Goal detail: every status and date case', w: 1200, h: 3880, row: 11,
  body: board('Goal detail states', 'Request #42. One page, every status. Nothing reads as a miss: no red, no “behind”, no countdown to failure. Reaching the target never changes the status by itself.', [
    slice('01', 'Not started · start date ahead', `${detailHead('Not started', 'Total', 'Learn basic Twi', 'Each tick adds 1. Starts Monday 4 January 2027.')}${countBlock('0', '30', 'sessions', 0, factRow([['Starts in', '4 weeks'], ['Lasts', '12 weeks'], ['Pace needed', '2.5 a week']]))}${plain('Nothing counts before Mon 4 Jan.', 'Ticks of its habits start counting that day.')}${L.btnSecondary('Edit goal', { ic: 'pen' })}<div>${L.btnText('Drop this goal')}</div>`, 'No chart and no “What moved it” until the start. No “Mark achieved” on a Not started goal. Without an end date the facts are “Starts in” and “Target”.'),
    slice('02', 'Not started · nothing counted yet', `${detailHead('Not started', 'Total', 'Get fit by March', 'Each tick adds 1. Ends Sunday 28 February 2027.')}${countBlock('0', '48', 'workouts', 0, factRow([['To go', '48'], ['Weeks left', '12'], ['Pace needed', '4 a week']]))}<div style="display: flex; flex-direction: column;">${sectionHead('What moved it')}${plain('Nothing has moved it yet.', 'Each tick of Workout adds 1.')}</div>`, 'Started, but no tick has counted. The chart is left out until the first count. Consistency: “A week counts once Code for an hour hits 4 of 4.”'),
    slice('03', 'No habits feed it', `<div style="display: flex; flex-direction: column;">${sectionHead('Fed by')}${plain('No habits feed this yet.', 'Link one and its ticks start counting from today.')}<div style="padding-top: 6px;">${L.btnText('Link a habit', { href: 'P1-LinkStates.dc.html' })}</div></div>`, '“Link a habit” opens the Link habits sheet (P1-LinkStates, slice 06). “What moved it” is left out while nothing feeds the goal.'),
    slice('04', 'Target reached, not yet achieved', `${countBlock('48', '48', 'workouts', 100, L.banner('check', 'You’ve reached your target of 48 workouts.', { action: 'Mark achieved' }))}${countBlock('52', '48', 'workouts', 100, L.banner('check', 'You’ve reached your target of 48 workouts.', { action: 'Mark achieved' }))}${btnRow(L.btnSecondary('Edit goal', { ic: 'pen' }))}<div>${L.btnText('Drop this goal')}</div>`, 'Replaces the three facts. Plain ink banner, not signal. One sentence at and past the target: it names the target and its unit (“ticks” with no unit, “weeks” for Consistency); the live count is the big number above it. The banner’s “Mark achieved” is the only one: while it shows, the actions row drops its own and keeps Edit goal and Drop this goal (laptop pane the same). The status stays In progress until the user marks it; Today shows only the full goal line.'),
    slice('05', 'Achieved', `${detailHead('Achieved', 'Total', 'Get fit by March', 'Achieved Sunday 6 December 2026, at 48 of 48.')}${countBlock('48', '48', 'workouts', 100)}${L.btnSecondary('Reopen goal', { ic: 'repeat' })}`, 'Counting stopped on the day it was achieved. No facts, no Edit, no Drop. Fed by and What moved it stay, up to that day. Its habits stop showing it on Today. Reopen puts it back under Active and it counts again.'),
    slice('06', 'Dropped', `${detailHead('Dropped', 'Consistency', 'Read 5 nights a week', 'Dropped Thursday 3 December 2026, at 3 of 8 weeks.')}${countBlock('3', '8', 'weeks', 38)}${L.btnSecondary('Reopen goal', { ic: 'repeat' })}<div>${L.btnText('Delete goal')}</div>`, 'Same as Achieved, plus “Delete goal” (request #46). No “gave up” wording anywhere: it was the user’s call.'),
    slice('07', 'End date passed', `${detailHead('In progress', 'Total', 'Get fit by March', 'Ended Sunday 28 February 2027.')}${countBlock('42', '48', 'workouts', 88, factRow([['To go', '6'], ['Ended', 'Sun 28 Feb']]))}${L.banner('calendar', 'The end date has passed. Mark it achieved or drop it, or move the end date in Edit goal.')}`, 'Ticks after the end date don’t count. The banner has no action: the three buttons below it do the job. Phrased as a choice, never as a miss.'),
    slice('08', 'No end date', `${detailHead('In progress', 'Total', 'Read 50 books', 'Each tick adds 1. No end date.')}${countBlock('19', '50', 'books', 38, factRow([['To go', '31'], ['Running', '9 weeks'], ['Average', '2.1 a week']]))}${detailHead('In progress', 'Consistency', 'Sleep before 11', 'A week counts when Lights out by 11 hits its weekly target. No end date.')}${countBlock('5', '8', 'weeks', 62, factRow([['To go', '3 weeks'], ['Running', '9 weeks'], ['Counted', '5 of 9 weeks']]))}`, 'Without an end, Weeks left and Pace needed become Running (weeks since the start, or since the first link) and Average (Total) or Counted (Consistency). The per-week chart has no dashed line.'),
    slice('09', 'Last week before the end', `${countBlock('44', '48', 'workouts', 92, factRow([['To go', '4'], ['Weeks left', 'This week'], ['Pace needed', '4 this week']]))}${countBlock('9', '12', 'weeks', 75, factRow([['To go', '3 weeks'], ['Weeks left', '2'], ['Spare weeks', 'None']]))}`, 'Under a week left: “This week”. Consistency facts are To go · Weeks left · Spare weeks (weeks left − to go). When it can’t be reached any more, Spare weeks reads “None” and nothing else changes.'),
    slice('10', 'Achieved or dropped, no habits', `${detailHead('Dropped', 'Total', 'Learn basic Twi', 'Dropped Thursday 3 December 2026, at 0 of 30 sessions.')}${countBlock('0', '30', 'sessions', 0)}${L.btnSecondary('Reopen goal', { ic: 'repeat' })}<div style="display: flex; flex-direction: column;">${sectionHead('Fed by')}${plain('No habits fed this.', 'Reopen the goal to link one.')}</div><div style="display: flex; flex-direction: column;">${sectionHead('What moved it')}${plain('Nothing moved it.', 'It was dropped before anything counted.')}</div>`, 'No link: a closed goal counts nothing, and Reopen goal is the way back (then “Link a habit” appears). Achieved reads the same, with “It was achieved before anything counted.”'),
    slice('11', 'A week cut short', `<div class="num" style="display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); font-size: 13px;">${['Habit · what cuts the week', 'That week asks for'].map((h) => `<span style="${LABEL} padding: 6px 0; border-bottom: 2px solid ${c('ink')};">${h}</span>`).join('')}${[['Daily · linked Wed', '5 (Wed–Sun)'], ['Mon, Wed, Fri · linked Thu', '1 (Fri)'], ['5 times a week · linked Thu', '4 (4 days left)'], ['3 times a week · linked Thu', '3'], ['3 times a week · linked Sun', '1 (1 day left)'], ['Mon, Wed · linked Thu', 'Can’t count: no due day left'], ['Daily · goal ends Wed', '3 (Mon–Wed)'], ['Wed, Fri · goal ends Tue', 'Can’t count: no due day before the end']].map(([a, b]) => `<span style="padding: 8px 8px 8px 0; border-bottom: 1px solid ${c('rule')};">${a}</span><span style="padding: 8px 0; border-bottom: 1px solid ${c('rule')}; font-weight: 600;">${b}</span>`).join('')}</div><div style="display: flex; flex-direction: column;">${sectionHead('Fed by')}${L.listRow('Read 20 pages', { sub: '5 times a week · in bed, before lights out', right: '4 of 4 · from Thu' })}${L.listRow('Gym', { sub: 'Mon, Wed · after work', right: 'Counts from next week' })}${L.listRow('Swim', { sub: 'Wed, Fri · before work', right: 'No due day before it ends', last: true })}</div><div style="display: flex; flex-direction: column;">${sectionHead('What moved it')}${moveRow('w/c 30 Nov', 'Read 20 pages · 4 of 4 · from Thu', '1', true)}</div>${toast2('Read 20 pages done', '+1 → Read 5 nights a week · 1/8 wks')}`, 'A week the link, the start date or the end date cuts short asks only for the days inside it: the due days in that part of the week, or for “times a week”, the target but never more than the days left. A part-week with no due day can’t count: its Fed by row reads “Counts from next week”, as the toast does, never “0 of 0”; in the goal’s last week (cut by its end date) there is no next week, so it reads “No due day before it ends”. On the goal page, Fed by and What moved it show the goal’s figure for that week with “from Thu” / “to Wed”; Today and the habit keep the habit’s full week (“4 of 5”). The cap is never pro-rated: linked on a Sunday, one tick counts that week, as it would for a daily habit, because it did all the goal could see. The habit’s own week (5) isn’t hit, so the toast title stays “&lt;Habit&gt; done”; the goal’s week counts all the same, and its square on the Weeks grid fills like any other.'),
    slice('12', 'End before start', `${detailHead('Not started', 'Total', 'Get fit by March', 'Each tick adds 1. Starts Monday 1 March 2027. Ends Sunday 28 February 2027.')}${countBlock('0', '48', 'workouts', 0, L.banner('calendar', 'This goal ends before it starts, so nothing counts towards it. Fix the dates to start counting.', { action: 'Edit goal' }))}<div>${L.btnText('Drop this goal')}</div><div style="display: flex; flex-direction: column;">${sectionHead('Fed by')}${plain('No habits feed this yet.', 'Link one now; its ticks count once the dates are fixed.')}<div style="padding-top: 6px;">${L.btnText('Link a habit', { href: 'P1-LinkStates.dc.html' })}</div></div><div style="display: flex; flex-direction: column;">${sectionHead('Fed by', 'with habits')}${L.listRow('Workout', { sub: '4 times a week · after work', right: 'Not counting', last: true })}</div>`, 'Two devices can each keep an edit that together put the end before the start. The banner replaces the facts (no “Starts in”, “Lasts” or “Pace needed”) and its “Edit goal” opens the editor, which shows “The end can’t be before the start.” on Ends at once. The actions row drops its own Edit goal while the banner shows, as with Mark achieved. Fed by: with no habits, “No habits feed this yet.” / “Link one now; its ticks count once the dates are fixed.” and “Link a habit” stays; a linked habit’s row reads “Not counting” in place of its week figure. List meta and Today follow the stored dates; nothing counts until it’s fixed.'),
    slice('', 'Rules', rules([
      'Rule sentence: Total “Each tick adds 1.”, with or without a unit (a typed unit is never singularised); Consistency “A week counts when &lt;Habit&gt; hits its weekly target.”, “&lt;Habit&gt; or &lt;Habit&gt;” for two, “any habit that feeds it” for three or more. Then the dates: “Starts …”, “Ends …”, “Ended …”, “No end date.”',
      'Total chart: ticks per week from every habit that feeds it, with a dashed line at the pace needed (section head “pace 2.4 a week”). Consistency: the Weeks grid (P1-GoalDetailConsistency).',
      'Achieving or dropping never cuts a week short: the closing week counts only if its target (full, or cut short by the link, start or end) was already met by that day. Only the link, the start date and the end date cut weeks (#52).',
      'Area is left out of the tag row until areas ship.',
      'Unit text: the goal’s Unit, else “ticks”; Consistency always “weeks”.',
    ]), ''),
  ]),
};

const goalActions = {
  file: 'P1-GoalActions.dc.html', title: 'Goal: achieve, drop, reopen, long lists, not found', w: 1200, h: 1340, row: 11,
  body: board('Goal actions', 'Request #42. Mark achieved, Drop and Reopen act at once and stay on the goal page; the first two offer Undo. They are reversible, so there is no confirmation sheet.', [
    slice('01', 'Mark achieved', `${toast2('Get fit by March achieved', 'Find it under Achieved')}`, 'The page redraws as Achieved (P1-GoalDetailStates 05) under the toast. Focus moves to the H1. Undo puts it back as it was.'),
    slice('02', 'Drop this goal', `${toast2('Learn basic Twi dropped', 'Find it under Dropped')}`, 'The page redraws as Dropped. Its habits stop showing it on Today straight away; a habit left with no active goal shows the unlinked chip.'),
    slice('03', 'Reopen goal', `${toast2('Get fit by March reopened', 'Back under Active', false)}`, 'No Undo: Drop or Mark achieved is right there. It becomes In progress, or Not started if nothing has counted or its start is ahead.'),
    slice('04', 'Action failed', `${L.banner('alert', 'This goal couldn’t be marked achieved on this device. Tap Mark achieved to try again.')}${btnRow(L.btnSecondary('Edit goal', { ic: 'pen' }), L.btnSecondary('Mark achieved', { ic: 'check' }))}${L.banner('alert', 'This goal wasn’t dropped: this device is out of storage. Free up some space, then try again.')}<div>${L.btnText('Drop this goal')}</div>`, 'Above the control that retries, like every failure. Reopen: “This goal couldn’t be reopened on this device. Tap Reopen goal to try again.”'),
    slice('05', 'Undo failed', `${L.toastError('Get fit by March is still achieved', 'That change wasn’t saved on this device. Tap Reopen goal to try again.')}${L.toastError('Learn basic Twi is still dropped', 'This device is out of storage. Free up some space, then tap Reopen goal.')}`, 'The goal page is still open and Reopen goal is on it, so it is the retry and the toast has no action link.'),
    slice('06', 'Long “What moved it”', `<div style="display: flex; flex-direction: column;">${sectionHead('What moved it', 'latest first')}${moveRow('Sun 6 Dec', 'Workout', '19')}${moveRow('Thu 3 Dec', 'Workout · logged Fri', '18')}${moveRow('Tue 1 Dec', 'Workout', '17', true)}<div style="padding-top: 6px;">${L.btnText('Show 10 more')}</div></div>`, 'The 10 latest moves, then “Show 10 more” (adds 10; disappears when all are shown). It lists what counts now: an untick removes its row, a back-dated tick slots in by its day with “logged Fri”.'),
    slice('07', 'Goal not found', `${topBar('Goals', { back: 'P1-Goals.dc.html' })}${icon('flag', 32, 2)}${h2('This goal isn’t here.')}${p('It may have been deleted, or it belongs to another account. Deleted goals stay in Recently deleted for 30 days.', 'font-size: 14px;')}${L.btnPrimary('Go to Goals', { href: 'P1-Goals.dc.html', ic: null })}<div style="display: flex; justify-content: center;">${L.btnText('Recently deleted', { href: 'P1-Deleted.dc.html' })}</div>`, 'For an old link, a purged goal or another account’s id: never reveal which. Bottom nav stays (Goals current). Page title “Goal not found · GritHouse”.'),
    slice('', 'Rules', rules([
      'Toasts: “&lt;Goal&gt; achieved” / “Find it under Achieved” + Undo · “&lt;Goal&gt; dropped” / “Find it under Dropped” + Undo · “&lt;Goal&gt; reopened” / “Back under Active”.',
      'Laptop: the same actions in the right pane; the pane keeps showing the goal after it moves filter (L1-GoalDropped).',
      'Celebration for achieving (XP, level) arrives with the game layer; until then the toast is all.',
    ]), ''),
  ]),
};

// ---------- #43 goals list ----------
const block = (g, { status, meta, fed, pct, big, sm }) => `<div style="display: flex; flex-direction: column; gap: 10px; padding: 16px 0; border-bottom: 1px solid ${c('rule')};">
  <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px;"><span style="font-size: 18px; font-weight: 700; letter-spacing: -0.01em; line-height: 1.2;">${g}</span>${L.statusTag(status)}</div>
  <span class="num" style="font-size: 12px; color: ${c('muted')};">${meta}</span>
  <div style="display: flex; align-items: baseline; gap: 6px;"><span class="num" style="font-size: 32px; font-weight: 800; letter-spacing: -0.03em; line-height: 1;">${big}</span><span class="num" style="font-size: 14px; color: ${c('muted')};">${sm}</span></div>
  ${bar(pct, { h: 4 })}
  ${fed ? `<span style="font-size: 13px; color: ${c('ink2')};">Fed by ${fed}</span>` : `<span style="font-size: 13px; color: ${c('muted')};">No habits fed this</span>`}
</div>`;
const filt = (a, b, d, sel) => L.segmented([`Active · ${a}`, `Achieved · ${b}`, `Dropped · ${d}`], sel, { compact: true });
const listStates = {
  file: 'P1-GoalsListStates.dc.html', title: 'Goals list: empty filters, achieved, dropped, meta', w: 1200, h: 1340, row: 11,
  body: board('Goals list states', 'Request #43. A filter with nothing in it says so in one line, between rules. Counts are derived; the unit is the goal’s own, else “ticks”, and weeks for Consistency.', [
    slice('01', 'Achieved, empty', `${filt(4, 0, 1, 1)}${plain('Nothing achieved yet.', 'Goals you mark achieved stay here.')}`, 'No action. The filter keeps its count, 0 included.'),
    slice('02', 'Dropped, empty', `${filt(4, 1, 0, 2)}${plain('Nothing dropped.', 'Goals you drop stay here, and you can reopen them.')}`, 'No action.'),
    slice('03', 'Active, empty, others exist', `${filt(0, 1, 1, 0)}${plain('No active goals.', 'Start one with +, or reopen one from Achieved or Dropped.')}`, 'The + in the header is the action. With no goals at all, P1-GoalsEmpty replaces the list and the filter.'),
    slice('04', 'Achieved block', block('Get fit by March', { status: 'Achieved', meta: 'Total · achieved 6 Dec 2026', fed: 'Workout', pct: 100, big: '48', sm: '/ 48 workouts' }), 'Achieved tag (signal), the count when it was achieved, an ink bar, Fed by. Newest achieved first.'),
    slice('05', 'Dropped block', block('Read 5 nights a week', { status: 'Dropped', meta: 'Consistency · dropped 3 Dec 2026', fed: 'Read 20 pages', pct: 38, big: '3', sm: '/ 8 weeks' }), 'Dashed Dropped tag, the count when dropped. Newest dropped first.'),
    slice('06', 'Meta line', `<div class="num" style="display: flex; flex-direction: column; gap: 8px; font-size: 12px; color: ${c('muted')};">${['Total · ends 28 Feb 2027', 'Consistency · ends 28 Feb 2027', 'Total · starts 4 Jan 2027', 'Total · no end date', 'Total · ended 28 Feb 2027', 'Total · achieved 6 Dec 2026', 'Consistency · dropped 3 Dec 2026'].map((t) => `<span style="padding-bottom: 8px; border-bottom: 1px solid ${c('rule')};">${t}</span>`).join('')}</div>`, 'Type, then one date: achieved or dropped date if closed; else “starts” while the start is ahead; else “ends”/“ended”; else “no end date”. No weekly figure (that belongs to the habits) and no area.'),
    slice('07', 'Count and unit', `<div class="num" style="display: flex; flex-direction: column; gap: 10px;">${[['19', '/ 48 workouts', 'Total with Unit “workouts”'], ['19', '/ 48 ticks', 'Total, no unit'], ['5', '/ 12 weeks', 'Consistency'], ['0', '/ 1 tick', 'Target 1: “tick”, “week”'], ['0', '/ 1 workouts', 'A typed unit stays as typed']].map(([b, s, n]) => `<div style="display: flex; flex-direction: column; gap: 2px;"><div style="display: flex; align-items: baseline; gap: 6px;"><span style="font-size: 32px; font-weight: 800; letter-spacing: -0.03em; line-height: 1;">${b}</span><span style="font-size: 14px; color: ${c('muted')};">${s}</span></div><span style="font-size: 12px; color: ${c('muted')};">${n}</span></div>`).join('')}</div>`, 'Several habits feeding one goal don’t change the unit. “tick” and “week” agree with the number they follow: “/ 1 tick”, “1 of 1 week”, “1/1 wk”, “To go 1 week”. A unit the user typed is shown exactly as typed, at 1 too: never singularised. Goal lines on Today stay short: “19/48”, “5/12 wks”.'),
    slice('08', 'Closed, no habits', block('Learn basic Twi', { status: 'Dropped', meta: 'Total · dropped 3 Dec 2026', fed: null, pct: 0, big: '0', sm: '/ 30 sessions' }), 'Achieved or dropped with nothing linked: “No habits fed this”, muted, no link. An active goal keeps “No habits feed this yet · Link a habit”.'),
    slice('', 'Rules', rules([
      'Order: Active by end date, soonest first, goals without an end last, then by name. Achieved and Dropped: newest first.',
      'Active holds Not started and In progress. Reopening moves a goal back under Active.',
      'Laptop with no goals: L1-GoalsEmpty. A filter with nothing in it: the list column shows the line above and the right pane is left out.',
    ]), ''),
  ]),
};

const lapGoalsEmpty = {
  file: 'L1-GoalsEmpty.dc.html', title: 'Goals · empty, laptop', w: 1280, h: 800, row: 11, expand: true,
  body: `<div style="display: flex; flex-wrap: wrap; flex-grow: 1; align-items: stretch;">
  ${L.sidebar('Goals', SIDE_P1)}
  <main style="flex: 999 1 560px; min-width: 0; padding: 32px 40px; display: flex; flex-direction: column; gap: 24px;">
    ${lapHead('', 'Goals')}
    <div style="max-width: 560px; display: flex; flex-direction: column; gap: 16px;">
      ${label('No goals yet', `color: ${c('muted')};`)}
      ${h2('A goal gives your habits somewhere to go.')}
      ${p('Pick something with a finish line, like “Exercise 48 times by the end of February”. Link habits to it and every tick moves it.')}
      <div>${L.btnPrimary('Create a goal', { href: 'L1-GoalEditor.dc.html', ic: 'plus', full: false })}</div>
    </div>
  </main>
</div>`,
};

const lapGoalDropped = {
  file: 'L1-GoalDropped.dc.html', title: 'Goals · after dropping, laptop', w: 1280, h: 960, row: 11, expand: true,
  body: `<div style="display: flex; flex-wrap: wrap; flex-grow: 1; align-items: stretch; position: relative;">
  ${L.sidebar('Goals', SIDE_P1)}
  <main style="flex: 999 1 560px; min-width: 0; padding: 32px 40px; display: flex; flex-wrap: wrap; gap: 40px; align-content: flex-start;">
    <div style="flex: 1 1 320px; min-width: 0; max-width: 400px; display: flex; flex-direction: column; gap: 16px;">
      <div style="display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid ${c('ink')}; padding-bottom: 12px;">${h1('Goals', 48)}${L.btnPrimary('New goal', { full: false, ic: 'plus', href: 'L1-GoalEditor.dc.html' })}</div>
      ${filt(3, 1, 2, 0)}
      ${[['Get fit by March', '19 / 48', 40], ['Ship GritHouse Phase 1', '5 / 12 wks', 42], ['Learn basic Twi', 'Not started', 0]].map(([n, v, pct]) => `<a href="#" style="display: flex; flex-direction: column; gap: 8px; padding: 14px; text-decoration: none; color: ${c('ink')}; border-bottom: 1px solid ${c('rule')};"><div style="display: flex; justify-content: space-between; gap: 8px;"><span style="font-size: 16px; font-weight: 700;">${n}</span><span class="num" style="font-size: 13px; font-weight: 600;">${v}</span></div>${bar(pct, { h: 3 })}</a>`).join('')}
    </div>
    <div style="flex: 2 1 420px; min-width: 0; display: flex; flex-direction: column; gap: 20px;">
      <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 16px;"><div style="display: flex; flex-direction: column; gap: 8px; min-width: 0;">${tagRow('Dropped', 'Consistency · dropped 6 Dec 2026')}${h1('Read 5 nights a week', 44)}</div>${L.helpBtnSimple()}</div>
      <div style="display: flex; gap: 8px; flex-wrap: wrap;">${L.btnSecondary('Reopen goal', { full: false, ic: 'repeat' })}${L.btnText('Delete goal', { extra: 'padding: 0 8px;' })}</div>
      ${small('Dropped Sunday 6 December 2026, at 3 of 8 weeks.')}
      <div style="display: flex; align-items: baseline; gap: 10px;"><span class="num" style="font-size: 96px; font-weight: 800; letter-spacing: -0.05em; line-height: 0.85;">3</span><span class="num" style="font-size: 24px; font-weight: 600; color: ${c('muted')};">/ 8 weeks</span></div>
      ${bar(38, { h: 8 })}
      <div style="display: flex; flex-direction: column; max-width: 520px;">${sectionHead('Fed by')}${L.listRow('Read 20 pages', { sub: '5 times a week · in bed, before lights out', right: '4 of 5', last: true })}</div>
    </div>
    <div style="position: absolute; bottom: 16px; left: calc(min(260px, max(200px, 20%)) + 40px); width: min(480px, 60%);">${toast2('Read 5 nights a week dropped', 'Find it under Dropped')}</div>
  </main>
</div>`,
};

// ---------- #44 tick toasts with goals ----------
const tickStates = {
  file: 'P1-TickGoalStates.dc.html', title: 'Tick toast: several goals, no count, target reached', w: 1200, h: 1240, row: 12,
  body: board('Tick toasts with goals', 'Request #44. The toast still says one thing: what this tick moved. The title says the biggest event, the line says where it went.', [
    slice('01', 'Habit feeds two goals', `${L.habitRow(rowOf(HABITS[0], { done: true, week: '3 of 3 this week', goal: Object.assign({}, GOALS.fit, { cur: 20, hot: true }), last: true }))}${toast2('Weekly target hit', '+1 → Get fit by March · 20/48 · and 1 more')}`, 'The line names the goal linked first, then “and N more”. Today’s row shows that same goal’s line; every goal is on the habit’s editor and each goal’s page. Every goal that moved counts; only the shown bar turns signal.'),
    slice('02', 'Tick that counts for no goal', `${toast2('Read 20 pages done', '4 of 5 this week')}`, 'Linked, but the day is outside every linked goal (before the link, before a start, after an end): the line is the week’s count, like before goals shipped. No bar moves. Unlinked habits keep “Not counting towards a goal yet”.'),
    slice('03', 'Tick that reaches the target', `${L.habitRow(rowOf(HABITS[0], { done: true, week: '3 of 3 this week', goal: Object.assign({}, GOALS.fit, { cur: 48, hot: true }), last: true }))}${toast2('Target reached', '+1 → Get fit by March · 48/48')}`, 'Consistency: “Target reached” / “Code for an hour → Ship GritHouse Phase 1 · 12/12 wks”. Same 4 s hold. Today shows nothing else; the goal page offers Mark achieved.'),
    slice('04', 'Back-dated tick that moves a goal', `${toast2('Workout done for Thursday', '+1 → Get fit by March · 20/48')}`, 'Past-day mode adds “ for &lt;Weekday&gt;” to “&lt;Habit&gt; done” (as the not-saved toast does). “Weekly target hit” and “Target reached” stay as they are: the week and the goal are what changed.'),
    slice('05', 'Consistency week already counted', `${toast2('Weekly target hit', 'Ship GritHouse Phase 1 · this week already counts · 6/12 wks')}`, 'Another habit already hit this week, so the goal doesn’t move: the line says so, with no “+1” and no arrow. The goal bar stays ink.'),
    slice('06', 'Total goal and weekly target in one tick', `${toast2('Weekly target hit', '+1 → Get fit by March · 20/48')}`, 'The title takes the bigger event; the line is the goal’s.'),
    slice('07', 'Consistency week, not counted yet', `${toast2('Gym done', '1 of 2 this week → Gym weeks')}${toast2('Weekly target hit', '1 of 3 this week → Train')}${toast2('Gym done', 'Counts from next week → Gym weeks')}`, 'The line is the goal’s view of the week: ticks it counts (made while linked, inside its dates) against that week’s target, cut short as in #52 (“1 of 2”: linked Thu, Mon/Thu/Sat). The title still follows the habit’s own week: in the second, the habit hit 3 of 3 but two ticks came before the link, so the goal sees 1 of 3. With no due day left in a cut-short week: “Counts from next week”; in the goal’s last week, cut by its end date: “No due day before it ends → &lt;Goal&gt;”.'),
    slice('', 'Rules', rules([
      '<b>Names</b>: the toast uses the goal’s and habit’s names exactly as stored, the same as the row; the line wraps between words, never shortened.',
      '<b>Title</b>, first match: goal target reached → “Target reached”; habit’s weekly target hit → “Weekly target hit”; else “&lt;Habit&gt; done” (“… done for Thursday” in past-day mode).',
      '<b>Line</b>, for the first-linked goal that counts the day: Total “+1 → &lt;Goal&gt; · n/N”; Consistency week counted now “&lt;Habit&gt; → &lt;Goal&gt; · n/N wks”; not hit yet “k of t this week → &lt;Goal&gt;”, the goal’s view (ticks it counts, that week’s target, cut short as in #52), or “Counts from next week → &lt;Goal&gt;” when that week can’t count (“No due day before it ends → &lt;Goal&gt;” in its last week); already counted “&lt;Goal&gt; · this week already counts · n/N wks”. No counting goal: “k of t this week”. Unlinked: “Not counting towards a goal yet”. Add “ · and N more” when more goals moved.',
      'No XP chip until the game layer ships.',
    ]), ''),
  ]),
};

// ---------- #45 linking ----------
const linkStates = {
  file: 'P1-LinkStates.dc.html', title: 'Linking: errors, nothing to link, counts from today', w: 1200, h: 1500, row: 12,
  body: board('Linking states', 'Request #45. Only active goals (Not started, In progress) are offered and shown. A link counts from the day it’s made; unlinking stops it from that day and keeps what it counted.', [
    slice('01', 'Link save failed', `<div role="group" aria-label="Goals" style="display: flex; flex-direction: column;">${check('Get fit by March', 'Total · 19/48', true)}${check('Ship GritHouse Phase 1', 'Consistency · 5/12 wks', false, true)}</div>${small(CAP_SHEET)}${L.banner('alert', 'This link couldn’t be saved on this device. Tap Link 1 goal to try again.')}${L.btnPrimary('Link 1 goal', { ic: 'link' })}`, 'Inside the sheet, above the Primary; the sheet stays open with the ticks kept. Storage full: “This link wasn’t saved: this device is out of storage. Free up some space, then try again.” Two or more: “These links …”.'),
    slice('02', 'No goal to link', `${h2('Link “Stretch, 10 min”')}${plain('No goals yet.', 'Make one and this habit will count towards it from today.')}${L.btnPrimary('New goal', { ic: 'plus', href: 'P1-GoalEditor.dc.html' })}<div style="display: flex; justify-content: flex-end;">${L.btnText('Not now')}</div>`, 'Every goal achieved or dropped counts as none. “New goal” opens the editor with this habit already checked. In the habit editor’s “Counts towards”: the same two lines, then “+ New goal”.'),
    slice('03', 'Nothing picked', `<div role="group" aria-label="Goals" aria-describedby="lk-err" style="display: flex; flex-direction: column;">${check('Get fit by March', 'Total · 19/48', false)}${check('Ship GritHouse Phase 1', 'Consistency · 5/12 wks', false, true)}</div>${errLine('lk-err', 'Pick a goal to link, or tap Not now.')}${L.btnPrimary('Link goals', { ic: 'link' })}`, 'With nothing picked the Primary reads “Link goals”; tapping it shows the error under the list. One picked: “Link 1 goal”; more: “Link 2 goals”.'),
    slice('04', 'Counts from today', `${sub('Link sheet')}${small(CAP_SHEET)}${sub('Habit editor · Counts towards')}${small(CAP_HABIT)}${sub('Goal editor · Habits that feed it')}${small(CAP_GOAL)}`, 'One caption under each checklist, always shown (not only on change). On a new habit or goal the editor captions still apply: everything starts today.'),
    slice('05', 'Habit linked only to a closed goal', `<div style="display: flex; flex-direction: column;">${sectionHead('Counts towards', 'optional')}${check('Get fit by March', 'Total · 19/48', false)}${check('Ship GritHouse Phase 1', 'Consistency · 5/12 wks', false, true)}</div>${small('Also linked to Learn basic Twi, which is dropped. It counts again if you reopen the goal.')}${L.unlinkedChip()}`, 'The editor lists active goals only, then this muted line per closed goal (“… which is achieved.”). On Today the habit shows the unlinked chip, because nothing active counts it.'),
    slice('06', 'Link habits, from a goal', `${h2('Link habits to “Get fit by March”')}<div role="group" aria-label="Habits" style="display: flex; flex-direction: column;">${check('Workout', '3 times a week', true)}${check('Stretch, 10 min', 'Daily', false)}${check('Code for an hour', '4 times a week', false, true)}</div>${small(CAP_SHEET)}${L.btnPrimary('Link 1 habit', { ic: 'link' })}<div style="display: flex; justify-content: flex-end;">${L.btnText('Not now')}</div>`, 'Opened by “Link a habit” on a goal page. Active habits only; already-linked habits start checked. Same errors and labels as the goal sheet, with “habit(s)”. Laptop: the right panel (L1-LinkGoal).'),
    slice('', 'Rules', rules([
      'Checklists offer active goals only. Achieved and dropped goals never show as a goal line on a habit.',
      'Unticking an already-linked goal (or habit) and saving closes that link from today. Nothing is deleted.',
      'Toast after linking from the sheet: none; the row’s chip turns into its goal line at once.',
    ]), ''),
  ]),
};

const lapLink = {
  file: 'L1-LinkGoal.dc.html', title: 'Link to goal · laptop panel', w: 1280, h: 800, row: 12, expand: true,
  body: `<div style="display: flex; flex-wrap: wrap; flex-grow: 1; align-items: stretch; position: relative;">
  ${L.sidebar('Today', SIDE_P1)}
  <main aria-hidden="true" style="flex: 999 1 560px; min-width: 0; padding: 32px 40px;">
    <div style="display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid ${c('ink')}; padding-bottom: 12px;"><div style="display: flex; flex-direction: column; gap: 4px;">${label('Sunday 6 December', `color: ${c('muted')};`)}${h1('Today', 56)}</div></div>
    <div style="max-width: 640px; padding-top: 20px;">${L.habitRow(rowOf(HABITS[4], { last: true }))}</div>
  </main>
  <div aria-hidden="true" style="position: absolute; inset: 0; background: ${c('scrim')};"></div>
  <aside role="dialog" aria-modal="true" aria-label="Link “Stretch, 10 min”" style="position: absolute; top: 0; right: 0; bottom: 0; width: min(400px, 100%); box-sizing: border-box; background: ${c('paper')}; border-left: 2px solid ${c('ink')}; padding: 24px 28px; display: flex; flex-direction: column; gap: 16px; overflow-y: auto;">
    <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid ${c('ink')}; padding-bottom: 10px;">${h2('Link “Stretch, 10 min”')}<button aria-label="Close" style="width: 44px; height: 44px; margin-right: -10px; border: 0; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center;">${icon('x', 22, 2)}</button></div>
    ${p('Pick the goals this habit should move. Each tick will show its effect.', 'font-size: 14px;')}
    <div role="group" aria-label="Goals" style="display: flex; flex-direction: column;">${check('Get fit by March', 'Total · 19/48', true)}${check('Sleep before 11', 'Consistency · 2/8 wks', false)}${check('Ship GritHouse Phase 1', 'Consistency · 5/12 wks', false, true)}</div>
    ${small(CAP_SHEET)}
    ${L.btnPrimary('Link 1 goal', { ic: 'link' })}
    <div style="display: flex; justify-content: space-between;">${L.btnText('+ New goal', { href: 'L1-GoalEditor.dc.html' })}${L.btnText('Not now')}</div>
  </aside>
</div>`,
};

// ---------- #46 delete goal ----------
const delRow = (n, s, r, last) => `<div style="display: flex; align-items: center; gap: 12px; padding: 12px 0; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`}"><div style="flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px;"><span style="font-size: 15px; font-weight: 600;">${n}</span><span class="num" style="font-size: 12px; color: ${c('muted')};">${s} · ${r}</span></div>${L.btnSecondary('Restore', { full: false, ic: 'restore', extra: 'min-height: 44px;' })}</div>`;
const deleteStates = {
  file: 'P1-GoalDeleteStates.dc.html', title: 'Deleting a goal, goals in Recently deleted', w: 1200, h: 1180, row: 12,
  body: board('Deleting a goal', 'Request #46. Like habits: two deliberate steps (drop, then delete), restorable for 30 days. A goal comes back with its links; its habits never lose a tick.', [
    slice('01', 'Where “Delete goal” lives', `${countBlock('3', '8', 'weeks', 38)}${L.btnSecondary('Reopen goal', { ic: 'repeat' })}<div>${L.btnText('Delete goal')}</div>`, 'Only on a dropped goal’s page, under Reopen goal (laptop: in the pane’s header, after Reopen goal). An active or achieved goal is dropped first.'),
    slice('02', 'Deleted', `${toast2('Read 5 nights a week deleted', 'Restore it from Recently deleted within 30 days')}`, 'Immediate, no confirmation. Phone returns to Goals on the Dropped filter. Laptop opens the goal that takes its place in the filter (L1-GoalDeleted), or shows the empty line with no pane when none is left (L1-GoalDeletedLast). Undo restores it in place. Its habits drop its goal line at once.'),
    slice('03', 'Recently deleted with goals', `<div style="display: flex; flex-direction: column;">${delRow('Read 5 nights a week', 'Goal · deleted Sun 6 Dec', '30 days left')}${delRow('Meditate, 5 min', 'Habit · deleted Thu 3 Dec', '27 days left', true)}</div>${small('Restoring brings it back exactly as it was, with its history and links.')}`, 'One list, newest deletion first, habits and goals mixed. This footnote replaces the habit-only one as soon as goals ship, whatever the list holds.'),
    slice('04', 'Restored', `${toast2('Read 5 nights a week restored', 'Back in Goals, dropped', false)}`, 'It returns exactly as it was: dropped, with its links. A goal deleted while active would say “Back in Goals”. No Undo.'),
    slice('05', 'Delete failed', `${L.banner('alert', 'This goal couldn’t be deleted on this device. Tap Delete goal to try again.')}<div>${L.btnText('Delete goal')}</div>`, 'Above “Delete goal”. Storage full: “This goal wasn’t deleted: this device is out of storage. Free up some space, then try again.”'),
    slice('06', 'Undo, restore and purge', `${L.toastError('Read 5 nights a week is still deleted', 'That change wasn’t saved on this device.', { action: 'Recently deleted', href: 'P1-Deleted.dc.html' })}${L.toastError('Read 5 nights a week can’t be restored', 'Its 30 days ran out, so it’s gone for good.')}`, 'Exactly the habit versions with the goal’s name: Undo failed carries “Recently deleted”; Restore failed has no action (“Tap Restore to try again.”); purged has no action.'),
    slice('', 'Rules', rules([
      'A deleted goal keeps its links; they come back on restore. Its habits keep every tick and simply stop showing it.',
      'A habit left with no active goal shows the unlinked chip on Today.',
      'Days left count down to the purge, as for habits (#40).',
    ]), ''),
  ]),
};

// ---------- #48 laptop pane after a delete ----------
const lapRow = ([n, v, pct, on, focus]) => `<a href="#" ${on ? 'aria-current="true"' : ''} style="display: flex; flex-direction: column; gap: 8px; padding: 14px; text-decoration: none; color: ${on ? c('inv') : c('ink')}; background: ${on ? c('ink') : 'transparent'}; border-bottom: 1px solid ${c('rule')}; ${focus ? `outline: 3px solid ${c('ink')}; outline-offset: 3px;` : ''}"><div style="display: flex; justify-content: space-between; gap: 8px;"><span style="font-size: 16px; font-weight: 700;">${n}</span><span class="num" style="font-size: 13px; font-weight: 600;">${v}</span></div>${bar(pct, { h: 3, color: on ? c('inv') : c('ink'), track: on ? c('muted') : c('track') })}</a>`;
const lapListCol = (filter, inner) => `<div style="flex: 1 1 320px; min-width: 0; max-width: 400px; display: flex; flex-direction: column; gap: 16px;">
      <div style="display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid ${c('ink')}; padding-bottom: 12px;">${h1('Goals', 48)}${L.btnPrimary('New goal', { full: false, ic: 'plus', href: 'L1-GoalEditor.dc.html' })}</div>
      ${filter}
      ${inner}
    </div>`;
const delToast = `<div style="position: absolute; bottom: 16px; left: calc(min(260px, max(200px, 20%)) + 40px); width: min(480px, 60%);">${toast2('Read 5 nights a week deleted', 'Restore it from Recently deleted within 30 days')}</div>`;
const lapGoalDeleted = {
  file: 'L1-GoalDeleted.dc.html', title: 'Goals · after deleting, laptop', w: 1280, h: 960, row: 12, expand: true,
  body: `<div style="display: flex; flex-wrap: wrap; flex-grow: 1; align-items: stretch; position: relative;">
  ${L.sidebar('Goals', SIDE_P1)}
  <main style="flex: 999 1 560px; min-width: 0; padding: 32px 40px; display: flex; flex-wrap: wrap; gap: 40px; align-content: flex-start;">
    ${lapListCol(filt(3, 1, 1, 2), lapRow(['Run a 10k', '12 / 30 runs', 40, true, true]))}
    <div style="flex: 2 1 420px; min-width: 0; display: flex; flex-direction: column; gap: 20px;">
      <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 16px;"><div style="display: flex; flex-direction: column; gap: 8px; min-width: 0;">${tagRow('Dropped', 'Total · dropped 20 Nov 2026')}${h1('Run a 10k', 44)}</div>${L.helpBtnSimple()}</div>
      <div style="display: flex; gap: 8px; flex-wrap: wrap;">${L.btnSecondary('Reopen goal', { full: false, ic: 'repeat' })}${L.btnText('Delete goal', { extra: 'padding: 0 8px;' })}</div>
      ${small('Dropped Friday 20 November 2026, at 12 of 30 runs.')}
      <div style="display: flex; align-items: baseline; gap: 10px;"><span class="num" style="font-size: 96px; font-weight: 800; letter-spacing: -0.05em; line-height: 0.85;">12</span><span class="num" style="font-size: 24px; font-weight: 600; color: ${c('muted')};">/ 30 runs</span></div>
      ${bar(40, { h: 8 })}
      <div style="display: flex; flex-direction: column; max-width: 520px;">${sectionHead('Fed by')}${L.listRow('Run', { sub: '3 times a week · after work', right: '1 of 3', last: true })}</div>
    </div>
    ${delToast}
  </main>
</div>`,
};
const lapGoalDeletedLast = {
  file: 'L1-GoalDeletedLast.dc.html', title: 'Goals · after deleting the last dropped goal, laptop', w: 1280, h: 800, row: 12, expand: true,
  body: `<div style="display: flex; flex-wrap: wrap; flex-grow: 1; align-items: stretch; position: relative;">
  ${L.sidebar('Goals', SIDE_P1)}
  <main style="flex: 999 1 560px; min-width: 0; padding: 32px 40px; display: flex; flex-wrap: wrap; gap: 40px; align-content: flex-start;">
    ${lapListCol(filt(3, 1, 0, 2).replace('aria-pressed="true" style="', `aria-pressed="true" style="outline: 3px solid ${c('ink')}; outline-offset: 3px; position: relative; `), plain('Nothing dropped.', 'Goals you drop stay here, and you can reopen them.'))}
    <div style="flex: 2 1 420px; min-width: 0; display: flex; justify-content: flex-end; align-items: flex-start;">${L.helpBtnSimple()}</div>
    ${delToast}
  </main>
</div>`,
};

// ---------- #49 segmented controls at large text ----------
const grid2s = (cells) => `<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 40px; align-items: start;">${cells.join('')}</div>`;
const frame200 = (inner, cap = '320 px wide · 200% text') => `<div style="display: flex; flex-direction: column; gap: 6px;"><span class="num" style="font-size: 12px; color: ${c('muted')};">${cap}</span><div style="width: 320px; box-sizing: border-box; border: 1px dashed ${c('muted')}; padding: 16px 20px; display: flex; flex-direction: column; gap: 12px;">${inner}</div></div>`;
const segStack = (opts, sel, { lbl = '', compact = false, fs = 28 } = {}) => `<div style="display: flex; flex-direction: column; gap: 8px;">${lbl ? `<span style="font-size: ${fs - 2}px; font-weight: 600; line-height: 1.25;">${lbl}</span>` : ''}<div role="group" ${lbl ? `aria-label="${lbl}"` : ''} style="display: flex; flex-direction: column;">${opts.map((o, i) => `<button aria-pressed="${i === sel}" style="min-height: ${compact ? 40 : 44}px; box-sizing: border-box; border: 2px solid ${c('ink')}; ${i ? 'margin-top: -2px;' : ''} background: ${i === sel ? c('ink') : 'transparent'}; color: ${i === sel ? c('inv') : c('ink')}; font-size: ${fs}px; font-weight: 600; line-height: 1.25; padding: 6px 16px; text-align: left;">${o}</button>`).join('')}</div></div>`;
const cardChoice = `<div style="display: flex; flex-direction: column; gap: 8px;"><span style="font-size: 26px; font-weight: 600; line-height: 1.25;">How habits count</span><div role="group" aria-label="How habits count" style="display: flex; flex-direction: column;">${[['Total', 'Each tick adds 1. “Exercise 48 times by end of Feb.”', true], ['Consistency', 'Each week a habit hits its target counts 1. “4 sessions a week for 12 weeks.”', false]].map(([t, d, on], i) => `<button aria-pressed="${on}" style="box-sizing: border-box; min-height: 44px; border: 2px solid ${c('ink')}; ${i ? 'margin-top: -2px;' : ''} background: ${on ? c('ink') : 'transparent'}; color: ${on ? c('inv') : c('ink')}; padding: 10px 14px; text-align: left; display: flex; flex-direction: column; gap: 4px;"><b style="font-size: 28px; line-height: 1.2;">${t}</b><span style="font-size: 24px; line-height: 1.35; ${on ? '' : `color: ${c('ink2')};`}">${d}</span></button>`).join('')}</div></div>`;
const moodStack = (sel) => `<div style="display: flex; flex-direction: column; gap: 8px;"><span style="font-size: 24px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; line-height: 1.25;">How’s today?</span><div role="group" aria-label="Mood" style="display: flex; flex-direction: column;">${['Rough', 'Low', 'Okay', 'Good', 'Great'].map((m, i) => `<button aria-pressed="${i === sel}" style="min-height: 56px; box-sizing: border-box; border: 2px solid ${c('ink')}; ${i ? 'margin-top: -2px;' : ''} background: ${i === sel ? c('ink') : 'transparent'}; color: ${i === sel ? c('inv') : c('ink')}; display: flex; align-items: baseline; gap: 14px; padding: 8px 16px; text-align: left;"><span class="num" style="font-size: 34px; font-weight: 800; line-height: 1.1; min-width: 0.75em;">${i + 1}</span><span style="font-size: 28px; font-weight: 600; line-height: 1.25;">${m}</span></button>`).join('')}</div></div>`;
const SEG_T = [['Goals filter', '3', '21.25em', 'Row', 'Stacked'], ['How often', '3', '21.25em', 'Row', 'Stacked'], ['Goal type', '2', '16em', 'Row', 'Row'], ['Energy', '5', '20.5em', 'Row', 'Stacked'], ['Game', '3', '12.25em', 'Row', 'Row'], ['Mood scale', '5', '14.5em', 'Row', 'Row']];
const segTable = `<div class="num" style="display: grid; grid-template-columns: minmax(0, 1.4fr) repeat(4, minmax(0, 1fr)); font-size: 13px;">${['Control', 'Options', 'Stacks below', '390 · 100%', '320 · 100%'].map((h) => `<span style="${LABEL} padding: 6px 0; border-bottom: 2px solid ${c('ink')};">${h}</span>`).join('')}${SEG_T.map((r) => r.map((t, i) => `<span style="padding: 8px 0; border-bottom: 1px solid ${c('rule')}; ${i === 0 ? 'font-weight: 600;' : ''}">${t}</span>`).join('')).join('')}</div>`;
const segReflow = {
  file: 'P1-SegmentedReflow.dc.html', title: 'Segmented controls at 200% text', w: 1200, h: 2240, row: 13,
  body: `<div style="padding: 48px 56px; display: flex; flex-direction: column; gap: 32px;">
  ${wideHead('Segmented controls at large text', 'Requests #49, #76. Equal columns while every label fits on one line in its column. When they no longer fit, the control stacks: one full-width button per row, same borders, same selected fill. Never two rows, never a split word.')}
  ${grid2s([
    slice('01', 'Goals filter', frame200(`${segStack(['Active · 4', 'Achieved · 1', 'Dropped · 1'], 0, { compact: true })}`), 'Stacked, the filter sits under the H1 and above the list, like the row version. Counts stay with their label; a label too long for the full width wraps between words, and the button grows.'),
    slice('02', 'Goal type and its explanation', frame200(cardChoice), 'Below 16em the segmented row is left out and the two explanation cards become the control: each card is a button (<code>aria-pressed</code>) in the “How habits count” group, full width, Total first, the selected one in ink. One choice, shown once; “Consistency” is never split.'),
    slice('03', 'How often', frame200(`${segStack(['Daily', 'Times a week', 'Set days'], 1, { lbl: 'How often' })}`), 'The controls under it (times stepper, day toggles) keep their own rules; the day toggles already stack below 21em.'),
    slice('04', 'Energy', frame200(`${segStack(['Drained', 'Low', 'Steady', 'Good', 'High'], 2, { lbl: 'Energy (optional)' })}`), 'Five rows. Controls with five or more options use 4px side padding instead of 8px, so Energy fits a 390px phone in one row. Still optional: tapping the selected one clears it, as in the row version.'),
    slice('05', 'Where each one stacks', `${segTable}`, 'Measured with the system font: per column, the widest label at 100% (counts at “99”) plus its side padding twice plus 4px of border; times the options; rounded up to a quarter em, plus a quarter em for other system fonts. A new segmented control gets its own number the same way; if the no-split test fails on another platform’s wider fonts, raise that control’s number to the smallest that passes (goal type: 16em, from Linux fonts). A phone’s content box is 350px at 390 (21.875em) and 280px at 320 (17.5em). At 200% text every control here stacks on any phone (a 390px phone has 11.2em).'),
    slice('06', 'Mood scale', frame200(moodStack(3)), 'Stacked below 14.5em (“Rough” is 33.5px at 100%, plus 4px each side as for any five-option control, plus 4px of border, times five, rounded up, plus a quarter em): one full-width button per row, 1 Rough at the top to 5 Great at the bottom, the same order as left to right. Number and word on one line, left-aligned: number 17/800, word 14/600 (both scale with text), 14px apart. Min height 56px. The energy button, when shown, sits under the title (P1-MoodStates). Selected = ink fill; tapping it clears, as in the row.'),
    slice('', 'Rules', rules([
      '<b>Stacked.</b> One button per row, full width, 2px ink borders shared (each button after the first moves up 2px), label left-aligned with 16px padding. Selected = ink fill and <code>aria-pressed="true"</code>, as in the row. Min height 44px (40 compact); it grows with the text.',
      '<b>When.</b> An em container query on the control’s group, so it follows text size, not the screen: stack below the control’s number in the table. Labels are never shortened, and the counts never drop.',
      'Keyboard and screen readers are unchanged: the same buttons in the same order, Tab moves through them.',
      'Only text grows. Borders, padding and the 44px targets keep their px size. Never clip or ellipsise; no <code>word-break</code>, no hyphenation.',
    ]), ''),
  ])}
</div>`,
};

// ---------- #60 goal screens at large text ----------
const frameAt = (cap, w, inner) => `<div style="display: flex; flex-direction: column; gap: 6px;"><span class="num" style="font-size: 12px; color: ${c('muted')};">${cap}</span><div style="width: ${w}px; box-sizing: border-box; border: 1px dashed ${c('muted')}; padding: 16px 20px; display: flex; flex-direction: column; gap: 12px;">${inner}</div></div>`;
const bigTag = (t) => `<span style="align-self: flex-start; border: 1px solid ${c('ink')}; padding: 2px 8px; font-size: 22px; font-weight: 700; line-height: 1.3;">${t}</span>`;
const bigCard = `<div style="display: flex; flex-direction: column; gap: 10px; padding-bottom: 16px; border-bottom: 1px solid ${c('rule')};"><div style="display: flex; flex-direction: column; gap: 8px;"><span style="font-size: 36px; font-weight: 700; line-height: 1.15;">Ship GritHouse Phase 1</span>${bigTag('In progress')}</div><span class="num" style="font-size: 24px; color: ${c('muted')}; line-height: 1.3;">Consistency · ends 28 Feb 2027</span><div style="display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px;"><span class="num" style="font-size: 64px; font-weight: 800; line-height: 1;">5</span><span class="num" style="font-size: 28px; color: ${c('muted')};">/ 12 weeks</span></div>${bar(42, { h: 4 })}<span style="font-size: 26px; color: ${c('ink2')}; line-height: 1.3;">Fed by Code for an hour</span></div>`;
const bigField = (lbl, val, hint) => `<div style="display: flex; flex-direction: column; gap: 6px;"><span style="font-size: 26px; font-weight: 600;">${lbl}</span><div class="num" style="min-height: 48px; box-sizing: border-box; border: 2px solid ${c('ink')}; padding: 6px 12px; font-size: 30px; line-height: 1.3;">${val}</div><span style="font-size: 24px; color: ${c('muted')}; line-height: 1.35;">${hint}</span></div>`;
const bigFed = (n, sub, fig, last) => `<div style="display: flex; flex-direction: column; gap: 4px; padding: 12px 0; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`}"><span style="font-size: 30px; font-weight: 600; line-height: 1.2;">${n}</span><span style="font-size: 24px; color: ${c('muted')}; line-height: 1.3;">${sub}</span><span class="num" style="font-size: 26px; font-weight: 600; line-height: 1.3;">${fig}</span></div>`;
const axis = (labels, fs) => `<div style="display: flex; flex-direction: column; gap: 6px;"><div aria-hidden="true" style="height: 56px; display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 6px; align-items: end; border-bottom: 2px solid ${c('ink')};">${[2, 3, 1, 3, 2, 3, 3, 2].map((v, i) => `<div style="height: ${v * 14}px; background: ${i === 7 ? c('signal') : c('ink')};"></div>`).join('')}</div><div class="num" style="display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 6px; font-size: ${fs}px; color: ${c('muted')}; text-align: center; line-height: 1.2;">${labels.map((t, i) => `<span style="${i === 0 ? 'text-align: left;' : i === labels.length - 1 ? 'text-align: right; direction: rtl;' : ''}">${t}</span>`).join('')}</div></div>`;
const RF_T = [['Goal type control + explanation', 'The two cards become the buttons; the segmented row goes', '16em'], ['Goals list card: status tag', 'Moves under the name', 'When name and tag no longer fit side by side'], ['Editor pairs (Target + Unit, Starts + Ends)', 'Stack, in that order', 'A column under 7em'], ['Fed by figure', 'Moves under the habit', '17em; 20em for “Not counting”, “Counts from next week”, “No due day before it ends”'], ['Per-week chart labels', 'Drop the label before “This”', 'Chart under 19em'], ['', 'First and last only', 'Chart under 12em']];
const rfTable = `<div class="num" style="display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr) minmax(0, 1.2fr); font-size: 13px;">${['Element', 'Change', 'Below'].map((h) => `<span style="${LABEL} padding: 6px 8px 6px 0; border-bottom: 2px solid ${c('ink')};">${h}</span>`).join('')}${RF_T.map((r) => r.map((t, i) => `<span style="padding: 8px 8px 8px 0; border-bottom: 1px solid ${c('rule')}; line-height: 1.35; ${i === 0 ? 'font-weight: 600;' : ''}">${t}</span>`).join('')).join('')}</div>`;
const goalReflow = {
  file: 'P1-GoalReflow.dc.html', title: 'Goal screens at large text', w: 1200, h: 2700, row: 13,
  body: `<div style="padding: 48px 56px; display: flex; flex-direction: column; gap: 32px;">
  ${wideHead('Goal screens at large text', 'Request #60. Checked at 320 · 200%, 360 · 150% and 412 · 100%, with Linux fonts too. Nothing splits inside a word; pieces that no longer fit side by side move under each other, in reading order.')}
  ${grid2s([
    slice('01', 'Goals list card', frameAt('320 px wide · 200% text', 320, bigCard), 'The status tag moves under the name, left-aligned, at its own width. The count and its unit wrap between them if they must.'),
    slice('02', 'Goal editor', frameAt('320 px wide · 200% text', 320, `${cardChoice}${bigField('Target', '48', 'Ticks in total, from the habits that feed it.')}${bigField('Unit', 'workouts', 'What one tick is, like “workouts”. Empty: “ticks”.')}${bigField('Starts', 'dd / mm / yyyy', 'Optional. Empty: it counts from now.')}`), 'Below 16em the two explanation cards carry the type choice on their own, as buttons; the segmented row is left out (P1-SegmentedReflow 02). Target + Unit and Starts + Ends stack, each with its own hint and error, once a column would be under 7em; Ends follows Starts.'),
    slice('03', 'Fed by', frameAt('320 px wide · 200% text', 320, `${bigFed('Read 20 pages', '5 times a week · in bed', '4 of 4 · from Thu')}${bigFed('Gym', 'Mon, Wed · after work', 'Counts from next week', true)}`), 'The figure moves under the habit name and its sub line, left-aligned, below 17em; the long figures move below 20em. The row stays one link, 44px or taller.'),
    slice('04', 'Per-week chart labels', `${frameAt('412 px · 100% text (chart 22em)', 372, axis(['12 Oct', '', '26 Oct', '', '9 Nov', '', '23 Nov', 'This'], 11))}${frameAt('320 px · 100% text, or 360 px · 150% (chart 18em, 13em)', 320, axis(['12 Oct', '', '26 Oct', '', '9 Nov', '', '', 'This'], 16))}${frameAt('320 px · 200% text (chart 9em)', 320, axis(['12 Oct', '', '', '', '', '', '', 'This'], 22))}`, 'Labels sit under every other week, plus “This”. The first label aligns to the chart’s left edge and “This” to its right edge, at every size; a single word wider than its column spills inward over the empty column beside it, never out past the chart. Middle labels stay centred on their bars. Under 19em the label before “This” goes, so the two never touch (at 320 · 100% the chart is about 18em, and “30 Nov” would sit 2px from “This”); under 12em only the first and “This” stay. A label too wide for its bar’s column wraps at its space (“23” over “Nov”) at every size, on the laptop pane too, so no label ever crosses the chart’s edge or a neighbouring label. The rule follows the chart’s own width, on the laptop pane too. The bars and the chart’s accessible name keep every week.'),
    slice('05', 'Where each one moves', rfTable, 'All em container queries on the element itself, like the rest of the reflow rules (P1-ReflowStates, P1-SegmentedReflow).'),
    slice('', 'Rules', rules([
      'Confirmed as built (#60). Nothing is hidden except chart labels; every number and word stays.',
      'Pieces move under each other in reading order: name, then tag; habit, then figure; Starts, then Ends.',
      'Only text grows. Bars, borders and the 44px targets keep their px size.',
      'Never clip or ellipsise; no <code>word-break</code>, no hyphenation. The e2e no-split test (320 · 200%, 360 · 150%, 412 · 100%) is the check; chart labels also stay 8px or more apart, and the number rises to the smallest that passes.',
    ]), ''),
  ])}
</div>`,
};

// ---------- #61 bottom nav at large text ----------
const NAVS = { p1: [['Today', 'home'], ['Goals', 'flag'], ['Results', 'chart'], ['Settings', 'gear']], p2: [['Today', 'home'], ['Goals', 'flag'], ['Tasks', 'list'], ['Journal', 'pen'], ['More', 'more']] };
const bigNav = (items, active, fs, cols) => `<nav aria-label="Main" style="display: grid; grid-template-columns: repeat(${cols}, minmax(0, 1fr)); border-top: 2px solid ${c('ink')}; background: ${c('paper')};">${items.map(([t, ic], i) => { const on = t === active; return `<a href="#" ${on ? 'aria-current="page"' : ''} style="display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; min-height: 60px; padding: 6px 0; font-size: ${fs}px; line-height: 1.2; font-weight: ${on ? 700 : 500}; text-decoration: none; color: ${on ? c('ink') : c('muted')}; ${on ? `box-shadow: inset 0 3px 0 ${c('ink')};` : ''} ${i >= cols ? `border-top: 1px solid ${c('rule')};` : ''}">${icon(ic, 20, on ? 2.4 : 2)}${t}</a>`; }).join('')}</nav>`;
const navFrame = (cap, w, nav) => `<div style="display: flex; flex-direction: column; gap: 6px;"><span class="num" style="font-size: 12px; color: ${c('muted')};">${cap}</span><div style="width: ${w}px; box-sizing: border-box; border: 1px dashed ${c('muted')}; display: flex; flex-direction: column;"><div style="height: 90px; display: flex; align-items: center; justify-content: center; font-size: 12px; color: ${c('muted')};">screen</div>${nav}</div></div>`;
const NAV_T = [['Today · Goals · Results · Settings', '4', '14em', 'One row', 'One row', 'Two rows'], ['Today · Goals · Tasks · Journal · More (Phase 2)', '5', '17em', 'One row', 'Two rows', 'Two rows']];
const navTable = `<div class="num" style="display: grid; grid-template-columns: minmax(0, 1.6fr) repeat(5, minmax(0, 1fr)); font-size: 13px;">${['Nav', 'Tabs', 'Two rows below', '390 · 100%', '360 · 150%', '320 · 200%'].map((h) => `<span style="${LABEL} padding: 6px 8px 6px 0; border-bottom: 2px solid ${c('ink')};">${h}</span>`).join('')}${NAV_T.map((r) => r.map((t, i) => `<span style="padding: 8px 8px 8px 0; border-bottom: 1px solid ${c('rule')}; line-height: 1.35; ${i === 0 ? 'font-weight: 600;' : ''}">${t}</span>`).join('')).join('')}</div>`;
const navReflow = {
  file: 'P1-NavReflow.dc.html', title: 'Bottom nav at large text', w: 1200, h: 1240, row: 13,
  body: `<div style="padding: 48px 56px; display: flex; flex-direction: column; gap: 32px;">
  ${wideHead('Bottom nav at large text', 'Request #61. Labels stay full size and always visible: the people who set 200% text are the ones who need them. When a label no longer has room in its column, the nav takes two rows.')}
  ${grid2s([
    slice('01', 'Four tabs · 320 px, 200% text', navFrame('320 px wide · 200% text (10em)', 320, bigNav(NAVS.p1, 'Goals', 22, 2)), 'Two rows of two, in the same order: Today, Goals / Results, Settings. Each cell keeps its icon over its label, 60px or taller; a 1px rule between the rows, the 2px ink rule above. The current tab keeps its 3px ink bar on its own top edge.'),
    slice('02', 'Four tabs · 360 px, 150% text', navFrame('360 px wide · 150% text (15em)', 360, bigNav(NAVS.p1, 'Goals', 16.5, 4)), 'Still one row: every label has 8px or more on each side. The row grows taller with the text; icons stay 20px.'),
    slice('03', 'Five tabs, Phase 2 · 320 px, 200% text', navFrame('320 px wide · 200% text', 320, bigNav(NAVS.p2, 'Today', 22, 3)), 'Three columns: Today, Goals, Tasks / Journal, More, with the last cell empty. Same order as the one-row nav, read left to right, top to bottom.'),
    slice('04', 'Where it wraps', navTable, 'An em container query on the nav. Starting numbers: 14em for four tabs, 17em for five. The check is an e2e test at 320 · 200%, 360 · 150%, 412 · 100% and 320 · 100%, Linux fonts too: every label at least 8px from its neighbours and the screen edge. If it fails, raise the number to the smallest that passes.'),
    slice('', 'Rules', rules([
      'Never hide the labels, shrink them or swap them for icons only, and never scroll the nav sideways.',
      'Two rows: <code>ceil(tabs / 2)</code> columns, the same tab order, every cell a 44px+ target; content and toasts sit above the taller nav (toasts stay 16px above it).',
      'Only text grows. Icons, the 3px current bar and the rules keep their px size. A label never breaks inside a word.',
    ]), ''),
  ])}
</div>`,
};


// ---------- #65 a screen that can't load ----------
const LOAD = {
  offline: ['This screen isn’t on this device yet.', 'GritHouse saves each screen for offline use after it first downloads, and this one hasn’t yet. Connect to the internet, then try again.'],
  other: ['This screen couldn’t load.', 'Something went wrong while downloading it. Try again in a moment.'],
};
const SHEET_LOAD = {
  offline: ['This isn’t on this device yet.', 'Connect to the internet, then try again.'],
  other: ['This couldn’t load.', 'Something went wrong while downloading it. Try again in a moment.'],
};
const wordmark = (size = 17) => `<div style="display: flex; align-items: center; min-height: 48px; border-bottom: 2px solid ${c('ink')};"><span style="font-size: ${size}px; font-weight: 800; letter-spacing: -0.02em;">GritHouse</span></div>`;
const loadBody = (kind, signedIn, { full = true, hs = 28 } = {}) => `${icon('alert', 32, 2)}${h1(LOAD[kind][0], hs, 'letter-spacing: -0.02em;')}${p(LOAD[kind][1], 'font-size: 14px;')}
  <div style="display: flex; flex-direction: ${full ? 'column' : 'row'}; gap: 10px; flex-wrap: wrap;">${L.btnPrimary('Try again', { ic: null, full })}${signedIn ? L.btnSecondary('Go to Today', { href: 'P1-Today.dc.html', full }) : ''}</div>
  ${signedIn ? small('Nothing you’ve logged is affected.') : ''}`;
const loadScreen = (kind, signedIn) => `${wordmark()}<div tabindex="-1" style="display: flex; flex-direction: column; gap: 14px;">${loadBody(kind, signedIn)}</div>`;
const loadSheet = (title, kind, behind, { msg = null, actions = null } = {}) => `<div style="position: relative; display: flex; flex-direction: column; min-height: 300px; background: ${c('scrim')}; margin: -16px; padding-top: 60px;">
  <div aria-hidden="true" style="position: absolute; top: 12px; left: 16px; right: 16px; opacity: 0.5;">${behind}</div>
  <div role="dialog" aria-modal="true" aria-label="${title}" style="position: relative; margin-top: auto; background: ${c('paper')}; border-top: 2px solid ${c('ink')}; padding: 8px 16px 20px; display: flex; flex-direction: column; gap: 14px;">
    <div style="display: flex; justify-content: center; padding-top: 2px;"><span style="width: 40px; height: 4px; background: ${c('rule')};"></span></div>
    <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">${h2(title)}<button aria-label="Close" style="width: 44px; height: 44px; margin-right: -10px; flex: none; border: 0; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center;">${icon('x', 22, 2)}</button></div>
    <div role="alert" style="display: flex; gap: 10px; align-items: flex-start;">${icon('alert', 22, 2, 'flex: none; margin-top: 1px;')}<div style="display: flex; flex-direction: column; gap: 4px;"><span style="font-size: 15px; font-weight: 700; line-height: 1.35;">${(msg || SHEET_LOAD[kind])[0]}</span><span style="font-size: 14px; color: ${c('ink2')}; line-height: 1.4;">${(msg || SHEET_LOAD[kind])[1]}</span></div></div>
    ${actions ?? L.btnPrimary('Try again', { ic: null })}
  </div>
</div>`;
const busyTry = `<button aria-busy="true" style="min-height: 52px; width: 100%; box-sizing: border-box; background: ${c('ink')}; color: ${c('inv')}; border: 2px solid ${c('ink')}; display: flex; align-items: center; justify-content: space-between; padding: 0 18px; font-size: 15px; font-weight: 700;"><span>Trying again…</span>${icon('sync', 18, 2.5)}</button>`;
const reloadActs = `${L.btnPrimary('Reload page', { ic: null })}${L.btnSecondary('Close')}`;
const formBehind = (name) => `<div style="display: flex; flex-direction: column; gap: 6px;"><span style="font-size: 13px; font-weight: 600;">Name</span><span style="min-height: 40px; border: 2px solid ${c('ink')}; padding: 0 10px; display: flex; align-items: center; font-size: 15px;">${name}</span></div>`;
const STILL = 'This still couldn’t load.';
const loadStates = {
  file: 'P1-ScreenLoadStates.dc.html', title: 'A screen that can’t load', w: 1200, h: 1900, row: 14,
  body: board('Screen can’t load', 'Requests #65–#67. Screens that download on first open. After the one silent reload has failed too, say the screen couldn’t load, never that data is lost, and offer Try again.', [
    slice('01', 'Full screen · offline · signed in', loadScreen('offline', true), 'Shown for a full screen (Settings, Goals, Results, Habits, an editor, Recently deleted) when navigator.onLine is false at the failure. It replaces the whole page: wordmark row only, no nav, no sidebar, no sync pill, no Help (Help downloads separately and may be what failed). Same layout whether or not the app frame loaded.'),
    slice('02', 'Full screen · other failure · signed in', loadScreen('other', true), 'Every failure while online uses this copy: a missing file, a server error, a timeout.'),
    slice('03', 'Sign in or Check your email · offline · signed out', loadScreen('offline', false), 'Signed out there is no Today to go to and nothing logged to reassure about: Try again only, no line under it. The other-failure copy is the same as 02 without them.'),
    slice('04', 'Help sheet · offline', loadSheet('Help · Settings', 'offline', `${wordmark(15)}`), 'A sheet that can’t load opens anyway, with its own title and close button, and shows this in place of its content. Esc, the scrim and × close it as usual. Nothing behind it reloads.'),
    slice('05', 'Link sheet · other failure', loadSheet('Link “Stretch, 10 min”', 'other', `${wordmark(15)}`), 'Same on the link sheet and on laptop, where the Help and link panels on the right show the same block under their title.'),
    slice('06', 'Sheet · Try again, retrying', loadSheet('Link “Stretch, 10 min”', 'other', formBehind('Stretch, 10 min'), { actions: busyTry }), 'Try again fetches the sheet’s code again in place (a fresh request for the same file). The page and the form behind are untouched. The message stays while it tries; the button is busy and keeps focus.'),
    slice('07', 'Sheet · failed again, unsaved typing behind', loadSheet('Help · New habit', 'other', formBehind('Evening walk'), { msg: [STILL, 'Reloading the page usually fixes it, but what you’ve typed on this screen will be cleared.'], actions: reloadActs }), 'Online and the second try failed too (usually an old tab asking for a file a newer version replaced). Only now is reloading offered, and the line says the typing behind will go. Close keeps the form, so the user can save first and reload later.'),
    slice('08', 'Sheet · failed again, nothing unsaved', loadSheet('Help · Settings', 'other', wordmark(15), { msg: [STILL, 'Reloading the page usually fixes it.'], actions: reloadActs }), '“Unsaved” means the screen behind holds input that differs from what’s stored: a new or edited habit or goal, or an email typed on Sign in. Anything else uses this shorter line.'),
    slice('', 'Rules', rules([
      'Order: the import fails → one silent reload → if it fails again, this state. Offline (navigator.onLine false at the failure) skips the reload and shows the offline state at once: a reload can’t fetch the file and may leave the app. Never DataError: that copy is about stored data.',
      'Offline copy when navigator.onLine is false at the failure; the other copy for everything else.',
      'Full screen: Try again reloads the page at the same address. Sheet: Try again retries the sheet’s code in place and never reloads; it opens the sheet’s content if it works.',
      'Sheet, second failure while online: the 07 or 08 message with Reload page and Close. Offline, every try keeps the offline message and Try again, since a reload can’t help without a connection.',
      'Go to Today goes to / (Today is in the main download, so it opens). It shows only when signed in.',
      'Full screen: the heading is the page’s h1, takes focus when it appears, and the tab title is “Couldn’t load · GritHouse”. Sheet: the message is role="alert" and focus goes to the Primary button (Try again, or Reload page after a second failure).',
      'Phone buttons are full width and stack; on laptop they sit side by side at content width (L1-ScreenLoad).',
    ]), ''),
  ]),
};
const lapScreenLoad = {
  file: 'L1-ScreenLoad.dc.html', title: 'A screen that can’t load · laptop', w: 1280, h: 800, row: 14, expand: true,
  body: `<header style="display: flex; align-items: center; min-height: 64px; padding: 0 40px; border-bottom: 2px solid ${c('ink')};"><span style="font-size: 20px; font-weight: 800; letter-spacing: -0.02em;">GritHouse</span></header>
  <main tabindex="-1" style="flex-grow: 1; padding: 64px 40px; display: flex; flex-direction: column; gap: 16px; max-width: 560px;">${loadBody('offline', true, { full: false, hs: 40 })}</main>`,
};

module.exports = [editorStates, lapGoalEditor, shipDetail, detailStates, goalActions, listStates, lapGoalsEmpty, lapGoalDropped, tickStates, linkStates, lapLink, deleteStates, lapGoalDeleted, lapGoalDeletedLast, segReflow, goalReflow, navReflow, loadStates, lapScreenLoad];
