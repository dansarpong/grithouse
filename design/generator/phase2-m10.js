// Answers to design requests #145–#152 and #159–#161 (M10 areas, scores, freezes). Rows 13 and 14 of the Phase 2 page.
const L = require('./lib.js');
const { c, icon, label, LABEL, h1, h2, p, small, sectionHead, phone } = L;

const NAV_M10 = L.NAV_P2;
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
const toast2 = (t, line, { undo = true } = {}) => L.toast(`<span style="font-size: 14px; font-weight: 700;">${t}</span>${line ? `<span class="num" style="font-size: 13px;">${line}</span>` : ''}`, { xp: null, undo });
const errLine = (msg) => `<span style="display: flex; gap: 6px; align-items: flex-start; font-size: 13px; font-weight: 600; line-height: 1.35;">${icon('alert', 16, 2, 'margin-top: 1px;')}${msg}</span>`;

// ---------- freezes ----------
const prompt = (day = 'Friday', n = 2) => `<div style="display: flex; align-items: center; gap: 10px; border: 1px dashed ${c('muted')}; padding: 4px 4px 4px 12px; flex-wrap: wrap;"><span style="display: flex; gap: 10px; align-items: center; flex: 1 1 0; min-width: 12em;">${icon('snow', 18, 2)}<span style="font-size: 13px; line-height: 1.35;">${day} had habits left to do. A freeze can cover it. You have <b class="num">${n}</b>.</span></span><span style="display: flex; align-items: center;"><a href="P2-Freeze.dc.html" style="min-height: 44px; display: flex; align-items: center; padding: 0 8px; font-size: 13px; font-weight: 700; color: inherit;">Use one</a><button aria-label="Not now" style="width: 44px; height: 44px; border: 0; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center;">${icon('x', 16, 2)}</button></span></div>`;
const balanceRow = (n, line) => `<div style="display: flex; align-items: center; gap: 12px; padding: 10px 0; border-top: 1px solid ${c('rule')}; border-bottom: 1px solid ${c('rule')};">${icon('snow', 20, 2)}<div style="flex: 1; display: flex; flex-direction: column; gap: 2px;"><span class="num" style="font-size: 15px; font-weight: 700;">${n}</span><span style="font-size: 12px; color: ${c('muted')}; line-height: 1.35;">${line}</span></div></div>`;
const sheetBody = (n = 2) => `<div style="display: flex; align-items: center; gap: 14px;"><span style="width: 52px; height: 52px; border: 2px solid ${c('ink')}; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">${icon('snow', 28, 2)}</span><div style="display: flex; flex-direction: column; gap: 2px;"><span class="num" style="font-size: 17px; font-weight: 700;">${n} ${n === 1 ? 'freeze' : 'freezes'} left</span>${small('You earn one for each perfect week, up to 3.')}</div></div>
  ${p('Friday 4 Dec will count as covered: this week’s area scores and the perfect-week check won’t ask it of <b>Workout</b> and <b>Read 20 pages</b>.', 'font-size: 14px;')}
  ${p('Nothing is marked done. Your XP, goals and Results stay as they are.', 'font-size: 14px;')}
  ${L.btnPrimary('Use 1 freeze', { ic: 'snow' })}
  <div style="display: flex; justify-content: center;">${L.btnText('Log Friday as done instead', { href: 'P1-PastDay.dc.html' })}</div>`;
const freezeSheet = {
  file: 'P2-FreezeM10.dc.html', title: 'Use a freeze (M10)', w: 390, h: 844, row: 13,
  body: L.sheetScreen('Use a freeze on Friday?', sheetBody(), { behind: `${L.topBar('GritHouse', { sync: 'synced' })}<div style="padding-top: 16px;">${L.weekStrip(4, [3, 4, 2, 4, 0, 1, 2])}</div>` }),
};

