// Answers to design requests #165–#170 (M11 quantity habits, Amount, Run and Mixed goals). Rows 15–17 of the Phase 2 page.
const L = require('./lib.js');
const { HC } = require('./data.js');
const GE = require('./goal-editor-parts.js');
const { c, icon, label, LABEL, h1, h2, p, small, sectionHead, phone, topBar, bar } = L;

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
const toast2 = (t, line, { undo = true, xp = null } = {}) => L.toast(`<span class="num" style="font-size: 14px; font-weight: 700;">${t}</span>${line ? `<span class="num" style="font-size: 13px;">${line}</span>` : ''}`, { xp, undo });
const errLine = (msg) => `<span style="display: flex; gap: 6px; align-items: flex-start; font-size: 13px; font-weight: 600; line-height: 1.35;">${icon('alert', 16, 2, 'margin-top: 1px; flex: none;')}${msg}</span>`;
const frame = (inner, w = 350) => `<div style="width: ${w}px; max-width: 100%; display: flex; flex-direction: column; gap: 12px;">${inner}</div>`;

// ---------- quantity habit parts ----------
const KIND_CAP = { 0: 'Tick it once a day when it’s done.', 1: 'Log it as you go. The day is done when it reaches the target.' };
const kindPick = (sel) => `<div style="display: flex; flex-direction: column; gap: 8px;">${L.segmented(['Done or not', 'An amount'], sel, { lbl: 'What counts' })}${small(KIND_CAP[sel])}</div>`;
const numField = (lbl, value, { id, hint = '', err = '', w = '7em' } = {}) => `<div style="display: flex; flex-direction: column; gap: 6px; min-width: 0;">
  <label for="${id}" style="font-size: 13px; font-weight: 600;">${lbl}</label>
  <input id="${id}" inputmode="numeric" value="${value}" ${err ? 'aria-invalid="true"' : ''} style="width: ${w}; max-width: 100%; min-height: 48px; box-sizing: border-box; border: ${err ? 3 : 2}px solid ${c('ink')}; background: ${c('surface')}; color: ${c('ink')}; padding: 0 12px; font-size: 16px; border-radius: 0; font-variant-numeric: tabular-nums;">
  ${err ? errLine(err) : ''}${hint ? `<span style="font-size: 12px; color: ${c('muted')}; line-height: 1.35;">${hint}</span>` : ''}
</div>`;
const textField = (lbl, value, { id, hint = '', err = '' } = {}) => `<div style="display: flex; flex-direction: column; gap: 6px; min-width: 0;">
  <label for="${id}" style="font-size: 13px; font-weight: 600;">${lbl}</label>
  <input id="${id}" value="${value}" ${err ? 'aria-invalid="true"' : ''} style="width: 100%; min-height: 48px; box-sizing: border-box; border: ${err ? 3 : 2}px solid ${c('ink')}; background: ${c('surface')}; color: ${c('ink')}; padding: 0 12px; font-size: 16px; border-radius: 0;">
  ${err ? errLine(err) : ''}${hint ? `<span style="font-size: 12px; color: ${c('muted')}; line-height: 1.35;">${hint}</span>` : ''}
</div>`;
const HINT_QT = 'A whole number, 1 to 1,000,000.';
const HINT_QU = 'Up to 20 characters, shown exactly as you type it, like “glasses” or “min”.';
let qN = 0;
const qtyFields = ({ t = '8', u = 'glasses', tErr = '', uErr = '' } = {}) => `<div style="display: flex; flex-wrap: wrap; gap: 12px;"><div style="flex: 0 0 auto;">${numField('Target per day', t, { id: 'q-t' + (++qN), hint: tErr ? '' : HINT_QT, err: tErr })}</div><div style="flex: 1 1 10em;">${textField('Unit', u, { id: 'q-u' + qN, hint: uErr ? '' : HINT_QU, err: uErr })}</div></div>`;
const QCAP = { Daily: 'Done at 8 glasses, every day.', 'Times a week': 'Done at 8 glasses, on any 4 days.', 'Set days': 'Done at 8 glasses, on the days you pick.' };
const freqQ = (sel, edit = false) => `<div style="display: flex; flex-direction: column; gap: 10px;">${L.segmented(['Daily', 'Times a week', 'Set days'], ['Daily', 'Times a week', 'Set days'].indexOf(sel), { lbl: 'How often' })}${small(QCAP[sel] + (edit ? ' Changes apply from today; past weeks keep the schedule they had.' : ''))}</div>`;

// the stepper on a phone row: + over a count button
const qtyCol = (cur, tot, { name = 'Drink water', unit = 'glasses', state = '' } = {}) => `<div role="group" aria-label="${name}" style="display: flex; flex-direction: column; align-items: stretch; min-width: 44px; border: 2px solid ${c('ink')}; flex-shrink: 0; ${state === 'focus' ? `outline: 3px solid ${c('ink')}; outline-offset: 3px;` : ''}"><button aria-label="Add 1 to ${name}" style="width: 100%; min-width: 40px; height: 40px; border: 0; background: ${state === 'pressed' ? c('paper') : c('ink')}; color: ${state === 'pressed' ? c('ink') : c('inv')}; display: flex; align-items: center; justify-content: center; padding: 0;">${icon('plus', 18, 2.5)}</button><button aria-label="${cur} of ${tot} ${unit} today. Log an amount" class="num" style="min-height: 28px; border: 0; border-top: 2px solid ${c('ink')}; background: transparent; color: ${cur ? c('ink') : c('muted')}; font-size: 12px; font-weight: 700; padding: 3px 4px; white-space: nowrap;">${cur}/${tot}</button></div>`;
const qtyRow = (cur, tot, { done = false, week = '3 of 7 days', goal = null, state = '', name = 'Drink water', unit = 'glasses', last = true, cue = 'With every meal' } = {}) => L.habitRow({ name, color: HC.teal, cue: `${tot} ${unit} a day · ${cue}`, week, done, goal, last, control: qtyCol(cur, tot, { name, unit, state }) });
const lapStepper = (cur, tot, { zero = false } = {}) => `<div role="group" aria-label="Drink water" style="display: flex; align-items: center; border: 2px solid ${c('ink')}; width: fit-content;"><button aria-label="Remove 1 from Drink water" ${zero ? 'disabled' : ''} style="width: 44px; height: 44px; border: 0; border-right: 2px solid ${c('ink')}; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center; ${zero ? 'opacity: 0.35;' : ''}">${icon('minus', 18, 2.5)}</button><button aria-label="${cur} of ${tot} glasses today. Log an amount" class="num" style="min-width: 76px; min-height: 44px; border: 0; background: transparent; color: ${c('ink')}; font-size: 15px; font-weight: 700; padding: 0 8px;">${cur} / ${tot}</button><button aria-label="Add 1 to Drink water" style="width: 44px; height: 44px; border: 0; border-left: 2px solid ${c('ink')}; background: ${c('ink')}; color: ${c('inv')}; display: flex; align-items: center; justify-content: center;">${icon('plus', 18, 2.5)}</button></div>`;

const logSheetBody = ({ day = 'Today', mode = 0, val = '3', err = '' } = {}) => `${L.segmented(['Add', 'Remove'], mode, { lbl: '' })}
  ${numField('Glasses', val, { id: 'lg-' + mode + day.length, err, hint: err ? '' : `${day} so far: 5 of 8 glasses.`, w: '9em' })}
  ${L.btnPrimary(`${mode ? 'Remove' : 'Add'}${val ? ' ' + val : ''}`, { ic: null })}`;

