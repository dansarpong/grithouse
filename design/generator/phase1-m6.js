// Answers to design requests #81–#86 (M6 results, export). Row 16 of the Phase 1 page.
const L = require('./lib.js');
const { HC } = require('./data.js');
const { c, icon, label, LABEL, h1, h2, p, small, sectionHead, SIDE_P1 } = L;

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

const navBtn = (dir, off) => `<button aria-label="${dir === 'L' ? 'Previous week' : 'Next week'}" ${off ? 'aria-disabled="true"' : ''} style="width: 44px; height: 44px; border: 2px solid ${off ? c('rule') : c('ink')}; ${dir === 'R' ? 'margin-left: -2px;' : ''} background: transparent; color: ${off ? c('muted') : c('ink')}; display: flex; align-items: center; justify-content: center;">${icon(dir === 'L' ? 'chevL' : 'chevR', 20, 2)}</button>`;
const head = (range, title, { prevOff = false, nextOff = false, size = 44 } = {}) => `<div style="display: flex; justify-content: space-between; align-items: flex-end; gap: 12px;"><div style="display: flex; flex-direction: column; gap: 4px; min-width: 0;">${label(range, `color: ${c('muted')};`)}${h1(title, size)}</div><div style="display: flex; flex: none;">${navBtn('L', prevOff)}${navBtn('R', nextOff)}</div></div>`;
const summary = (lbl, big, line) => `<div style="background: ${c('ink')}; color: ${c('inv')}; padding: 16px; display: flex; flex-direction: column; gap: 6px;"><span style="${LABEL}">${lbl}</span><span class="num" style="font-size: 36px; font-weight: 800; letter-spacing: -0.03em; line-height: 1;">${big}</span><span style="font-size: 14px; line-height: 1.4;">${line}</span></div>`;
const resRow = (n, color, logged, hit, linked, last = false) => `<div style="display: grid; grid-template-columns: minmax(0, 1fr) 3.5em 4.5em; gap: 8px; align-items: center; padding: 11px 0; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`}">
  <div style="display: flex; flex-direction: column; gap: 3px; min-width: 0;"><span style="font-size: 15px; font-weight: 600; display: flex; align-items: center; gap: 8px;"><span aria-hidden="true" style="width: 8px; height: 8px; background: ${color}; flex-shrink: 0;"></span>${n}</span><span style="font-size: 12px; color: ${c('muted')};">${linked}</span></div>
  <span class="num" style="font-size: 15px; font-weight: 700; text-align: right;">${logged}</span>
  <span style="font-size: 12px; font-weight: 600; text-align: right; color: ${hit === 'Hit' ? c('ink') : c('muted')};">${hit === 'Hit' ? `<span style="display: inline-flex; align-items: center; gap: 4px;">${icon('check', 14, 3)}Hit</span>` : hit}</span>