const freezeStates = {
  file: 'P2-FreezeStates.dc.html', title: 'Freezes: what they do, earning, spending', w: 1200, h: 1340, row: 13,
  body: board('Freezes', 'Requests #145–#147 (owner decisions 9 Dec 2026). A freeze covers a whole past day in the scores: no due habit is asked for it. It never marks anything done and never changes XP, goals or Results.', [
    slice('01', 'What a freeze does', rules([
      '<b>Covers one day,</b> for every habit due that day. In that week’s <b>area scores</b> and the <b>perfect-week check</b>, the day isn’t asked: a habit with set days loses that due day; an “N times a week” habit’s target drops by one (never below 0).',
      '<b>Not changed:</b> ticks, XP, levels, goal progress (Total and Consistency), Results counts. From M11, streak goals treat a covered day as not breaking the run.',
      'The copy never says “streak”, “missed” or “broken”: a day “had habits left to do” and is “covered”.',
    ]), ''),
    slice('02', 'Earning', `${toast2('You earned a freeze', 'Last week was perfect. You have 2.', { undo: false })}${toast2('Last week was perfect', 'Your freezes are full: you have 3.', { undo: false })}`, 'A perfect week: Monday to Sunday, every habit that was due that week hit its weekly target (covered days not asked), and at least one habit was due. It is judged when the week closes; the toast shows on the first Today of the new week. Up to 3: at 3, a perfect week earns none and says so.'),
    slice('03', 'Which days can be covered', rules([
      'A day from yesterday back to 6 days ago (the logging window), with at least one habit due and not done, and not covered already. Today is never offered: it isn’t over.',
      'One freeze per day. A day falls out of reach when it leaves the window, freeze or not.',
    ]), ''),
    slice('04', 'The prompt on Today', `${prompt()}`, 'In the Freezes section, when the balance is 1 or more and a day can be covered: the latest such day. “Use one” opens the sheet; × hides the prompt for that day (it isn’t offered again). Several days: one at a time, latest first. Plural: “You have 1.” Game layer off: no prompt.'),
    slice('05', 'The balance', `${balanceRow('2 freezes', 'Earn one for each perfect week, up to 3.')}${balanceRow('0 freezes', 'Earn one for each perfect week, up to 3.')}`, 'The Freezes section of Today (P2-Customize can hide it): this row, then the prompt under it when there is one. “1 freeze”. At 0 the row stays and no prompt shows. Game layer off: the section is hidden (covered days keep counting).'),
    slice('06', 'The sheet (P2-Freeze)', `${sheetBody(1)}`, 'Title “Use a freeze on Friday?”: the weekday is enough, since a coverable day is always within the last 6 days. It names the habits due that day: two by name, then “and N more” (“Workout, Read 20 pages and 2 more”). “Log Friday as done instead” opens the past day.'),
    slice('07', 'Spent, Undo, failed', `${toast2('Friday is covered', '1 freeze left')}${L.toastError('Friday wasn’t covered', 'This device is out of storage. Free up some space, then try again.')}`, 'The sheet closes and the toast shows with Undo (which gives the freeze back). Not saved: the error toast (other failures: “That change wasn’t saved on this device. Try again.”), the balance unchanged.'),
    slice('08', 'Given back after syncing', `${L.banner('snow', 'Your freeze balance changed after syncing. One freeze spent on Tue was undone.', { action: 'OK' })}`, 'When two devices spent more than the balance offline, the latest spends are reversed. This banner shows once at the top of Today on each device that sees it, until OK. Two: “Two freezes spent on Tue and Wed were undone.” Three: “Three freezes spent on Mon, Tue and Wed were undone.” Four or more (#160): “Freezes spent on 4 days were undone.”, no list. Days are short weekdays, oldest first; the balance row shows the new count.'),
    slice('09', 'Laptop, large text', rules([
      '<b>Laptop:</b> the Freezes section sits in Today’s main column in the same order. The sheet is a right panel with a scrim (modal, as Confirm): title, the same body, the Primary at the end.',
      '<b>320px and 200%:</b> the prompt’s text takes the full width and “Use one” with × drop under it (the banner rule, below 15.5em). The sheet scrolls; the Primary follows the text.',
    ]), ''),
  ]),
};