// ---------- #165 habit editor ----------
const habitEditorQty = {
  file: 'P2-HabitEditorQty.dc.html', title: 'New habit · an amount', w: 390, h: 1280, row: 15,
  body: phone(`
    ${topBar('New habit', { sync: null, back: 'P1-Today.dc.html' })}
    ${L.field('Name', 'Drink water', { id: 'hq-name' })}
    <div style="display: flex; flex-direction: column; gap: 8px;"><span style="font-size: 13px; font-weight: 600;">Icon and colour</span>${small('As P1-HabitEditor.')}</div>
    ${kindPick(1)}
    ${qtyFields()}
    ${freqQ('Daily')}
    ${L.field('When will you do it?', 'With every meal', { id: 'hq-when', placeholder: 'After I… / At… / When…', hint: 'Optional. A clear “when” makes a habit far more likely to happen.' })}
    <div style="display: flex; flex-direction: column;">${sectionHead('Counts towards', 'optional')}${GE.check('Drink 600 glasses by March', 'Amount · 214/600 glasses', true, false)}${GE.check('Get fit by March', 'Total · 19/48', false, true)}</div>
    <div style="margin-top: auto;">${L.btnPrimary('Save habit', { ic: null })}</div>
  `, { pad: '0 20px 28px' }),
};

const habitQtyStates = {
  file: 'P2-HabitQtyStates.dc.html', title: 'Habit editor: an amount, every state', w: 1200, h: 1440, row: 15,
  body: board('Amount habits', 'Request #165. “What counts” sits after Icon and colour, before How often. An amount habit has a target per day and a unit; the day is done at the target (owner, #170).', [
    slice('01', 'What counts', `${kindPick(0)}${kindPick(1)}`, 'A segmented control, “Done or not” first and chosen for a new habit. Its caption changes with it. “An amount” shows the two fields under it (02).'),
    slice('02', 'Target and unit', frame(qtyFields()), 'Target per day: whole numbers only, 1 to 1,000,000, numeric keyboard. Unit: up to 20 characters, kept exactly as typed (never pluralised or changed). Side by side; the unit drops under the target below 20em. No step setting: + always adds 1 (#166).'),
    slice('03', 'How often, with an amount', `${freqQ('Daily')}${freqQ('Times a week')}${freqQ('Set days')}`, 'The caption says when a day counts, with the target and unit as typed: “Done at 8 glasses, every day.” / “…on any 4 days.” / “…on the days you pick.” A times-a-week habit counts the days that reached the target.'),
    slice('04', 'Errors on Save', frame(`${qtyFields({ t: '', tErr: 'Give a target per day, like 8.' })}${qtyFields({ t: '2.5', tErr: 'Use a whole number.', u: '' , uErr: 'Give the unit, like “glasses”.' })}`), 'Same place and focus rule as every editor field (first invalid field). Others: “The target must be at least 1.” (0 or less) · “The target can be at most 1,000,000.” · “Keep the unit to 20 characters.”'),
    slice('05', 'Editing: target and unit', frame(`${qtyFields({ t: '10' })}${small('Changes apply from today; past weeks keep the schedule they had. A new unit shows everywhere, past days included.')}`), 'A new target is a new schedule version from today (as How often). The unit is a name: changing it renames every day, and an Amount goal it fed stops counting it from today if the units no longer match (#169 10).'),
    slice('06', 'Kind locked once logged', `<div style="display: flex; flex-direction: column; gap: 4px;"><span style="font-size: 13px; font-weight: 600;">What counts</span><span style="font-size: 15px; font-weight: 600;">An amount</span>${small('A habit with check-ins can’t switch. Make a new habit to count it the other way.')}</div>`, 'Once a habit has any check-in (even one later removed), the segmented control becomes this read-only line. Before that, switching is free: Done or not hides the fields and keeps what was typed until Save.'),
    slice('07', 'Archived, unarchive with edits', rules(['Unchanged from P1-HabitEditorStates: the same screen with the amount fields in their place. Unarchiving with a new target adds a version from that day.']), ''),
    slice('08', 'Laptop and 320px at 200%', rules(['<b>Laptop:</b> the same field order in L1-HabitEditor’s form column; target and unit stay side by side.', '<b>Below 20em:</b> the unit field goes under the target, full width. The segmented control follows the reflow rule (P1-HabitEditorReflow): stacked below 16em.']), ''),
    slice('09', 'Help · Habit editor', rules(['<b>What’s an amount habit?</b> One you log in steps, like 8 glasses of water or 20 minutes of reading. Tap + as you go; the day counts once it reaches its target.', '<b>Can I change it to a tick later?</b> Only before its first check-in. After that, make a new habit.']), ''),
  ]),
};