</div>`;
const tableHead = `<div style="display: grid; grid-template-columns: minmax(0, 1fr) 3.5em 4.5em; gap: 8px; border-bottom: 2px solid ${c('ink')}; padding: 4px 0 6px;">${label('Habit')}${label('Days', 'text-align: right;')}${label('Target', 'text-align: right;')}</div>`;
const footer = (line) => `<div style="display: flex; gap: 10px; align-items: center; border-top: 1px solid ${c('rule')}; padding-top: 12px;">${line ? `${icon('star', 18, 2)}<span style="flex-grow: 1; font-size: 13px; color: ${c('ink2')};">${line}</span>` : '<span style="flex-grow: 1;"></span>'}${L.btnText('Export', { href: 'P1-Settings.dc.html' })}</div>`;
const moodWeek = (vals) => `<div style="display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px;">${vals.map(([d, v]) => `<div style="display: flex; flex-direction: column; align-items: center; gap: 4px;"><span class="num" style="width: 100%; height: 40px; display: flex; align-items: center; justify-content: center; font-size: 15px; font-weight: 700; ${v ? `background: ${c('ink')}; color: ${c('inv')};` : `border: 1px dashed ${c('muted')}; color: ${c('muted')}; box-sizing: border-box;`}">${v || '–'}</span><span style="font-size: 11px; color: ${c('muted')};">${d}</span></div>`).join('')}</div>`;
const MOOD = [['M', 3], ['T', 4], ['W', 4], ['T', 2], ['F', 4], ['S', 5], ['S', 0]];
const plainLine = (a, b) => `<div style="display: flex; flex-direction: column; gap: 4px; padding: 14px 0; border-bottom: 1px solid ${c('rule')};"><span style="font-size: 16px; font-weight: 600;">${a}</span><span style="font-size: 14px; color: ${c('muted')}; line-height: 1.4;">${b}</span></div>`;

// ---------- #81–#83 results states ----------
const resultsStates = {
  file: 'P1-ResultsStates.dc.html', title: 'Results: which week, edge cases, footer', w: 1200, h: 1780, row: 16,
  body: board('Results states', 'Requests #81–#83. Results looks back at finished days only, and a week is reviewed once. Nothing on it reads as a miss: “2 short”, never “failed”, never red.', [
    slice('01', 'Which week opens', `${head('30 November – 6 December', 'This week', { nextOff: true })}${head('23 – 29 November', 'Last week', { nextOff: true })}${head('9 – 15 November', '3 weeks ago')}`, 'On a Sunday, Results opens on the week ending today, titled “This week” (it is the week the banner means). Monday to Saturday it opens on the week that ended last Sunday, “Last week”. Older weeks: “2 weeks ago”, “3 weeks ago”… The newest week Results can show is the one it opens on: there is no part-week view (Today covers it).'),
    slice('02', 'Previous and Next at the ends', `${head('23 – 29 November', 'Last week', { nextOff: true })}${head('5 – 11 October', '8 weeks ago', { prevOff: true })}`, 'Next on the newest week and Previous on the first week with a habit in it look muted (rule-coloured border, muted chevron) and carry aria-disabled="true". They stay in the Tab order, 44px; activating one does nothing.'),
    slice('03', 'Date label', rules([
      'Same month: “23 – 29 November”.',
      'Across months: “30 November – 6 December”.',
      'Year only when either end is outside the current year: “29 December 2025 – 4 January 2026”.',
      'Month names in full; an en dash with spaces.',
    ]), ''),
    slice('04', 'No linked habit that week', `${summary('Your week', '2 of 3', 'habits hit their weekly target.')}`, 'The block stays, counting every habit instead of linked ones, under the label “Your week”, with no goal sentence. With linked habits it is the board’s block: “A goal-consistent week” when every linked habit hit, otherwise “Linked habits”.'),
    slice('05', 'No habit ran that week', `${tableHead}${plainLine('No habits ran that week.', 'Weeks before your first habit, or when every habit was paused, have nothing to count.')}`, 'The summary block is left out; the table head stays with this line under it. A habit archived later still shows in the weeks it ran (its row reads as any other); a deleted one doesn’t.'),
    slice('06', 'Wording', rules([
      'Singular: “1 of 1 linked habit hit its weekly target.” and “0 of 1 linked habit hit its weekly target.” Plural: “3 of 4 linked habits hit their weekly target.”',
      'One sentence per goal moved, goals in the order they were linked: “Workout moved Get fit by March from 16 to 19. Read 20 pages moved Read 5 nights a week from 2 to 3.”',
      'Two habits, one goal: “Workout and Stretch moved Get fit by March from 16 to 19.” Three or more: “Workout, Stretch and Run moved…”.',
      'At most three sentences; then “2 more goals moved.” No goal moved: no sentence.',
      'A habit feeding several goals names the goal linked first in its row, as on Today.',
    ]), ''),
    slice('07', 'Mood note', `${sectionHead('Mood', '6 of 7 days')}${moodWeek(MOOD)}${small('Average 3.7 (Good).')}`, 'The note is the week’s average to one decimal, then the word for the nearest whole value. The “on the days you worked out” half is dropped: a week is too few days to claim a pattern. No mood logged: the section shows seven dashed cells and “No mood logged this week.”'),
    slice('08', 'Footer', `${footer('Reviewed on Sunday · +25 XP')}${footer('Reviewed on Tuesday')}${footer('')}`, 'Reviewed: the day it was reviewed, and “+25 XP” only with the game on (second line: game off, reviewed late). Not reviewed (any older week): no line, Export stays at the right.'),
    slice('09', 'Today after the review', `${label('Sunday, before the review')}${L.banner('chart', 'It’s Sunday. Your week is ready to review.', { action: 'Review', href: 'P1-Results.dc.html', tone: 'signal' })}${label('After the review')}${L.levelSubtle()}`, 'The Sunday banner shows on Today only on a Sunday and only until that week is reviewed. Once Results has recorded the review it is gone for the rest of the day, on every device after sync.'),
    slice('', 'Rules', rules([
      '<b>Review.</b> Opening a week’s Results from its Sunday through the following Saturday records its review: +25 XP, once per week, never taken back. On Monday to Saturday that is the week Results opens on, so a missed Sunday can still be reviewed. Older weeks can be read but not reviewed.',
      '<b>Loading.</b> The title row and the buttons render at once. The rest of the week appears when it is read, with no spinner and no skeleton (it takes milliseconds). Stepping keeps the old week on screen until the new one is ready, then swaps title and content together.',
      '<b>Habits listed.</b> Every habit scheduled that week and not deleted, in Today’s order.',
    ]), ''),
  ]),
};

// ---------- #84 laptop results ----------
const lapResults = {
  file: 'L1-Results.dc.html', title: 'Results · laptop', w: 1280, h: 900, row: 16, expand: true,
  body: `<div style="display: flex; flex-wrap: wrap; flex-grow: 1; align-items: stretch;">
  ${L.sidebar('Results', SIDE_P1)}
  <main style="flex: 999 1 560px; min-width: 0; padding: 32px 40px; display: flex; flex-direction: column; gap: 28px;">
    <div style="display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; border-bottom: 2px solid ${c('ink')}; padding-bottom: 12px;"><div style="display: flex; flex-direction: column; gap: 4px;">${label('30 November – 6 December', `color: ${c('muted')};`)}${h1('This week', 56)}</div><div style="display: flex; align-items: center; gap: 16px;"><div style="display: flex;">${navBtn('L', false)}${navBtn('R', true)}</div>${L.helpBtnSimple()}</div></div>
    <div style="display: flex; flex-wrap: wrap; gap: 40px; align-items: flex-start;">
      <div style="flex: 3 1 480px; min-width: 0; max-width: 720px; display: flex; flex-direction: column; gap: 20px;">
        ${summary('A goal-consistent week', '3 of 4', 'linked habits hit their weekly target. Workout moved Get fit by March from 16 to 19.')}
        <div style="display: flex; flex-direction: column;">${tableHead}
          ${resRow('Workout', HC.clay, '3/3', 'Hit', '→ Get fit by March')}
          ${resRow('Code for an hour', HC.indigo, '4/4', 'Hit', '→ Ship GritHouse Phase 1')}
          ${resRow('Read 20 pages', HC.plum, '3/5', '2 short', '→ Read 5 nights a week')}
          ${resRow('Lights out by 11', HC.slate, '5/5', 'Hit', '→ Sleep before 11')}
          ${resRow('Stretch, 10 min', HC.moss, '4/7', '3 short', 'Not linked to a goal', true)}
        </div>
      </div>
      <aside style="flex: 2 1 300px; min-width: 0; max-width: 400px; display: flex; flex-direction: column; gap: 28px;">
        <div style="display: flex; flex-direction: column; gap: 10px;">${sectionHead('Mood', '6 of 7 days')}${moodWeek(MOOD)}${small('Average 3.7 (Good).')}</div>
        ${footer('Reviewed on Sunday · +25 XP')}
      </aside>
    </div>
  </main>