const frozenDay = {
  file: 'P2-FrozenDay.dc.html', title: 'A covered day: week strip, past day, Results', w: 1200, h: 500, row: 13,
  body: board('A covered day', 'Request #151. A covered day is marked, never counted as done. Only the scores use it.', [
    slice('01', 'Week strip', `<div style="display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; text-align: center;">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => `<div style="display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 6px 0; ${i === 6 ? `border: 2px solid ${c('ink')};` : ''}"><span style="font-size: 11px; font-weight: 600;">${d}</span><span class="num" style="font-size: 15px; font-weight: 700;">${30 + i > 30 ? i : 30}</span>${i === 4 ? icon('snow', 14, 2) : `<span style="height: 14px;"></span>`}</div>`).join('')}</div>`, 'The covered day keeps its fill as logged and gets a small snowflake under its date; its name reads “Friday 4, covered by a freeze”.'),
    slice('02', 'Past day', `${L.banner('snow', 'Friday is covered by a freeze.')}`, 'Opening the covered day shows this above the habits; ticking there still works and counts as a tick (the freeze stays spent).'),
    slice('03', 'Results, goals, XP', rules([
      '<b>Results:</b> counts don’t change. Under the week’s rows a line: “Fri 4 Dec was covered by a freeze.” Two or more (#161), oldest first: “Thu 3 Dec and Fri 4 Dec were covered by freezes.” / “Wed 2 Dec, Thu 3 Dec and Fri 4 Dec were covered by freezes.”',
      '<b>Goal page:</b> nothing; goals don’t use freezes. <b>XP:</b> unchanged; no chip, no line.',
      '<b>Area page:</b> under “Making up the score”, “Fri was covered by a freeze, so it isn’t asked this week.” Two or more: “Thu and Fri were covered by freezes, so they aren’t asked this week.” / “Wed, Thu and Fri were covered by freezes, so they aren’t asked this week.”',
    ]), ''),
  ]),
};