// ---------- #166 stepper ----------
const stepperBoard = {
  file: 'P2-QtyStepper.dc.html', title: 'Amount stepper on Today: every state', w: 1200, h: 1640, row: 15,
  body: board('Amount stepper', 'Request #166. On a phone row: + (40px tall, full column width) over the count. The count is a button too: it opens “Log an amount”, the way to add several at once or to remove. Long-press on + is a shortcut to the same sheet.', [
    slice('01', 'Empty, part-way', `${frame(qtyRow(0, 8, { week: '3 of 7 days' }))}${frame(qtyRow(5, 8, { week: '3 of 7 days' }))}`, 'The cue line starts with the target and unit as typed: “8 glasses a day · With every meal”. Right side: days this week that reached the target. At 0 the count is muted.'),
    slice('02', 'At target, over', `${frame(qtyRow(8, 8, { done: true, week: '4 of 7 days' }))}${frame(qtyRow(12, 8, { done: true, week: '4 of 7 days' }))}`, '“Done” appears as on a yes/no row the moment the total reaches the target. + stays active: over the target is allowed and shows as 12/8. The week count moves by 1 when the day first reaches the target.'),
    slice('03', 'Wide numbers', frame(qtyRow('1,250', '2,000', { name: 'Walk', unit: 'steps', cue: 'After lunch', week: '2 of 7 days' })), 'The column grows to fit the count (“1,250/2,000”), never truncated; + keeps its 40px height and fills the width. Numbers group with commas from 1,000.'),
    slice('04', 'Pressed, focused', `<div style="display: flex; gap: 24px;">${qtyCol(5, 8, { state: 'pressed' })}${qtyCol(5, 8, { state: 'focus' })}</div>`, 'Pressed: the + inverts for the press. Focus: the 3px ink outline, 3px off, on the whole group; each button takes focus on its own. The count changes on the tap itself (under 100 ms, written to the device first).'),
    slice('05', 'The toast', `${toast2('+1 → Drink 600 glasses by March · 215/600', 'Drink water · 6 of 8 glasses today')}${toast2('Drink water · 8 of 8 glasses today', 'Done for today', { xp: '+10 XP' })}`, 'One toast per habit while it shows: quick taps merge into it (“+3 → … · 217/600”). Linked: tickEffect’s goal line as title, today’s count as the line. Not linked: the count as title. The XP chip shows only on the tap that reaches the target (+10, +15 linked), once a day (owner). Undo takes back every tap the toast holds.'),
    slice('06', 'Not saved', `${L.toastError('Drink water wasn’t logged', 'This device is out of storage. Free up some space, then tap + again.')}${L.toastError('Drink water wasn’t logged', 'That change wasn’t saved on this device. Tap + to try again.')}`, 'The count goes back to what was saved. A removal that fails: “Drink water is still at 5 of 8 glasses” with the same lines (“…then try again.”). Same component as every not-saved toast (ui.showError).'),
    slice('07', 'Log an amount', `${h2('Log Drink water')}${logSheetBody()}`, 'A sheet (laptop: right panel) titled “Log &lt;Habit&gt;”. Add or Remove; the field is labelled with the unit as typed; it adds to (or takes from) the day, never sets the total. Primary “Add 3” / “Remove 2” follows the number, without the unit (#172); empty: “Add” / “Remove”. Close in the sheet’s top bar cancels.'),
    slice('08', 'Its errors', `${numField('Glasses', '', { id: 'le1', err: 'Type how many glasses.', w: '9em' })}${numField('Glasses', '7', { id: 'le2', err: 'You’ve logged 5 today, so you can remove up to 5.', w: '9em' })}`, 'On the Primary, focus on the field. Also: “Type 1 or more.” (0 or less) · “Use a whole number.” · “That’s more than 1,000,000.” Remove with nothing logged: the Remove segment is disabled (“Nothing logged today to remove.” under it).'),
    slice('09', 'How each user gets there', rules(['<b>Touch:</b> tap the count, or long-press + (500 ms; a short buzz under Haptics).', '<b>Keyboard and screen reader:</b> the count is a button, “5 of 8 glasses today. Log an amount”. + is “Add 1 to Drink water”; the group is named by the habit.', '<b>Removing on a phone:</b> Undo on the toast, or Remove in the sheet. There is no − on the phone row.']), ''),
    slice('10', 'Laptop', `${lapStepper(5, 8)}${lapStepper(0, 8, { zero: true })}`, 'The row’s control is − count +, 44px each; the count is the same button and opens the right panel. − is disabled at 0 for the day. Everything else as on the phone.'),
    slice('11', 'Goal line, motion', rules(['A + that moves a linked goal fills the goal line with signal like a tick; a part-way tap moves Total and Consistency goals by nothing until the day reaches its target (no fill then); an Amount goal moves on every tap.', 'Reduced motion: no fill animation, values change at once.']), ''),
    slice('12', '320px at 200%', frame(qtyRow(5, 8), 260), 'The row follows the reflow rules; the column keeps its width (fit to the count), the name and cue wrap beside it. 44×44 holds: the + is 40px tall plus the 2px border.'),
  ]),
};

// ---------- #167 other surfaces ----------
const surfaces = {
  file: 'P2-QtySurfaces.dc.html', title: 'Amount habits elsewhere', w: 1200, h: 920, row: 15,
  body: board('Amount habits elsewhere', 'Request #167. One rule everywhere: a day is done when its total reaches that day’s target (owner, #170). Nothing shows a fraction of a day.', [
    slice('01', 'Week strip', rules(['A day’s bar counts an amount habit as done only at its target; part-way adds nothing. Its name stays “Thu 3 December, 1 of 4 done”.']), ''),
    slice('02', 'Past day', `${frame(qtyRow(3, 8, { week: '3 of 7 days' }))}${h2('Log Drink water for Thursday')}${small('Thursday so far: 3 of 8 glasses.')}`, 'The same stepper; + adds 1 to that day. The count button opens “Log Drink water for Thursday”, hint “Thursday so far: …”. The toast line says “Thursday” instead of “today”. Window and footnote as P1-PastDay.'),
    slice('03', 'Row names', rules(['Row: “Drink water, 5 of 8 glasses today, 3 of 7 days this week” (plus “, done” at target). Times a week: “2 of 4 days this week”.']), ''),
    slice('04', 'All habits, reminders', `${L.listRow('Drink water', { sub: 'Daily · 8 glasses · With every meal', last: true })}`, 'Subline: schedule · target and unit · cue. The Reminders row reads the same. The notification itself is unchanged: the habit’s name and its cue (no amounts).'),
    slice('05', 'Results', rules(['The habit’s row counts days done like ticks (“4 of 7”), and a muted line under its name gives the amount: “38 glasses this week”.']), ''),
    slice('06', 'Area page', rules(['Days, not amounts: “4 of 7 days”, “1 of 1 day”, “0 of 3 days”. P2-AreaRings 08’s “38 of 56 glasses” is replaced by this. A covered day isn’t asked, as for any habit.']), ''),
    slice('07', 'History', rules(['No habit page. Each day’s total shows in a goal’s “What moved it” (#169). The habit editor shows no log.']), ''),
    slice('08', 'Unchanged', rules(['Recently deleted rows, the archived list and the export wording stay as they are. The export’s check-in rows carry the amount in their value column.']), ''),
  ]),
};

// ---------- #168 goal editor ----------
const TYPES5 = [
  ['Total', 'Adds up ticks.', 'Workout ticked 3 times this week: +3.'],
  ['Consistency', 'Adds up weeks.', 'Code for an hour hits its 4 a week: that week +1.'],
  ['Amount', 'Adds up an amount.', 'Meditate logs 20 min today: +20.'],
  ['Run', 'The longest run of days.', 'Meditate done 12 days in a row: 12.'],
  ['Mixed', 'Habits and projects, as a percentage.', 'Half the tasks done and most due days kept: about 60%.'],
];
const typeList = (sel) => `<div role="radiogroup" aria-label="How it counts" style="display: flex; flex-direction: column;"><span style="font-size: 13px; font-weight: 600; padding-bottom: 6px;">How it counts</span>${TYPES5.map(([t, a, ex], i) => `<label style="display: flex; gap: 12px; align-items: flex-start; padding: 10px 12px; margin-top: ${i ? -2 : 0}px; border: 2px solid ${c('ink')}; background: ${i === sel ? c('ink') : 'transparent'}; color: ${i === sel ? c('inv') : c('ink')};"><input type="radio" name="gt" ${i === sel ? 'checked' : ''} style="width: 20px; height: 20px; margin: 2px 0 0; flex: none; accent-color: ${c('inv')};"><span style="display: flex; flex-direction: column; gap: 2px;"><b style="font-size: 15px;">${t}</b><span style="font-size: 13px; line-height: 1.35;">${a}</span><span style="font-size: 12px; line-height: 1.35; ${i === sel ? '' : `color: ${c('ink2')};`}">${ex}</span></span></label>`).join('')}</div>`;
const off = (n, s) => `<div aria-disabled="true" style="display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 6px 0; border-bottom: 1px solid ${c('rule')}; color: ${c('muted')};"><span style="width: 24px; height: 24px; border: 2px solid ${c('rule')}; box-sizing: border-box; flex: none;"></span><span style="display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 15px; font-weight: 600;">${n}</span><span style="font-size: 12px; line-height: 1.35;">${s}</span></span></div>`;
const RB5 = {
  amount: 'Every min logged by Meditate counts, from today to 31 December 2027. Aim: 1,000 min, about 20 min a week.',
  run: 'A day joins the run when Meditate is done on a day it’s due, from today to 31 March 2027. Aim: 30 days in a row.',
  mixed: 'Sync engine’s tasks and Code for an hour’s due days count, weighted 50 and 50, from today to 31 March 2027. Aim: 100%.',
};
const weightRow = (n, s, w, last) => `<div style="display: flex; align-items: center; gap: 12px; padding: 8px 0; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`}"><div style="flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 15px; font-weight: 600;">${n}</span><span class="num" style="font-size: 12px; color: ${c('muted')};">${s}</span></div><label class="num" style="display: flex; align-items: center; gap: 6px; font-size: 13px; flex: none;"><span>Weight</span><input inputmode="numeric" value="${w}" aria-label="Weight for ${n}" style="width: 4em; min-height: 44px; box-sizing: border-box; border: 2px solid ${c('ink')}; background: ${c('surface')}; color: ${c('ink')}; padding: 0 8px; font-size: 16px; border-radius: 0; text-align: right;"></label></div>`;
const mixedList = (rows, total, line) => `<div style="display: flex; flex-direction: column;">${sectionHead('What counts, and how much')}${rows.map(([n, s, w], i) => weightRow(n, s, w, i === rows.length - 1)).join('')}<div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; padding-top: 8px; flex-wrap: wrap;"><span class="num" style="font-size: 13px; ${total === 100 ? `color: ${c('muted')};` : 'font-weight: 600;'}">${line}</span>${total === 100 ? '' : L.btnText('Make equal')}</div><div style="padding-top: 4px;">${L.btnText('+ Add a project')}</div></div>`;