</div>`,
};

// ---------- #85 export ----------
const busyBtn = (t) => `<button aria-busy="true" style="min-height: 48px; width: 100%; box-sizing: border-box; background: transparent; color: ${c('ink')}; border: 2px solid ${c('ink')}; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 15px; font-weight: 600;">${icon('sync', 18, 2)}${t}</button>`;
const offBtn = (t) => `<button aria-disabled="true" style="min-height: 48px; width: 100%; box-sizing: border-box; background: transparent; color: ${c('muted')}; border: 2px solid ${c('rule')}; font-size: 15px; font-weight: 600;">${t}</button>`;
const exportRow = (btns, extra = '') => `<div style="display: flex; flex-direction: column; gap: 8px; padding: 12px 0; border-bottom: 1px solid ${c('rule')};"><span style="display: flex; align-items: center; gap: 12px; font-size: 15px; font-weight: 600;">${icon('download', 20, 2)}Export everything</span>${extra}<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px;">${btns}</div></div>`;
const toast2 = (title, line) => L.toast(`<span style="font-size: 14px; font-weight: 700;">${title}</span><span class="num" style="font-size: 13px;">${line}</span>`, { xp: null, undo: false });
const exportStates = {
  file: 'P1-ExportStates.dc.html', title: 'Export: preparing, ready, failed', w: 1200, h: 900, row: 16,
  body: board('Export states', 'Request #85. Export is made on the device from what is stored there, so it works offline and needs no connection message.', [
    slice('01', 'Preparing', exportRow(`${busyBtn('Preparing…')}${offBtn('CSV')}`), 'The tapped button reads “Preparing…” with the sync icon, aria-busy="true"; the other is aria-disabled until it finishes. A second tap does nothing. Long histories take a moment; nothing else on the screen waits.'),
    slice('02', 'Ready', `${exportRow(`${L.btnSecondary('JSON', { full: true })}${L.btnSecondary('CSV', { full: true })}`)}${toast2('Export ready', 'grithouse-2026-12-06.json')}`, 'The file goes to the browser’s own download (or share sheet on a phone), and a plain toast names it: “Export ready” / the file name. No Undo, the usual hold. CSV: grithouse-2026-12-06-csv.zip.'),
    slice('03', 'Failed', exportRow(`${L.btnSecondary('JSON', { full: true })}${L.btnSecondary('CSV', { full: true })}`, L.banner('alert', 'The export couldn’t be made: GritHouse couldn’t read your data on this device. Tap JSON or CSV to try again.')), 'A banner directly above the buttons (the controls that retry), role="alert". It clears on the next tap. Storage that can’t be read at all shows DataError instead, as everywhere.'),
    slice('04', 'What’s in the files', rules([
      '<b>Everything stored on the device</b>, including records deleted in the last 30 days (with their deleted date), so the export is complete. Purged records aren’t there to export.',
      '<b>JSON:</b> one file, one array per table.',
      '<b>CSV:</b> a zip with one CSV per table (habits.csv, checkins.csv, goals.csv, goal_links.csv, mood.csv, …), each with its own columns, so every file opens cleanly in a spreadsheet. Never one CSV with a table column.',
      'File names carry the device’s date: grithouse-YYYY-MM-DD.json, grithouse-YYYY-MM-DD-csv.zip.',
    ]), ''),
    slice('05', 'Large text', rules([
      'At 320px and 200% text the two buttons stack, JSON above CSV, full width (below 15.5em of row width they stack, as a list row’s value joins its subline).',
      '“Preparing…” fits a full-width button at 200%; it never shortens.',
    ]), ''),
    slice('', 'Rules', rules([
      'Offline makes no difference: no connection message on export, ever. “Export needs a connection” is retired.',
      'The Export link in the Results footer goes to Settings › Your data, focused on this row.',
    ]), ''),
  ]),
};