// ---------- areas ----------
const AREA_ICONS = ['sun', 'moon', 'star', 'book', 'bulb', 'pen', 'target', 'trophy', 'coffee', 'message', 'home', 'shield'];
const areaRow = (ic, n, s, i, last) => `<div style="display: flex; align-items: center; gap: 10px; min-height: 60px; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`}"><a href="#" style="flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; text-decoration: none; color: ${c('ink')};">${icon(ic, 20, 2)}<span style="display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 15px; font-weight: 600;">${n}</span><span style="font-size: 12px; color: ${c('muted')};">${s}</span></span></a><button aria-label="Move ${n} up" ${i === 0 ? 'disabled' : ''} style="width: 44px; height: 44px; border: 1px solid ${c('ink')}; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center; ${i === 0 ? 'opacity: 0.35;' : ''}">${icon('up', 18, 2)}</button><button aria-label="Move ${n} down" ${last ? 'disabled' : ''} style="width: 44px; height: 44px; margin-left: -1px; border: 1px solid ${c('ink')}; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center; ${last ? 'opacity: 0.35;' : ''}">${icon('down', 18, 2)}</button></div>`;
const AREAS = [['sun', 'Health', '4 habits · 1 goal'], ['pen', 'Craft', '2 habits · 1 goal'], ['book', 'Mind', '2 habits'], ['message', 'People', '1 goal'], ['home', 'Home', 'Nothing in it yet']];
const areasScreen = {
  file: 'P2-Areas.dc.html', title: 'Areas', w: 390, h: 900, row: 14,
  body: phone(`
    ${L.topBar('Settings', { back: 'P1-Settings.dc.html', sync: 'synced' })}
    <div style="display: flex; justify-content: space-between; align-items: flex-end;">${h1('Areas', 44)}<button aria-label="New area" style="width: 44px; height: 44px; border: 0; background: ${c('ink')}; color: ${c('inv')}; display: flex; align-items: center; justify-content: center;">${icon('plus', 22, 2.5)}</button></div>
    ${p('Each area scores its habits every week, Monday to Sunday. Its ring on Today shows how this week is going.', 'font-size: 14px;')}
    <div style="display: flex; flex-direction: column;">${AREAS.map(([ic, n, s], i) => areaRow(ic, n, s, i, i === AREAS.length - 1)).join('')}</div>
    ${small('Up to 8 areas. The order here is the order of the rings.')}
  `, { nav: 'More', navItems: NAV_M10 }),
};
const iconGrid = (sel) => `<div role="radiogroup" aria-label="Icon" style="display: grid; grid-template-columns: repeat(6, 44px); gap: 6px;">${AREA_ICONS.map((ic) => `<button role="radio" aria-checked="${ic === sel}" aria-label="${ic}" style="width: 44px; height: 44px; border: ${ic === sel ? 3 : 1}px solid ${c('ink')}; background: ${ic === sel ? c('ink') : 'transparent'}; color: ${ic === sel ? c('inv') : c('ink')}; display: flex; align-items: center; justify-content: center; padding: 0;">${icon(ic, 20, 2)}</button>`).join('')}</div>`;
const areaStates = {
  file: 'P2-AreaStates.dc.html', title: 'Areas: new, edit, delete, empty, limits', w: 1200, h: 1620, row: 14,
  body: board('Managing areas', 'Request #148. Areas live in Settings (a row “Areas”, value the count) and the area page’s “Edit areas” link. Same screens on laptop, in the main column.', [
    slice('01', 'New area / Edit area', `${L.field('Name', 'Health', { id: 'ar-n' })}<div style="display: flex; flex-direction: column; gap: 6px;"><span style="font-size: 13px; font-weight: 600;">Icon</span>${iconGrid('sun')}</div>${L.btnPrimary('Create area', { ic: null })}`, 'A screen (top bar “Areas” with Back). Name up to 30 characters; Icon one of these 12 (the first is chosen for a new area). “Create area” / “Save changes”. Edit adds “Delete area” at the end. Toast “Health added” / “Health saved”, no Undo.'),
    slice('02', 'Errors', `${L.fieldError('Name', '', 'Give the area a name, like “Health”.', { id: 'ar-e' })}${L.fieldError('Name', 'health', 'You already have an area called Health.', { id: 'ar-d' })}`, 'On Save, focus on the field. Names match ignoring case and outer spaces. Not saved: the banner above the Primary, as every editor (“This area wasn’t saved: this device is out of storage. Free up some space, then tap Create area again.” / “This area couldn’t be saved on this device. Tap Create area to try again.”).'),
    slice('03', 'Reorder', rules(['Up and down buttons on each row (no drag), saved at once; the order is the rings’ order. The first row’s up and the last row’s down are disabled. A failed move goes back with the not-saved toast “The order wasn’t saved”.']), ''),
    slice('04', 'Delete', `${h2('Delete Health?')}${p('Its 4 habits and 1 goal stay, with no area until you restore it. You can restore it from Recently deleted for 30 days.', 'font-size: 14px;')}${L.btnPrimary('Delete area', { ic: null })}${L.btnSecondary('Cancel')}`, 'The confirm sheet (laptop: modal panel). Then back to Areas with “Health deleted” / “Find it in Recently deleted” + Undo. Restoring brings the habits and goal back into it. Forms (#161): “Its 1 habit stays…”, “Its 2 goals stay…”, “Its 1 habit and 1 goal stay…”, each “, with no area until you restore it.”; nothing in it: “Nothing is in it. You can restore it from Recently deleted for 30 days.” Recently deleted row: “Area · 29 days left”.'),
    slice('05', 'Empty', `${h2('No areas yet.')}${p('An area groups habits, like Health or Craft, and gives them a score each week.')}${L.btnPrimary('New area', { ic: 'plus' })}`, 'In place of the list. The rings row on Today is hidden until the first area exists.'),
    slice('06', 'Limit', `${small('You have 8 areas, the most there can be. Delete one to add another.')}`, 'Up to 8 (two rows of four rings). At 8 the + button stays and shows this line under the list when tapped, with focus moved to it.'),
    slice('07', 'Where it lives', `${L.listRow('Areas', { ic: 'target', right: '4', last: true })}`, 'In Settings, a row in its own “Areas” section after Game (value: the number of areas). Route /areas, title “Areas · GritHouse”. “Edit areas” is a text link at the end of the area page only (#159); the rings on Today link only to their area pages. A row on this list opens Edit area.'),
    slice('08', 'Large text, laptop', rules(['Below 15.5em the up/down buttons drop under the name, side by side. The icon grid wraps to fewer columns, each 44px. Laptop: a 560px column in the main area, sidebar with Settings current.']), ''),
    slice('09', 'Restore with 8 areas (#162)', `${L.toastError('Health wasn’t restored', 'You have 8 areas, the most there can be. Delete one, then restore Health.')}`, 'On Recently deleted, Restore stays enabled on an Area row; tapping it at 8 live areas shows this not-saved toast and the row stays. No action link: the reader is already where the retry is.'),
    slice('10', 'Restore with a name now taken (#162)', `${toast2('Health restored', 'Renamed Health 2: you already have a Health.', { undo: false })}`, 'Restored at once, never asked: it takes the first free “&lt;Name&gt; 2”, “&lt;Name&gt; 3”… (within 30 characters, cutting the name if needed) and keeps its habits and goals. Rename it in Edit area. A plain restore: “Health restored” / “Back in Areas”. No Undo on either.'),
  ]),
};