const projRow = (n, s, on, dis = false, last = false) => `<label style="display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 6px 0; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`}"><input type="checkbox" ${on ? 'checked' : ''} style="width: 24px; height: 24px; margin: 0; flex: none; accent-color: ${c('ink')};"><span style="display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 15px; font-weight: 600;">${n}</span><span class="num" style="font-size: 12px; color: ${c('muted')};">${s}</span></span></label>`;
const rmRow = (n, s, w) => `<div style="display: flex; align-items: center; gap: 8px; padding: 8px 0; border-bottom: 1px solid ${c('rule')};"><div style="flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 15px; font-weight: 600;">${n}</span><span class="num" style="font-size: 12px; color: ${c('muted')};">${s}</span></div><label class="num" style="display: flex; align-items: center; gap: 6px; font-size: 13px;"><span>Weight</span><input inputmode="numeric" value="${w}" aria-label="Weight for ${n}" style="width: 4em; min-height: 44px; box-sizing: border-box; border: 2px solid ${c('ink')}; background: ${c('surface')}; color: ${c('ink')}; padding: 0 8px; font-size: 16px; border-radius: 0; text-align: right;"></label><button aria-label="Remove ${n}" style="width: 44px; height: 44px; border: 0; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center;">${icon('x', 18, 2)}</button></div>`;
const goalEditorM11 = {
  file: 'P2-GoalEditorM11.dc.html', title: 'New goal · Amount', w: 390, h: 1340, row: 16,
  body: phone(`
    ${topBar('New goal', { sync: null, back: 'P1-Goals.dc.html' })}
    ${L.field('Goal', 'Meditate 1,000 minutes in 2027', { id: 'g11-name' })}
    ${typeList(2)}
    ${textField('Unit', 'min', { id: 'g11-unit', hint: 'What it counts, like “minutes”. Only amount habits that count in it can feed this goal.' })}
    <div style="display: flex; flex-direction: column;">${sectionHead('Habits that feed it', 'optional')}${GE.check('Meditate', '20 min a day · Daily', true, false)}${off('Read', 'Counts pages, not min')}<div style="padding-top: 8px;">${small(GE.CAP_GOAL)}</div></div>
    ${GE.suffixField('Target', '1,000', 'min', { id: 'g11-t', hint: 'How much in all, from every habit above. A whole number, 1 to 1,000,000.' })}
    <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;">${L.field('Starts', '', { id: 'g11-s', type: 'date', hint: 'Optional. Empty: it counts from now.' })}${L.field('Ends', '2027-12-31', { id: 'g11-e', type: 'date', hint: 'Optional. Empty: no end date.' })}</div>
    ${GE.readBack([RB5.amount])}
    <div style="margin-top: auto;">${L.btnPrimary('Create goal', { ic: null })}</div>
  `, { pad: '0 20px 28px' }),
};