// ---------- #87 table reflow ----------
const frame200 = (inner) => `<div style="display: flex; flex-direction: column; gap: 6px;"><span class="num" style="font-size: 12px; color: ${c('muted')};">320 px wide · 200% text</span><div style="width: 320px; box-sizing: border-box; border: 1px dashed ${c('muted')}; padding: 20px; display: flex; flex-direction: column;">${inner}</div></div>`;
const bigRow = (n, color, logged, hit, linked, last = false) => `<div style="display: grid; grid-template-columns: 16px minmax(0, 1fr); column-gap: 12px; padding: 16px 0; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`}">
  <span aria-hidden="true" style="width: 16px; height: 16px; background: ${color}; margin-top: 13px;"></span>
  <div style="display: flex; flex-direction: column; gap: 6px; min-width: 0;"><span style="font-size: 30px; font-weight: 600; line-height: 1.3;">${n}</span><span style="font-size: 24px; color: ${c('muted')}; line-height: 1.35;">${linked}</span><span class="num" style="font-size: 26px; line-height: 1.35;"><b>${logged}</b> days · ${hit === 'Hit' ? `<span style="font-weight: 600;">${icon('check', 20, 3)} Hit</span>` : `<span style="color: ${c('muted')}; font-weight: 600;">${hit}</span>`}</span></div>
</div>`;
const smallRow = (n, color, logged, hit, linked, last = false) => `<div style="display: grid; grid-template-columns: 8px minmax(0, 1fr); column-gap: 8px; padding: 11px 0; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`}">
  <span aria-hidden="true" style="width: 8px; height: 8px; background: ${color}; margin-top: 7px;"></span>
  <div style="display: flex; flex-direction: column; gap: 3px; min-width: 0;"><span style="font-size: 15px; font-weight: 600;">${n}</span><span style="font-size: 12px; color: ${c('muted')};">${linked}</span><span class="num" style="font-size: 13px;"><b>${logged}</b> days · ${hit === 'Hit' ? `<b>${icon('check', 12, 3)} Hit</b>` : `<span style="color: ${c('muted')}; font-weight: 600;">${hit}</span>`}</span></div>