const pickerBoard = {
  file: 'P2-AreaPicker.dc.html', title: 'Area in the habit and goal editors', w: 1200, h: 760, row: 14,
  body: board('Choosing an area', 'Request #149. A habit belongs to at most one area; a goal has its own area field, which starts as its first habit’s. Both pick from the same list.', [
    slice('01', 'The field', `${L.listRow('Area', { right: 'Health', last: true })}`, 'A row like the task editor’s Project: “Area” with the chosen name (or “No area”), opening the picker. Habit editor: right after the icon and colour. Goal editor: after the habits that feed it. Hidden while no area exists.'),
    slice('02', 'The picker', `${h2('Area')}<div style="display: flex; flex-direction: column;">${L.listRow('No area', { chevron: false })}${AREAS.map(([ic, n], i) => L.listRow(n, { ic, chevron: false, right: i === 0 ? icon('check', 18, 2.5) : '' })).join('')}${L.listRow('New area', { ic: 'plus', last: true })}</div>`, 'A sheet (laptop: panel). The chosen row has a tick. “New area” opens the area editor and comes back with it chosen.'),
    slice('03', 'Rules', rules([
      '<b>No area</b> counts in no ring and no area page. Nothing else changes for it.',
      '<b>A goal’s area:</b> a new goal takes the area of the first habit ticked under it, until the user picks one. It shows as a tag beside the status on the goal page and as the first word of a goal’s meta line in Goals (“Health · Consistency · ends 28 Mar”).',
      '<b>Habit rows</b> on Today don’t show the area; the habit editor, the area page and All habits (as the subline’s first part) do.',
      '<b>Laptop and large text:</b> the field is a list row everywhere, its value joining the subline below 15.5em.',
    ]), ''),
  ]),
};