const goalEditorTypes = {
  file: 'P2-GoalEditorTypes.dc.html', title: 'Goal editor: five types', w: 1200, h: 2820, row: 16,
  body: board('Five goal types', 'Request #168. “How it counts” is one radio list of five cards at every width: it replaces the segmented row, the two cells and the two-card layout. Fields under it follow the type chosen.', [
    slice('01', 'The list', frame(typeList(3), 330), 'Name, rule, example per card; chosen = ink fill. Order: Total, Consistency, Amount, Run, Mixed. Below 16em the cards keep the same content (they already stack). Laptop: the same list in L1-GoalEditor’s form column.'),
    slice('02', 'Fields by type', rules(['<b>Total, Consistency:</b> as now (Target with its suffix, Unit for Total).', '<b>Amount:</b> Unit first (required), then Habits that feed it, then Target with the unit as suffix.', '<b>Run:</b> Habits that feed it, then Target with suffix “days in a row”. No Unit.', '<b>Mixed:</b> What counts, and how much (habits and projects, weights). No Target or Unit: the aim is always 100%. Ends is required.']), ''),
    slice('03', 'Amount: habits', `${GE.check('Meditate', '20 min a day · Daily', true, false)}${off('Read', 'Counts pages, not min')}${off('Stretch, 10 min', 'Counts ticks, not min')}`, 'Only amount habits whose unit matches the goal’s (ignoring case and outer spaces) can be ticked. Others are listed, disabled, with why. Before a Unit is typed every row is disabled: “Type the unit above first.” None match: “No amount habit counts in min yet.” + “+ New habit”.'),
    slice('04', 'Run: habits', `${GE.check('Meditate', 'Daily', true, false)}${GE.check('Lights out by 11', 'Mon–Fri', false, false)}${off('Workout', '3 times a week: any days, so it can’t make a run')}`, 'Daily and set-days habits, yes/no or amount (an amount habit’s day is done at its target). Times-a-week habits are listed, disabled. Caption: “A day joins the run when every habit ticked here that was due that day is done. Days with nothing due are skipped.”'),
    slice('05', 'Mixed: what counts', mixedList([['Sync engine', 'Project · 8 tasks', '50'], ['Code for an hour', 'Habit · 4 times a week', '50']], 100, 'Weights add up to 100.'), 'Habits are ticked in the usual list above it (any habit); projects are added with “+ Add a project” (a sheet listing projects with checkboxes; none: “No projects yet.” + “New project”). Each item has a weight; equal by default.'),
    slice('06', 'Weights', `${mixedList([['Sync engine', 'Project · 8 tasks', '60'], ['Code for an hour', 'Habit · 4 times a week', '20']], 80, 'Weights add up to 80. Each counts as its share of 80.')}`, 'Whole numbers 0–100; they needn’t add to 100: the goal rescales them (owner). “Make equal” appears once one is changed. Adding or removing an item puts every weight back to equal and says so under the list: “Weights are equal again.” Errors: “Use a whole number from 0 to 100.” · “At least one weight must be above 0.”'),
    slice('07', 'Targets and errors', rules(['<b>Amount:</b> hint “How much in all, from every habit above. A whole number, 1 to 1,000,000.” Unit empty: “Give the unit, like “minutes”.”', '<b>Run:</b> hint “The longest run to reach, in days.” 1 to 1,000,000. With both dates: “That run is longer than the goal’s dates: 30 days won’t fit in 21.”', '<b>Mixed:</b> no end date: “Give an end date: habits count against their due days up to it.” Nothing chosen: “Pick a habit or a project for it to count.”', 'The Total/Consistency strings stay as they are.']), ''),
    slice('08', 'This goal: Amount', GE.readBack([RB5.amount]), 'No end date: “…counts, from today, with no end date. Aim: 1,000 min.” (no pace). Start date in the future: “from 4 January 2027”. Several habits: “by Meditate or Walk”.'),
    slice('09', 'This goal: Run', GE.readBack([RB5.run]), 'Several habits: “when Meditate and Lights out by 11 are each done on the days they’re due”. No end date: “…from today, with no end date.”'),
    slice('10', 'This goal: Mixed', GE.readBack([RB5.mixed]), 'Items named in list order, projects first; more than three: “Sync engine, Code for an hour and 2 more count”. Weights as typed (“weighted 60 and 20”); all equal: “equally”.'),
    slice('11', 'Type locked, type switched', `<div style="display: flex; flex-direction: column; gap: 4px;"><span style="font-size: 13px; font-weight: 600;">How it counts</span><span style="font-size: 15px; font-weight: 600;">Run · the longest run of days</span>${small('It can’t change once something has counted.')}</div>`, 'Locked as Total and Consistency are today, with the type’s rule after its name. Before that, switching type clears Target and Unit (they mean different things) and unticks habits the new type can’t take; the read-back updates.'),
    slice('12', 'Help · Goal editor', rules(['<b>What’s an Amount goal?</b> It adds up what your amount habits log, like minutes. Only habits counting in the goal’s unit feed it.', '<b>What’s a Run goal?</b> It counts the longest run of days on which every linked habit that was due got done. A day off doesn’t end a run when nothing was due.', '<b>What’s a Mixed goal?</b> Habits and projects together. A project counts its tasks done; a habit counts its due days done up to the end date. Weights say how much each matters.']), ''),
    slice('13', 'Add projects (#171)', `${h2('Add projects')}${projRow('Sync engine', '8 tasks · 5 done', true)}${projRow('Website', '3 tasks · counts towards Ship GritHouse Phase 1', true)}${projRow('Taxes', '4 tasks · all done', false, false, true)}${small('Website will move from Ship GritHouse Phase 1 to this goal when you save.')}${L.btnPrimary('Add 2 projects', { ic: null })}`, 'A sheet (laptop: right panel), Close in its top bar. Every live project, A–Z, ticked if already in the goal; a finished one too (it counts 100%). One serving another goal is listed with that goal named; ticking it says it will move. Primary “Add 1 project” / “Add N projects”; nothing new ticked: “Done”. Local data: no loading or failure state.'),
    slice('14', 'No projects', `${h2('Add projects')}${p('No projects yet.', 'font-size: 15px;')}${L.btnSecondary('New project', { ic: 'plus' })}`, '“New project” opens the project editor over the sheet; Create brings you back here with it ticked; Back returns here unchanged.'),
    slice('15', 'What it means for a project', rules(['A Mixed goal’s projects are the projects whose own Goal is this goal (#107). Adding one sets that project’s Goal when the goal is saved; removing it clears it. Nothing changes before Save.']), ''),
    slice('16', 'The list, habits and remove', `${rmRow('Sync engine', 'Project · 8 tasks', '50')}${weightRow('Code for an hour', 'Habit · 4 times a week', '50', true)}`, 'Under Mixed the usual habit checklist stays above, every habit selectable. “What counts, and how much” lists projects first, then ticked habits; unticking a habit removes its row. A project row ends in × (“Remove Sync engine”); focus then goes to the next row’s weight, or to “+ Add a project” when none is left.'),
    slice('17', 'Archived or deleted items', rules(['<b>Archived habit:</b> counts its due days up to its archive day; editor row sub “Habit · archived 3 Dec”, page “Archived · counts up to 3 Dec”.', '<b>Deleted habit or project:</b> not counted, weights rescale over the rest; the editor doesn’t list it; the page lists it under What counts as “Deleted · not counting”. Restoring brings it back as it was.']), ''),
  ]),
};

// ---------- #169 goal pages ----------
const gl = (n, v, pct) => `<div style="display: flex; flex-direction: column; gap: 5px;"><span class="num" style="display: flex; align-items: center; gap: 6px; font-size: 12px; color: ${c('ink2')};">${icon('arrowR', 12, 2.5)}<span style="flex-grow: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${n}</span><span style="font-weight: 600; color: ${c('ink')};">${v}</span></span>${bar(pct, { h: 3 })}</div>`;

const figure = (big, small_) => `<div style="display: flex; align-items: baseline; gap: 4px 8px; flex-wrap: wrap;"><span class="num" style="font-size: min(72px, 18vw); font-weight: 800; letter-spacing: -0.04em; line-height: 0.9;">${big}</span><span class="num" style="font-size: 20px; font-weight: 600; color: ${c('muted')};">${small_}</span></div>`;
const stats = (cells) => `<div class="num" style="display: grid; grid-template-columns: repeat(${cells.length}, minmax(0, 1fr)); gap: 8px; font-size: 13px;">${cells.map(([k, v]) => `<div style="display: flex; flex-direction: column; gap: 2px;"><span style="color: ${c('muted')};">${k}</span><b>${v}</b></div>`).join('')}</div>`;
const moved = (rows) => `<div style="display: flex; flex-direction: column;">${sectionHead('What moved it', 'latest first')}${rows.map(([d, w, n], i) => `<div class="num" style="display: grid; grid-template-columns: 90px minmax(0, 1fr) auto; gap: 8px; padding: 10px 0; ${i < rows.length - 1 ? `border-bottom: 1px solid ${c('rule')};` : ''} font-size: 14px;"><span style="color: ${c('muted')};">${d}</span><span>${w}</span><span style="font-weight: 700;">${n}</span></div>`).join('')}</div>`;
const head = (type, name, rule) => `<div style="display: flex; flex-direction: column; gap: 10px;"><div style="display: flex; gap: 8px; align-items: center;">${L.statusTag('In progress')}<span class="num" style="font-size: 12px; color: ${c('muted')};">${type}</span></div>${h1(name, 40)}${small(rule)}</div>`;
const amountChart = (vals, pace, max) => `<div style="display: flex; flex-direction: column; gap: 6px;"><div role="img" aria-label="Minutes per week, last 8 weeks: ${vals.join(', ')}. Pace needed ${pace} a week." style="position: relative; height: 96px; display: grid; grid-template-columns: repeat(${vals.length}, minmax(0, 1fr)); gap: 6px; align-items: end; border-bottom: 2px solid ${c('ink')};"><div aria-hidden="true" style="position: absolute; left: 0; right: 0; bottom: ${pace / max * 96}px; border-top: 1px dashed ${c('muted')};"></div>${vals.map((v, i) => `<div style="height: ${v / max * 96}px; background: ${i === vals.length - 1 ? c('signal') : c('ink')};"></div>`).join('')}</div><div class="num" style="display: grid; grid-template-columns: repeat(${vals.length}, minmax(0, 1fr)); gap: 6px; font-size: 11px; color: ${c('muted')}; text-align: center;">${['12 Oct', '', '26 Oct', '', '9 Nov', '', '23 Nov', 'This'].map((t) => `<span>${t}</span>`).join('')}</div></div>`;
// run grid: 8 weeks x 7 days. d=done, n=not due, o=due not done, f=freeze, t=today (not yet), '' future
const RUN = ['dddoddd', 'ddddddd', 'dndddnd', 'ddddddd', 'odddddf', 'ddddddd', 'ddoddnd', 'dddd t '].map((w) => w.split(''));
const runGrid = (weeks = RUN) => `<div role="img" aria-label="Last 8 weeks, a square a day: filled when the run kept going, outlined when a due day wasn’t done, dotted when nothing was due." style="display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px;">${weeks.flat().map((k) => `<span style="height: 22px; display: flex; align-items: center; justify-content: center; box-sizing: border-box; ${k === 'd' ? `background: ${c('ink')};` : k === 'o' ? `border: 2px solid ${c('ink')};` : k === 'n' ? `border: 1px dotted ${c('muted')};` : k === 'f' ? `border: 1px solid ${c('ink')}; color: ${c('ink')};` : k === 't' ? `border: 2px dashed ${c('ink')};` : ''}">${k === 'f' ? icon('snow', 12, 2) : ''}</span>`).join('')}</div><div style="display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 12px; color: ${c('muted')};"><span>■ kept the run</span><span>□ due, not done</span><span>⋯ nothing due</span><span>❄ covered</span></div>`;