</div>`;
const resultsReflow = {
  file: 'P1-ResultsReflow.dc.html', title: 'Results table: large text and narrow widths', w: 1200, h: 1160, row: 16,
  body: board('Results table reflow', 'Request #87. The table keeps its three columns while it is at least 18em wide. Below that each habit becomes one stacked row and the header goes. The switch is a container query on the table’s em width, never the text.', [
    slice('01', '18em and wider: columns', `${tableHead}${resRow('Code for an hour', HC.indigo, '4/4', 'Hit', '→ Ship GritHouse Phase 1')}${resRow('Read 20 pages', HC.plum, '4/5', '1 short', '→ Read 5 nights a week', true)}`, 'Days and Target are em-wide (3.5em and 4.5em), so they grow with the text instead of squeezing the name. A goal line that wraps breaks only between words; a short last word (“1”) on its own line is fine.'),
    slice('02', 'Below 18em: stacked', `<div style="width: 220px;">${smallRow('Code for an hour', HC.indigo, '4/4', 'Hit', '→ Ship GritHouse Phase 1')}${smallRow('Read 20 pages', HC.plum, '4/5', '1 short', '→ Read 5 nights a week', true)}</div>`, 'Name on its own line at full width, the goal line under it, then “4/5 days · Hit” (tick) or “4/5 days · 1 short” (muted). The word “days” replaces the hidden header. Same at 100% text on a narrow screen.'),
    slice('03', 'At 320 · 200%', frame200(`${bigRow('Code for an hour', HC.indigo, '4/4', 'Hit', '→ Ship GritHouse Phase 1')}${bigRow('Read 20 pages', HC.plum, '4/5', '1 short', '→ Read 5 nights a week', true)}`), 'The colour square sits in its own 1em column, top-aligned to the name’s first line (margin-top from the line height, not centred), so wrapped lines line up with the name.'),
    slice('', 'Rules', rules([
      '<b>Switch:</b> `container-type: inline-size` on the table box; columns at 18em and wider, stacked below. 18em is the board’s reflow rule; it is the table’s width, not the screen’s, so the laptop table (max 720px) stays in columns.',
      '<b>Header:</b> below 18em the Habit / Days / Target row is display: none, so it is gone from the accessibility tree too. Each row reads in order: name, goal, days, target.',
      '<b>Words:</b> names and goal lines wrap at spaces only (`overflow-wrap: break-word` for a word wider than the row). “4/5” never splits.',
      '<b>Empty skeleton</b> (P1-ResultsEmpty) follows the same switch: below 18em the dashed rows show one bar per line.',
    ]), ''),
  ]),
};

// ---------- #88 laptop empty ----------
const skel = `<div aria-hidden="true" style="display: flex; flex-direction: column; color: ${c('muted')};">
  <div style="display: grid; grid-template-columns: minmax(0, 1fr) 58px 62px; gap: 8px; border-bottom: 1px dashed ${c('muted')}; padding: 4px 0 6px;">${label('Habit')}${label('Days', 'text-align: right;')}${label('Target', 'text-align: right;')}</div>
  ${[0, 1, 2].map(() => `<div style="display: grid; grid-template-columns: minmax(0, 1fr) 58px 62px; gap: 8px; padding: 14px 0; border-bottom: 1px dashed ${c('muted')};"><span style="height: 10px; width: 60%; background: ${c('track')};"></span><span style="height: 10px; width: 28px; justify-self: end; background: ${c('track')};"></span><span style="height: 10px; width: 36px; justify-self: end; background: ${c('track')};"></span></div>`).join('')}
</div>`;
const lapResultsEmpty = {
  file: 'L1-ResultsEmpty.dc.html', title: 'Results · nothing yet, laptop', w: 1280, h: 800, row: 16, expand: true,
  body: `<div style="display: flex; flex-wrap: wrap; flex-grow: 1; align-items: stretch;">
  ${L.sidebar('Results', SIDE_P1)}
  <main style="flex: 999 1 560px; min-width: 0; padding: 32px 40px; display: flex; flex-direction: column; gap: 28px;">
    <div style="display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; border-bottom: 2px solid ${c('ink')}; padding-bottom: 12px;"><div style="display: flex; flex-direction: column; gap: 4px;">${label('30 November – 6 December', `color: ${c('muted')};`)}${h1('Results', 56)}</div>${L.helpBtnSimple()}</div>
    <div style="max-width: 560px; display: flex; flex-direction: column; gap: 16px;">
      ${h2('Nothing to count yet.')}
      ${p('Each week, this shows how every habit did against its weekly target, Monday to Sunday. Your first check-in starts it.')}
      ${skel}
      <div>${L.btnSecondary('Go to Today', { href: 'L1-Today.dc.html', full: false, extra: 'display: inline-flex;' })}</div>
    </div>
  </main>
</div>`,
};

module.exports = [resultsStates, lapResults, exportStates, resultsReflow, lapResultsEmpty];