const ringsBoard = {
  file: 'P2-AreaRings.dc.html', title: 'Area rings and the area page: every state', w: 1200, h: 1400, row: 14,
  body: board('Area scores', 'Request #150. Each area’s score this week is its habits against their weekly targets, combined: the mean of each habit’s ticks over its target (capped at its target), covered days not asked. It resets on Monday.', [
    slice('01', '1 to 4 areas', `<div style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px;">${L.ring(80, 'Health', { size: 60 })}${L.ring(75, 'Craft', { size: 60 })}</div>`, 'Always four columns, filled from the left, so a ring keeps its size and place as areas are added.'),
    slice('02', '5 to 8', `<div style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; row-gap: 12px;">${[['Health', 80], ['Craft', 75], ['Mind', 100], ['People', 40], ['Money', 50], ['Home', 0]].map(([n, v]) => L.ring(v, n, { size: 60, color: v === 100 ? c('signal') : c('ink') })).join('')}</div>`, 'A second row of four. Never a scroll. The whole block is one link per ring (each opens its area page).'),
    slice('03', 'Nothing due, 0, 100', `<div style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px;"><div style="display: flex; flex-direction: column; align-items: center; gap: 6px;"><div style="width: 60px; height: 60px; border-radius: 50%; border: 6px solid ${c('track')}; box-sizing: border-box; display: flex; align-items: center; justify-content: center; font-weight: 800;">–</div><span style="font-size: 12px; font-weight: 600;">People</span></div>${L.ring(0, 'Home', { size: 60 })}${L.ring(100, 'Mind', { size: 60, color: c('signal') })}</div>`, 'No habit due this week: an empty track with “–” (name “People, nothing due this week”). 0 shows 0 on the empty track. 100 fills with the accent, as now.'),
    slice('04', 'None, hidden, loading', rules([
      '<b>No areas:</b> the row is hidden; Today has no prompt for it. Areas start in Settings.',
      '<b>Hidden by the user</b> (P2-Customize): the section is “Area scores”.',
      '<b>Loading:</b> part of Today’s own load (derived on the device); never a placeholder ring.',
    ]), ''),
    slice('05', '320px at 200%', `<div style="width: 240px; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px;">${L.ring(80, 'Health', { size: 60 })}${L.ring(75, 'Craft and code', { size: 60 })}</div>`, 'Below 20em the grid goes to two columns; the ring stays 60px, names wrap under it (centred, whole words).'),
    slice('06', 'Laptop', rules(['On L2-Today the rings row sits under the level line in the main column, up to 8 in one row (eight columns), the same 60px rings.']), ''),
    slice('07', 'Area page: no habits', `${p('No habits in Health yet. Pick Health in a habit’s editor to count it here.')}${L.btnText('All habits', { href: 'P1-Habits.dc.html' })}`, 'In place of “Making up the score” and the squares. The ring shows “–”.'),
    slice('08', 'Area page: which habits', rules([
      'Live habits in the area. Archived and deleted ones aren’t listed or counted (from their archive or delete day).',
      'A habit added or with its schedule changed mid-week is asked only for the days it existed and was due (as a goal’s cut week): “2 of 2” on a Thursday start.',
      'Quantity habits (M11): their amount against the weekly amount, “38 of 56 glasses”.',
      'A covered day: the line from P2-FrozenDay 03 under the list.',
    ]), ''),
    slice('09', 'Last 6 weeks', `<div class="num" style="display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 4px; text-align: center;">${[null, null, 55, '–', 84, 80].map((v, i) => `<div style="display: flex; flex-direction: column; gap: 4px;"><span style="height: 36px; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700; ${v === null ? `border: 1px dashed ${c('rule')}; color: ${c('muted')};` : v === '–' ? `border: 1px solid ${c('ink')}; color: ${c('muted')};` : i === 5 ? `background: ${c('ink')}; color: ${c('inv')};` : `border: 1px solid ${c('ink')};`}">${v === null ? '' : v}</span><span style="font-size: 10px; color: ${c('muted')};">${['26 Oct', '2 Nov', '9 Nov', '16 Nov', '23 Nov', 'Now'][i]}</span></div>`).join('')}</div>`, 'Weeks before the area existed are empty dashed squares, keeping six places. A week after it existed with nothing due (#162) is a solid square with “–” in muted text, as the ring; its name “Week of 16 Nov, nothing due”. Current week in ink.'),
    slice('10', 'Address, title, Help (#159)', rules([
      'Route <b>/areas/&lt;id&gt;</b> (the area’s id). Page title “Health · GritHouse” (the area’s name). Top bar Back “Today” on phone.',
      'Help’s entry is “Area page”. The page’s Help button sits in the title row on laptop only (L2-Area); on phone Help is in More.',
      'The list and editors stay at /areas, /areas/new and /areas/&lt;id&gt;/edit.',
    ]), ''),
    slice('11', 'Edit areas', `<div style="display: flex;">${L.btnText('Edit areas', { href: 'P2-Areas.dc.html' })}</div>`, 'After “Last 6 weeks”, left-aligned, 44px tall: the only link to Areas from the page. Today’s rings row has no link of its own beside the rings.'),
    slice('12', 'Deleted or unknown', `${h2('This area was deleted.')}${p('“Health” is in Recently deleted for 23 more days. Restore it to bring it back.', 'font-size: 14px;')}${L.btnPrimary('Open Recently deleted', { ic: null })}`, 'The Not found pattern (P1-NotFoundStates). Deleted while open, on this device or another: the page swaps to this. Unknown id: “This area isn’t here.” / “It may have been deleted for good, or it belongs to another account.” → “Go to Today”. Page title “Not found · GritHouse”.'),
  ]),
};