const goalAmount = {
  file: 'P2-GoalAmount.dc.html', title: 'Goal · Amount', w: 390, h: 1340, row: 17,
  body: phone(`
    ${topBar('Goals', { back: 'P1-Goals.dc.html', sync: 'synced' })}
    ${head('Amount', 'Meditate 1,000 minutes in 2027', 'Adds up the min logged. Ends Friday 31 December 2027.')}
    <div style="display: flex; flex-direction: column; gap: 10px; padding: 16px 0; border-top: 2px solid ${c('ink')}; border-bottom: 1px solid ${c('rule')};">${figure('620', '/ 1,000 min')}${bar(62, { h: 8 })}${stats([['To go', '380 min'], ['Weeks left', '55'], ['Pace needed', '7 a week']])}</div>
    <div style="display: flex; flex-direction: column; gap: 10px;">${sectionHead('Per week', 'pace 7 a week')}${amountChart([90, 120, 60, 140, 100, 70, 140, 40], 7, 160)}</div>
    <div style="display: flex; flex-direction: column;">${sectionHead('Fed by')}${L.listRow('Meditate', { sub: '20 min a day · Daily', right: '620 min', href: 'P1-HabitEditor.dc.html', last: true })}</div>
    ${moved([['Sun 6 Dec', 'Meditate', '+20 → 620'], ['Sat 5 Dec', 'Meditate', '+20 → 600'], ['Fri 4 Dec', 'Meditate · logged Sat', '+15 → 580'], ['Thu 3 Dec', 'Meditate', '+25 → 565']])}
    <div style="display: flex; gap: 10px;">${L.btnSecondary('Edit goal', { ic: 'pen' })}${L.btnSecondary('Mark achieved', { ic: 'check' })}</div>
    <div>${L.btnText('Drop this goal')}</div>
  `, { nav: 'Goals', navItems: L.NAV_P2 }),
};

const goalRun = {
  file: 'P2-GoalRun.dc.html', title: 'Goal · Run', w: 390, h: 1220, row: 17,
  body: phone(`
    ${topBar('Goals', { back: 'P1-Goals.dc.html', sync: 'synced' })}
    ${head('Run', 'Meditate 30 days in a row', 'The longest run of days on which every linked habit due was done. Ends Wednesday 31 March 2027.')}
    <div style="display: flex; flex-direction: column; gap: 10px; padding: 16px 0; border-top: 2px solid ${c('ink')}; border-bottom: 1px solid ${c('rule')};">${figure('12', '/ 30 days in a row')}${bar(40, { h: 8 })}${stats([['Longest', '12 days'], ['Going now', '4 days'], ['Days left', '115']])}</div>
    <div style="display: flex; flex-direction: column; gap: 10px;">${sectionHead('Last 8 weeks', 'a square a day')}${runGrid()}</div>
    <div style="display: flex; flex-direction: column;">${sectionHead('Fed by')}${L.listRow('Meditate', { sub: 'Daily · after coffee', right: 'Done today', href: 'P1-HabitEditor.dc.html', last: true })}</div>
    ${moved([['Thu 26 Nov', 'Longest run', '→ 12 days'], ['Wed 25 Nov', 'Longest run', '→ 11 days'], ['Tue 24 Nov', 'Longest run', '→ 10 days']])}
    <div style="display: flex; gap: 10px;">${L.btnSecondary('Edit goal', { ic: 'pen' })}${L.btnSecondary('Mark achieved', { ic: 'check' })}</div>
    <div>${L.btnText('Drop this goal')}</div>
  `, { nav: 'Goals', navItems: L.NAV_P2 }),
};

const share = (n, kind, line, w, pct, last) => `<div style="display: flex; flex-direction: column; gap: 6px; padding: 12px 0; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`}"><div style="display: flex; justify-content: space-between; gap: 8px; align-items: baseline;"><span style="font-size: 15px; font-weight: 600;">${n}</span><span class="num" style="font-size: 13px; font-weight: 700;">${pct}%</span></div><span class="num" style="font-size: 12px; color: ${c('muted')};">${kind} · ${line} · weight ${w}</span>${bar(pct, { h: 3 })}</div>`;
const goalMixed = {
  file: 'P2-GoalMixed.dc.html', title: 'Goal · Mixed', w: 390, h: 1280, row: 17,
  body: phone(`
    ${topBar('Goals', { back: 'P1-Goals.dc.html', sync: 'synced' })}
    ${head('Mixed', 'Launch the GritHouse MVP', 'Its projects’ tasks and its habits’ due days, weighted. Ends Wednesday 31 March 2027.')}
    <div style="display: flex; flex-direction: column; gap: 10px; padding: 16px 0; border-top: 2px solid ${c('ink')}; border-bottom: 1px solid ${c('rule')};">${figure('44%', 'of the way')}${bar(44, { h: 8 })}${stats([['Weeks left', '16'], ['Items', '2']])}</div>
    <div style="display: flex; flex-direction: column;">${sectionHead('What counts')}${share('Sync engine', 'Project', '5 of 8 tasks', 50, 63, false)}${share('Code for an hour', 'Habit', '18 of 72 due days', 50, 25, true)}</div>
    ${moved([['Sun 6 Dec', 'Write the sync conflict tests · task done', '→ 44%'], ['Sun 6 Dec', 'Code for an hour', '→ 38%'], ['Fri 4 Dec', 'Code for an hour', '→ 37%']])}
    <div style="display: flex; gap: 10px;">${L.btnSecondary('Edit goal', { ic: 'pen' })}${L.btnSecondary('Mark achieved', { ic: 'check' })}</div>
    <div>${L.btnText('Drop this goal')}</div>
  `, { nav: 'Goals', navItems: L.NAV_P2 }),
};

const SIDE = [['Today', 'home', 'L2-Today.dc.html'], ['Goals', 'flag', 'L1-Goals.dc.html'], ['Tasks', 'list', 'L2-Tasks.dc.html'], ['Journal', 'pen', 'L2-Journal.dc.html'], ['Results', 'chart', 'L1-Results.dc.html'], ['Reminders', 'bell', 'L2-Reminders.dc.html'], ['Settings', 'gear', 'L1-Settings.dc.html']];
const lapGoalRun = {
  file: 'L2-GoalRun.dc.html', title: 'Goals · a Run goal, laptop', w: 1280, h: 940, row: 17, expand: true,
  body: `<div style="display: flex; flex-wrap: wrap; flex-grow: 1; align-items: stretch;">
  ${L.sidebar('Goals', SIDE).replace('<a href="L1-Results.dc.html"', `<span aria-hidden="true" style="height: 1px; background: ${c('rule')}; margin: 8px 12px;"></span><a href="L1-Results.dc.html"`)}
  <main style="flex: 999 1 560px; min-width: 0; padding: 32px 40px; display: flex; flex-wrap: wrap; gap: 40px; align-content: flex-start;">
    <div style="flex: 1 1 320px; min-width: 0; max-width: 400px; display: flex; flex-direction: column; gap: 16px;">
      <div style="display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid ${c('ink')}; padding-bottom: 12px;">${h1('Goals', 48)}${L.btnPrimary('New goal', { full: false, ic: 'plus' })}</div>
      ${L.segmented(['Active · 4', 'Achieved · 1', 'Dropped · 1'], 0, { compact: true })}
      ${[['Get fit by March', '19 / 48', 40, false], ['Meditate 30 days in a row', '12 / 30 days', 40, true], ['Meditate 1,000 minutes in 2027', '620 / 1,000 min', 62, false], ['Launch the GritHouse MVP', '44%', 44, false]].map(([n, v, pct, on]) => `<a href="#" ${on ? 'aria-current="true"' : ''} style="display: flex; flex-direction: column; gap: 8px; padding: 14px; text-decoration: none; color: ${on ? c('inv') : c('ink')}; background: ${on ? c('ink') : 'transparent'}; border-bottom: 1px solid ${c('rule')};"><div style="display: flex; justify-content: space-between; gap: 12px;"><span style="font-size: 15px; font-weight: 700;">${n}</span><span class="num" style="font-size: 13px; font-weight: 600; white-space: nowrap;">${v}</span></div>${bar(pct, { h: 3, color: on ? c('inv') : c('ink'), track: on ? c('ink2') : c('track') })}</a>`).join('')}
    </div>
    <div style="flex: 2 1 420px; min-width: 0; display: flex; flex-direction: column; gap: 20px;">
      <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 16px;"><div style="display: flex; flex-direction: column; gap: 8px; min-width: 0;"><div style="display: flex; gap: 8px; align-items: center;">${L.statusTag('In progress')}<span class="num" style="font-size: 12px; color: ${c('muted')};">Run · ends 31 Mar 2027</span></div>${h1('Meditate 30 days in a row', 44)}</div>${L.helpBtnSimple()}</div>
      <div style="display: flex; gap: 8px; flex-wrap: wrap;">${L.btnSecondary('Edit goal', { full: false, ic: 'pen' })}${L.btnSecondary('Mark achieved', { full: false, ic: 'check' })}${L.btnText('Drop this goal', { extra: 'padding: 0 8px;' })}</div>
      <div style="display: flex; align-items: baseline; gap: 10px;"><span class="num" style="font-size: 96px; font-weight: 800; letter-spacing: -0.05em; line-height: 0.85;">12</span><span class="num" style="font-size: 24px; font-weight: 600; color: ${c('muted')};">/ 30 days in a row</span></div>
      ${bar(40, { h: 8 })}
      ${stats([['Longest', '12 days'], ['Going now', '4 days'], ['Days left', '115']])}
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr)); gap: 32px;">
        <div style="display: flex; flex-direction: column; gap: 10px;">${sectionHead('Last 8 weeks', 'a square a day')}${runGrid()}</div>
        ${moved([['Thu 26 Nov', 'Longest run', '→ 12 days'], ['Wed 25 Nov', 'Longest run', '→ 11 days'], ['Tue 24 Nov', 'Longest run', '→ 10 days']])}
      </div>
    </div>
  </main>
</div>`,
};