const SIDE = [['Today', 'home', 'L2-Today.dc.html'], ['Goals', 'flag', 'L1-Goals.dc.html'], ['Tasks', 'list', 'L2-Tasks.dc.html'], ['Journal', 'pen', 'L2-Journal.dc.html'], ['Results', 'chart', 'L1-Results.dc.html'], ['Reminders', 'bell', 'L2-Reminders.dc.html'], ['Settings', 'gear', 'L1-Settings.dc.html']];
const { HC } = require('./data.js');
const SCORE = [['Workout', HC.clay, '2 of 3', 67], ['Stretch, 10 min', HC.moss, '4 of 7', 57], ['Lights out by 11', HC.slate, '5 of 5', 100], ['Drink water', HC.teal, '38 of 56', 68]];
const lapArea = {
  file: 'L2-Area.dc.html', title: 'Area page · laptop', w: 1280, h: 940, row: 14, expand: true,
  body: `<div style="display: flex; flex-wrap: wrap; flex-grow: 1; align-items: stretch;">
  ${L.sidebar('Today', SIDE).replace('<a href="L1-Results.dc.html"', `<span aria-hidden="true" style="height: 1px; background: ${c('rule')}; margin: 8px 12px;"></span><a href="L1-Results.dc.html"`)}
  <main style="flex: 999 1 560px; min-width: 0; padding: 32px 40px; display: flex; flex-direction: column; gap: 24px;">
    ${L.backLink('Today', 'L2-Today.dc.html')}
    ${L.lapHead(label('This week · resets Monday', `color: ${c('muted')};`), 'Health')}
    <div style="max-width: 640px; display: flex; flex-direction: column; gap: 24px;">
      <div style="display: flex; align-items: center; gap: 24px;">${L.ring(80, 'Health', { size: 112, sw: 10 })}${p('Your habits in Health against their weekly targets, combined. 100 means every target in this area was hit.', 'font-size: 15px;')}</div>
      <div style="display: flex; flex-direction: column;">${sectionHead('Making up the score')}${SCORE.map(([n, col, v, pc], i) => `<div style="display: flex; flex-direction: column; gap: 6px; padding: 12px 0; ${i < 3 ? `border-bottom: 1px solid ${c('rule')};` : ''}"><div style="display: flex; justify-content: space-between;"><span style="font-size: 15px; font-weight: 600; display: flex; align-items: center; gap: 8px;"><span aria-hidden="true" style="width: 8px; height: 8px; background: ${col};"></span>${n}</span><span class="num" style="font-size: 13px; color: ${c('muted')};">${v}</span></div>${L.bar(pc, { h: 3 })}</div>`).join('')}</div>
      <div style="display: flex; flex-direction: column; gap: 8px;">${sectionHead('Last 6 weeks')}<div class="num" style="display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 6px; text-align: center;">${[62, 71, 90, 55, 84, 80].map((v, i) => `<div style="display: flex; flex-direction: column; gap: 4px;"><span style="height: 44px; display: flex; align-items: center; justify-content: center; font-size: 15px; font-weight: 700; ${i === 5 ? `background: ${c('ink')}; color: ${c('inv')};` : `border: 1px solid ${c('ink')};`}">${v}</span><span style="font-size: 12px; color: ${c('muted')};">${['26 Oct', '2 Nov', '9 Nov', '16 Nov', '23 Nov', 'Now'][i]}</span></div>`).join('')}</div></div>
      <div style="display: flex;">${L.btnText('Edit areas', { href: 'P2-Areas.dc.html' })}</div>
    </div>
  </main>
</div>`,
};