const goalPageStates = {
  file: 'P2-GoalPagesM11.dc.html', title: 'Amount, Run and Mixed goals: every surface and state', w: 1200, h: 2060, row: 17,
  body: board('Three new goal types', 'Request #169. The goal page keeps its order (head, figure, chart, Fed by, What moved it, actions); each type fills the figure, chart and rows its own way. Laptop: the same blocks in L1-Goals’ detail column (L2-GoalRun).', [
    slice('01', 'Figure and stats', rules(['<b>Amount:</b> “620” “/ 1,000 min”; To go · Weeks left (or Days left under 2 weeks) · Pace needed, in the unit.', '<b>Run:</b> “12” “/ 30 days in a row” (the longest run); Longest · Going now · Days left. “Going now” is “0 days” only before the first due day; after a due day isn’t done it reads “Starts again next due day”.', '<b>Mixed:</b> “44%” “of the way”; Weeks left · Items.', 'No end date: the time cell and the pace drop out. Over 1,000,000 or wide fonts: the unit drops under the number (flex-wrap); the number is min(72px, 18vw).']), ''),
    slice('02', 'Rule sentence', rules(['Amount: “Adds up the &lt;unit&gt; logged. Ends &lt;date&gt;.”', 'Run: “The longest run of days on which every linked habit due was done. Ends &lt;date&gt;.”', 'Mixed: “Its projects’ tasks and its habits’ due days, weighted. Ends &lt;date&gt;.”', 'No end: the “Ends …” sentence is left out, as for Total.']), ''),
    slice('03', 'Chart', rules(['<b>Amount:</b> Per week, amount logged, with the pace line (as Total).', '<b>Run:</b> Last 8 weeks, a square a day (P2-GoalRun): filled kept the run, outlined due and not done, dotted nothing due, snowflake covered by a freeze (it bridges; adds nothing), today dashed until it’s decided.', '<b>Mixed:</b> no chart; “What counts” lists each item’s share with its own bar.']), ''),
    slice('04', 'Fed by / What counts', rules(['Amount: each habit with its total into this goal (“620 min”).', 'Run: each habit with “Done today”, “Due today” or “Not due today”.', 'Mixed: each item: kind · its count (“5 of 8 tasks”, “18 of 72 due days”) · weight, and its own percent. A project’s tasks count whenever they were done (owner #170). Tasks move only Mixed goals (#107).']), ''),
    slice('05', 'What moved it', rules(['Amount: a row per habit per day, that day’s net total: “+20 → 620” (removals net out; a day netting 0 isn’t listed).', 'Run: a row each time the longest run grew: “Longest run → 12 days”.', 'Mixed: a row per task done (“&lt;Task&gt; · task done”) and per habit day done, each “→ 44%” (rounded; no row when the rounded value didn’t move).']), ''),
    slice('06', 'Goals list and Today', `${gl('Meditate 1,000 minutes in 2027', '620/1,000 min', 62)}${gl('Meditate 30 days in a row', '12/30 days', 40)}${gl('Launch the GritHouse MVP', '44%', 44)}`, 'Goals list block: big “620” small “/ 1,000 min”; “12” “/ 30 days”; “44%” and no small text; meta “Amount · ends 31 Dec 2027” etc. Today’s goal line: “620/1,000 min”, “12/30 days”, “44%”.'),
    slice('07', 'Tick toasts', `${toast2('+20 → Meditate 1,000 minutes in 2027 · 620/1,000', 'Meditate · 20 of 20 min today', { xp: '+15 XP' })}${toast2('Day 4 in a row → Meditate 30 days in a row · 12/30', '')}${toast2('+2% → Launch the GritHouse MVP · 44%', '')}`, 'Amount: “+N → &lt;Goal&gt; · cur/target” (N = the taps merged). Run: “Day N in a row → …” once the day is decided (every due habit done); before that the toast is the habit’s plain one. Mixed: “+N% → … · P%”; under 1%: “→ &lt;Goal&gt; · 44%”.'),
    slice('08', 'Results', rules(['Goal shifts: Amount “+140 min”, Run “Longest 12 days (+2)” or “Longest 12 days” when unchanged, Mixed “+6%”.']), ''),
    slice('09', 'No habit, archived, deleted', rules(['No habit or item: the figure shows 0 and the Total pattern’s “No habits feed this yet · Link a habit” (Mixed: “Nothing counts towards this yet · Edit goal”).', 'An archived habit stays in Fed by with “Archived · what it logged still counts”; a deleted one isn’t listed (as Total goals), though what it logged still counts until purged. Mixed differs (#171): an archived habit counts its due days up to its archive day (“Archived · counts up to 3 Dec”); a deleted habit or project stops counting and the other weights rescale (“Project · Deleted · not counting”); restoring it brings it back.', 'Achieved, Dropped, Deleted goal: exactly as P1-GoalDetailStates.']), ''),
    slice('10', 'Unit changed', rules(['A habit whose unit matches the goal’s today counts every day it logged. One that doesn’t counts only the days before its unit last changed (#171); its Fed by row: “Now counts glasses: not counting since 3 Dec”. Changing the unit back makes it match again, so all its days count.']), ''),
    slice('11', 'Reaching the target', rules(['As Total: the goal doesn’t achieve itself. At or over target the actions row offers Mark achieved first, and the figure may pass the target (“32 / 30 days in a row”).']), ''),
    slice('13', 'Mixed editor, open cases (#172)', rules(['Ends hint: “Needed: habits count their due days up to it.”', 'Read-back with no end date: “Give an end date to see how its habits count.” (one line, no Aim).', 'Nothing ticked or added: “Nothing counts towards this goal yet. Tick a habit or add a project.”']), ''),
    slice('14', 'Equal weights', rules(['100 shared out as whole numbers, the spare points going to the first items in list order: 34, 33, 33; 7 items: 15, 15, 14, 14, 14, 14, 14. Equal weights always add up to 100.']), ''),
    slice('15', 'New habit from an Amount goal', rules(['“+ New habit” opens the habit editor with “An amount” chosen and the goal’s unit filled in. Its Back and Save both return to the goal editor with everything typed kept; a saved habit whose unit matches comes back ticked.']), ''),
    slice('16', 'Singular words', rules(['The Log sheet’s Primary leaves the unit out: “Add 3” / “Remove 2” / “Add” (the field label carries the unit as typed). “1 task”, “1 project”, “1 day” are singular; a typed unit is never changed.']), ''),
    slice('17', 'Archived projects', rules(['Listed in Add projects with “4 tasks · archived” and counted by their tasks like any other. Goal page row: “Project · archived · 3 of 4 tasks”.']), ''),
    slice('18', 'Results', rules(['Goal shifts get their own sentences: Amount “Meditate moved Meditate 1,000 minutes from 480 to 620 min.” · Run “Meditate 30 days in a row: longest run 10 → 12 days.” (unchanged: not listed) · Mixed “Launch the GritHouse MVP moved from 38% to 44%.”', 'The amount line (“38 glasses this week”) is a second muted line under the habit’s row, as built.']), ''),
    slice('19', 'Closed, reached, dates', rules(['Closed: “Achieved Sun 6 Dec, at 620 of 1,000 min.” / “…at 12 of 30 days.” / “…at 44%.” (Dropped alike).', 'Reached banner: “You’ve reached your target of 1,000 min.” / “…of 30 days in a row.” / “You’ve reached 100%.”', 'Facts before the start and after the end: the Total pattern, with the type’s unit (“Starts Mon 4 Jan”, “Ended Wed 31 Mar”).']), ''),
    slice('20', 'Empty history, Today', rules(['What moved it with nothing yet: “Nothing has moved it yet.” under the title.', 'Today’s goal line for any type is left out until its figure is worked out (never a placeholder); it appears with the row’s first paint after that.']), ''),
    slice('12', '320px at 200%', rules(['The figure wraps (number, then unit under it). Stats go to one column below 20em. The run grid keeps 7 columns, each square 22px tall and as wide as its column; the legend wraps. Mixed rows wrap their meta line.']), ''),
  ]),
};

// ---------- #170 rules ----------
const m11Rules = {
  file: 'P2-M11Rules.dc.html', title: 'M11 counting rules and words', w: 1200, h: 580, row: 15,
  body: board('M11 rules', 'Request #170: the owner’s decisions, and the words for them. Progress is derived, never stored; XP never drops.', [
    slice('a', 'An amount habit’s day', rules(['Done when the day’s total (adds minus removes) reaches the target of that day’s schedule version. A times-a-week habit’s week counts the days that reached it. Feeding Total and Consistency, a done day is one tick.']), ''),
    slice('b', 'XP for an amount habit', rules(['+10 (+15 linked) once per habit per day, the first time the day reaches its target. Going back under keeps it. The weekly +50 as any habit.']), ''),
    slice('c', 'Amount goals', rules(['Only amount habits whose unit matches the goal’s. Whole numbers, 1 to 1,000,000, for targets and logs. A habit adds its net daily total while linked and inside the goal’s dates.']), ''),
    slice('d', 'Run goals', rules(['A day joins the run when every linked habit due that day was done; a day with nothing due is skipped; a freeze bridges a day without adding to it. Daily and set-days habits only. Progress is the longest run inside the goal’s dates, from the later of the start date and each link’s date, so it never drops. Counted in days. Reaching the target doesn’t achieve it by itself.']), ''),
    slice('e', 'Mixed goals', rules(['A habit’s share: its done days over all its due days from start to end (end date required). A project’s: its tasks done over its tasks. Progress: the weighted mean, weights rescaled to 100; always out of 100%. Tasks move Mixed goals only.']), ''),
    slice('f', 'Words', rules(['The type is <b>Run</b>, never “Streak”: P2-GoalTypes is renamed. Strings: “12 days in a row”, “Longest run”, “Going now”, “Starts again next due day”, “Day 4 in a row”. Never “streak”, “missed”, “broke” or “lost”.']), ''),
  ]),
};

module.exports = [m11Rules, habitEditorQty, habitQtyStates, stepperBoard, surfaces, goalEditorM11, goalEditorTypes, goalAmount, goalRun, goalMixed, lapGoalRun, goalPageStates];