const answers = {
  file: 'P2-AreaAnswers.dc.html', title: 'Areas and freezes: behaviours confirmed', w: 1200, h: 1260, row: 14,
  body: board('Behaviours confirmed', 'Requests #161 (e)–(j), #163 (a)–(g) and #164 (a)–(e). Small rules met while building areas and freezes.', [
    slice('e', 'The prompt’s ×', rules(['Hides that day’s prompt on this device only, for good (not synced). Another device can still offer it; the next coverable day still shows here.']), ''),
    slice('f', 'Judging a perfect week', rules(['Once, for the week that just closed, whenever Today opens or its data changes while that week is inside the 7-day logging window. One earn event per week, whatever the devices; a later edit never takes it back (as XP).']), ''),
    slice('g', 'At 3', rules(['No event. The toast “Last week was perfect” / “Your freezes are full: you have 3.” shows once per device for that week (P2-FreezeStates 02).']), ''),
    slice('h', 'Undo on “Friday is covered”', rules(['Appends an “unspent” event cancelling that spend; the balance goes back up and the day can be covered again.']), ''),
    slice('i', 'A goal’s area', rules(['“First ticked habit” is the first checked in “Habits that feed it”, in list order. The area follows it until the user picks one in the field; after that it never changes by itself.']), ''),
    slice('j', 'Where taps go', rules(['A row on the Areas list opens Edit area. A ring on Today opens its area page. “Edit areas” on the area page opens Areas.']), ''),
    slice('163a', 'Area restored', `${toast2('Health restored', 'Back in Areas', { undo: false })}`, 'From Recently deleted, as P2-AreaStates 10 (name taken: “Renamed Health 2: you already have a Health.”). No Undo.'),
    slice('163b', 'Covered day’s name in the strip', rules(['The usual name with the covered part after the count: “Fri 4 December, 1 of 2 done, covered by a freeze”, then “, selected” when it is. P2-FrozenDay 01’s “Friday 4, covered by a freeze” was shorthand for that.']), ''),
    slice('163c', 'Where the freeze Help goes', rules(['In Today’s Help, after Today’s own answers, as long as the Freezes section shows on Today (Game layer on, not hidden in Customize). The freeze sheet has no Help button.']), ''),
    slice('163d', 'Game layer off', rules(['A perfect week still earns, silently: no toast, then or later. Turning the Game layer back on shows the balance as it is, with no catch-up toast.']), ''),
    slice('163e', '“Making up the score” rows', rules(['Not links: a row only reports. Habits change in All habits (or from Today).', 'A habit archived this week isn’t listed or counted this week at all. Past weeks’ squares keep the scores they had.']), ''),
    slice('163f', 'The area on the goal page', `<div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">${L.statusTag('In progress')}<span style="display: inline-flex; align-items: center; gap: 4px; font-size: 13px; font-weight: 600;">${icon('sun', 14, 2)}Health</span></div>`, 'After the status tag, 10px apart: the area’s icon (14px) and name, 13px 600, ink, no border, so it never reads as a second status. Not a link. No area: nothing shown.'),
    slice('164a', 'Area page title row', rules(['The shared title row on both sizes: kicker “This week · resets Monday” above the H1, then the ring (112px) beside the definition line. P2-Area is redrawn so.']), ''),
    slice('164b', 'A habit asked nothing this week', rules(['Every due day covered, or it began after this week’s due days: not listed and not in the score. If that leaves nothing, the ring shows “–”.']), ''),
    slice('164c', 'Picker at 8 areas', `${small('You have 8 areas, the most there can be.')}`, 'In place of the “New area” row, at the end of the picker list: plain text, not a button.'),
    slice('164d', 'Week labels', rules(['Each square’s Monday date (“26 Oct”), the current week “Now”, on phone and laptop. P2-AreaRings 09 now matches.']), ''),
    slice('164e', 'A deleted area on a habit', rules(['Shown nowhere: All habits’ subline starts at the schedule, the editor field reads “No area”. Restoring the area brings it back everywhere.']), ''),
    slice('163g', 'Edit area’s Back', rules(['Top bar Back “Areas”, to the list. Save and Delete go back to Areas too (with their toasts). Opened from the picker’s “New area”: Back carries the title of the editor it came from (“New habit”, “Edit goal”…), and Create returns to that editor with the area chosen.']), ''),
  ]),
};

module.exports = [freezeStates, frozenDay, areasScreen, areaStates, pickerBoard, ringsBoard, lapArea, answers];
