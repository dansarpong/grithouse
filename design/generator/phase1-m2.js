// Answers to design requests #19–#23 (M2). Row 9 of the Phase 1 page.
const L = require('./lib.js');
const { HC, HABITS, weekLabel } = require('./data.js');
const { c, icon, label, LABEL, h1, h2, p, small, sectionHead, phone, topBar } = L;

const wideHead = (title, sub) => `<div style="display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; border-bottom: 2px solid ${c('ink')}; padding-bottom: 14px;">
  ${h1(title, 48, 'letter-spacing: -0.04em;')}<span style="font-size: 14px; color: ${c('ink2')}; max-width: 560px; text-align: right; line-height: 1.45;">${sub}</span>
</div>`;
const slice = (n, title, inner, note) => `<div style="display: flex; flex-direction: column; gap: 10px; min-width: 0;">
  <span style="${LABEL}"><span class="num">${n}</span> · ${title}</span>
  <div style="border: 1px solid ${c('rule')}; padding: 16px; display: flex; flex-direction: column; gap: 14px;">${inner}</div>
  ${note ? p(note, 'font-size: 13px;') : ''}
</div>`;
const grid3 = (cells) => `<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 32px; align-items: start;">${cells.join('')}</div>`;
const { SIDE_P1 } = L;
const rowOf = (h, over = {}) => Object.assign({ name: h.name, color: h.color, cue: h.cue, week: weekLabel(h), done: h.done, goal: h.goal, unlinked: h.unlinked }, over);
const toast2 = (title, line) => L.toast(`<span style="font-size: 14px; font-weight: 700;">${title}</span><span class="num" style="font-size: 13px;">${line}</span>`, { xp: null });
const errLine = (id, msg) => `<span id="${id}" style="display: flex; gap: 6px; align-items: flex-start; font-size: 13px; font-weight: 600; line-height: 1.35;">${icon('alert', 16, 2, 'margin-top: 1px;')}${msg}</span>`;

// ---------- habit editor parts ----------
const ICONS8 = ['flag', 'book', 'pen', 'target', 'sun', 'moon', 'repeat', 'star'];
const pickers = `<div style="display: flex; flex-direction: column; gap: 8px;">
  <span style="font-size: 13px; font-weight: 600;">Icon and colour</span>
  <div role="group" aria-label="Icon" style="display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 4px;">${ICONS8.map((ic, i) => `<button aria-label="${ic}" aria-pressed="${i === 2}" style="height: 40px; border: 2px solid ${i === 2 ? c('ink') : c('rule')}; background: ${i === 2 ? c('ink') : 'transparent'}; color: ${i === 2 ? c('inv') : c('ink')}; display: flex; align-items: center; justify-content: center; padding: 0;">${icon(ic, 18, 2)}</button>`).join('')}</div>
  <div role="group" aria-label="Colour" style="display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px;">${['clay', 'indigo', 'plum', 'slate', 'moss', 'teal', 'ochre'].map((k, i) => `<button aria-label="${k}" aria-pressed="${i === 1}" style="height: 40px; border: 2px solid ${i === 1 ? c('ink') : 'transparent'}; background: transparent; padding: 3px; box-sizing: border-box;"><span style="display: block; width: 100%; height: 100%; background: ${HC[k]};"></span></button>`).join('')}</div>
</div>`;
const stepper = (n) => `<div style="display: flex; align-items: center; justify-content: space-between; border: 2px solid ${c('ink')}; padding-left: 12px;"><span class="num" style="font-size: 15px; font-weight: 600;">${n} times a week</span><div style="display: flex;"><button aria-label="Fewer" style="width: 44px; height: 44px; border: 0; border-left: 2px solid ${c('ink')}; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center;">${icon('minus', 18, 2.5)}</button><button aria-label="More" style="width: 44px; height: 44px; border: 0; border-left: 2px solid ${c('ink')}; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center;">${icon('plus', 18, 2.5)}</button></div></div>`;
const DAYS = [['Mon', 'Monday'], ['Tue', 'Tuesday'], ['Wed', 'Wednesday'], ['Thu', 'Thursday'], ['Fri', 'Friday'], ['Sat', 'Saturday'], ['Sun', 'Sunday']];
let dayN = 0;
const dayToggles = (on, err) => {
  const id = 'days-err-' + (++dayN);
  return `<div role="group" aria-label="Days" ${err ? `aria-describedby="${id}"` : ''} style="display: grid; grid-template-columns: repeat(7, minmax(0, 1fr));">${DAYS.map(([s, l], i) => `<button aria-pressed="${on.includes(i)}" aria-label="${l}" style="min-height: 44px; border: ${err ? 3 : 2}px solid ${c('ink')}; ${i ? `margin-left: -${err ? 3 : 2}px;` : ''} background: ${on.includes(i) ? c('ink') : 'transparent'}; color: ${on.includes(i) ? c('inv') : c('ink')}; font-size: 13px; font-weight: 600; padding: 0;">${s}</button>`).join('')}</div>${err ? errLine(id, err) : ''}`;
};
const CAPTION = { 'Daily': 'Every day of the week counts.', 'Times a week': 'Any 4 days count.', 'Set days': 'Only the days you pick count.' };
const EDIT_SUFFIX = ' Changes apply from today; past weeks keep the schedule they had.';
const freq = (sel, { edit = false, days = [0, 1, 2, 3, 4], err = '' } = {}) => {
  const opts = ['Daily', 'Times a week', 'Set days'];
  const control = sel === 'Times a week' ? stepper(4) : sel === 'Set days' ? dayToggles(days, err) : '';
  return `<div style="display: flex; flex-direction: column; gap: 10px;">${L.segmented(opts, opts.indexOf(sel), { lbl: 'How often' })}${control}${small(CAPTION[sel] + (edit ? EDIT_SUFFIX : ''))}</div>`;
};
const goalChecks = `<div style="display: flex; flex-direction: column;">
  ${sectionHead('Counts towards', 'optional')}
  ${[['Ship GritHouse Phase 1', 'Consistency · 5/12 wks', true], ['Get fit by March', 'Total · 19/48', false], ['Read 5 nights a week', 'Consistency · 3/8 wks', false]].map(([n, s, on], i) => `<label style="display: flex; align-items: center; gap: 12px; min-height: 56px; ${i < 2 ? `border-bottom: 1px solid ${c('rule')};` : ''}"><input type="checkbox" ${on ? 'checked' : ''} style="width: 24px; height: 24px; margin: 0; accent-color: ${c('ink')};"><span style="flex-grow: 1; display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 15px; font-weight: 600;">${n}</span><span class="num" style="font-size: 12px; color: ${c('muted')};">${s}</span></span></label>`).join('')}
  <div style="padding-top: 6px;">${L.btnText('+ New goal', { href: 'P1-GoalEditor.dc.html' })}</div>
</div>`;

// ---------- #19 all habits ----------
const SCHEDULE = { workout: '3 times a week', code: '4 times a week', read: '5 times a week', sleep: 'Mon–Fri', stretch: 'Daily' };
const habitLink = (name, color, sub, last) => `<a href="P1-HabitEditor.dc.html" style="display: flex; align-items: center; gap: 12px; min-height: 60px; padding: 8px 0; text-decoration: none; color: ${c('ink')}; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`}">
  <span aria-hidden="true" style="width: 8px; height: 8px; background: ${color}; flex-shrink: 0;"></span>
  <span style="flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 15px; font-weight: 600;">${name}</span><span style="font-size: 13px; color: ${c('muted')};">${sub}</span></span>
  ${icon('chevR', 18, 2)}
</a>`;
const habits = {
  file: 'P1-Habits.dc.html', title: 'All habits', w: 390, h: 844, row: 9,
  body: phone(`
    ${topBar('Today', { back: 'P1-Today.dc.html' })}
    <div style="display: flex; justify-content: space-between; align-items: flex-end;">${h1('Habits', 48)}<a href="P1-HabitEditor.dc.html" aria-label="Add a habit" style="width: 44px; height: 44px; background: ${c('ink')}; color: ${c('inv')}; display: flex; align-items: center; justify-content: center;">${icon('plus', 22, 2.5)}</a></div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Active', String(HABITS.length))}
      ${HABITS.map((h, i) => habitLink(h.name, h.color, `${SCHEDULE[h.id]} · ${h.cue}`, i === HABITS.length - 1)).join('')}
    </div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Archived', '1')}
      ${habitLink('Meditate, 5 min', HC.teal, 'Archived Wed 2 Dec · check-ins kept', true)}
    </div>
    ${small('Archived habits are off Today and the week strip. Their check-ins are kept. Open one to bring it back.')}
  `, { nav: 'Today' }),
};

// ---------- #23 editor states, #19 archive ----------
const editorStates = {
  file: 'P1-HabitEditorStates.dc.html', title: 'Habit editor: schedules, errors, archive', w: 1200, h: 1320, row: 9,
  body: `<div style="padding: 48px 56px; display: flex; flex-direction: column; gap: 32px;">
  ${wideHead('Habit editor states', 'Requests #19, #23. The caption under How often says what counts. Only an existing habit adds the sentence about past weeks. Validate on Save; focus the first invalid field.')}
  ${grid3([
    slice('01', 'Daily · new habit', freq('Daily'), 'No control under the segments.'),
    slice('02', 'Set days · new habit', freq('Set days'), '7 toggles, 44px, joined 2px ink borders, selected = ink fill + aria-pressed. Visible “Mon”, accessible name “Monday”. Starts on Monday to Friday. Order follows Week starts on once it ships.'),
    slice('03', 'Times a week · editing', freq('Times a week', { edit: true }), 'Editing adds “Changes apply from today; past weeks keep the schedule they had.” to every caption.'),
    slice('04', 'Set days · none picked', freq('Set days', { days: [], err: 'Pick at least one day, or choose Daily.' }), 'All days can be switched off; Save then shows this. The group border thickens to 3px.'),
    slice('05', 'Name left empty', L.fieldError('Name', '', 'Give the habit a name, like “Read 20 pages”.', { id: 'hs-name' }), 'Spaces only count as empty. The name is the only required field.'),
    slice('06', 'Editing a habit · foot', `${L.btnPrimary('Save changes', { ic: null })}<div style="display: flex; justify-content: center;">${L.btnText('Archive habit')}</div>`, 'Top bar reads “Edit habit”. “Archive habit” asks nothing: it archives, returns to Today and shows the toast with Undo.'),
    slice('07', 'An archived habit, opened from All habits', `${L.banner('calendar', 'Archived on Wed 2 Dec. It’s off Today; its check-ins are kept.')}${L.btnPrimary('Unarchive habit', { ic: null })}<div style="display: flex; justify-content: center;">${L.btnText('Delete habit')}</div>`, 'Fields above stay editable; Save is replaced by Unarchive, which validates, saves any edits, then unarchives (an invalid field blocks both). “Delete habit” ships with Recently deleted: until then leave it out.'),
    slice('08', 'Toasts', `${toast2('Meditate, 5 min archived', 'Find it in All habits')}${toast2('Meditate, 5 min is back on Today', '1 of 7 this week')}${toast2('Meditate, 5 min deleted', 'Restore it from Recently deleted within 30 days')}`, 'Archive and delete toasts have Undo; unarchive doesn’t need one. No XP chip.'),
    slice('', 'Rules', `<div style="display: flex; flex-direction: column; gap: 8px; font-size: 13px; line-height: 1.45;"><span>Archive and unarchive keep every check-in. An unarchived habit counts from the day it comes back.</span><span>Delete is a tombstone, restorable for 30 days from Recently deleted, so it needs no typed confirmation.</span><span>Only habits are archived here; goals have Achieved and Dropped.</span></div>`, ''),
  ])}
</div>`,
};

// ---------- #20, #21c Today in M2 ----------
const actions = L.habitActions();
const emptyDay = (a, b) => `<div style="padding: 14px 0; display: flex; flex-direction: column; gap: 4px; border-bottom: 1px solid ${c('rule')};"><span style="font-size: 16px; font-weight: 600;">${a}</span><span style="font-size: 14px; color: ${c('muted')}; line-height: 1.4;">${b}</span></div>`;
const todayM2 = {
  file: 'P1-TodayM2.dc.html', title: 'Today: ticks before goals, adding, empty days', w: 1200, h: 900, row: 9,
  body: `<div style="padding: 48px 56px; display: flex; flex-direction: column; gap: 32px;">
  ${wideHead('Today in M2', 'Requests #19, #20, #21. Ticks still say what they moved: before goals exist, that’s the week’s count. Every Today ends its list with the way to add and manage habits.')}
  ${grid3([
    slice('01', 'End of the habit list', `<div style="display: flex; flex-direction: column;">${L.habitRow(rowOf(HABITS[4], { unlinked: false, last: true }))}</div>${actions}${small('Missed a day? Tap it in the week strip to log it: any of the last 7 days. Nothing resets.')}`, 'Phone, laptop and Phase 2 Today alike. Rows stay a tick target only; habits are edited from All habits.'),
    slice('02', 'Tick, before goals', `${L.habitRow(rowOf(HABITS[4], { done: true, unlinked: false, week: '5 of 7 this week', last: true }))}${toast2('Stretch, 10 min done', '5 of 7 this week')}`, 'Title and the new week count, with Undo. No goal line, no unlinked chip, no XP chip until goals and the game ship.'),
    slice('03', 'Weekly target hit, before goals', `${L.habitRow(rowOf(HABITS[0], { done: true, goal: null, week: '3 of 3 this week', last: true }))}${toast2('Weekly target hit', 'Workout · 3 of 3 this week')}`, 'Same case as the full table in components.md, without the goal.'),
    slice('04', 'Nothing due today', `<div style="display: flex; flex-direction: column;">${sectionHead('Habits', '0 today')}${emptyDay('Nothing due today.', 'Your habits are set for other days.')}</div>${actions}`, 'Only set-days habits can leave a day empty; times-a-week habits show every day of their week.'),
    slice('05', 'Past day, nothing scheduled', `<div style="display: flex; flex-direction: column;">${sectionHead('Scheduled that day', '0')}${emptyDay('Nothing was scheduled on Thursday.', 'Habits count only on their set days, and only from the day they were added.')}</div>`, 'The banner and “Back to today” stay as on P1-PastDay.'),
    slice('', 'Rules', `<div style="display: flex; flex-direction: column; gap: 8px; font-size: 13px; line-height: 1.45;"><span>Toast effect line before goals: “N of M this week” after the tick.</span><span>Unticking shows no toast, as always.</span><span>An empty day is plain text between rules, not dashed: dashed means “not built yet”.</span></div>`, ''),
  ])}
</div>`,
};

// ---------- #21a, #21b laptop ----------
const { lapHead, backLink } = L;
const lapEditor = {
  file: 'L1-HabitEditor.dc.html', title: 'New habit · laptop', w: 1280, h: 900, row: 9, expand: true,
  body: `<div style="display: flex; flex-wrap: wrap; flex-grow: 1; align-items: stretch;">
  ${L.sidebar('Today', SIDE_P1)}
  <main style="flex: 999 1 560px; min-width: 0; padding: 32px 40px; display: flex; flex-direction: column; gap: 28px;">
    ${lapHead(backLink('Today', 'L1-Today.dc.html'), 'New habit')}
    <div style="display: flex; flex-wrap: wrap; gap: 40px; align-items: flex-start;">
      <div style="flex: 3 1 420px; min-width: 0; max-width: 560px; display: flex; flex-direction: column; gap: 20px;">
        ${L.field('Name', 'Code for an hour', { id: 'lhe-name' })}
        ${pickers}
        ${freq('Times a week')}
        ${L.field('When will you do it?', 'After dinner, at the desk', { id: 'lhe-when', placeholder: 'After I… / At… / When…', hint: 'Optional. A clear “when” makes a habit far more likely to happen.' })}
        ${L.btnPrimary('Save habit', { ic: null })}
      </div>
      <aside style="flex: 2 1 300px; min-width: 0;">${goalChecks}</aside>
    </div>
  </main>
</div>`,
};
const lapPastDay = {
  file: 'L1-PastDay.dc.html', title: 'Log a past day · laptop', w: 1280, h: 900, row: 9, expand: true,
  body: `<div style="display: flex; flex-wrap: wrap; flex-grow: 1; align-items: stretch;">
  ${L.sidebar('Today', SIDE_P1)}
  <main style="flex: 999 1 560px; min-width: 0; padding: 32px 40px; display: flex; flex-wrap: wrap; gap: 40px; align-content: flex-start;">
    <div style="flex: 3 1 480px; min-width: 0; display: flex; flex-direction: column; gap: 20px;">
      ${lapHead(label('3 days ago', `color: ${c('muted')};`), 'Thursday', `<span class="num" style="font-size: 15px; font-weight: 600;">1 of 4 done</span>`)}
      <div style="max-width: 520px;">${L.weekStrip(3, [3, 4, 2, 1, 3, 1, 2])}</div>
      ${L.banner('calendar', 'Logging for <b>Thursday 3 Dec</b>', { action: 'Back to today', href: 'L1-Today.dc.html' })}
      <div style="display: flex; flex-direction: column;">
        ${sectionHead('Scheduled that day', '4')}
        ${L.habitRow(rowOf(HABITS[1], { done: true, past: true, week: 'counted in this week' }))}
        ${L.habitRow(rowOf(HABITS[2], { done: false, past: true, week: 'counted in this week' }))}
        ${L.habitRow(rowOf(HABITS[3], { done: false, past: true, week: 'counted in this week' }))}
        ${L.habitRow(rowOf(HABITS[4], { done: false, past: true, week: 'counted in this week', last: true }))}
      </div>
      ${small('Thursday is judged by the schedule you had on Thursday. You can log it until Wednesday 9 Dec.')}
    </div>
    <aside style="flex: 2 1 300px; min-width: 0; display: flex; flex-direction: column; gap: 4px;">
      ${sectionHead('Goals this week')}
      ${HABITS.filter((h) => h.goal).map((h) => `<div style="padding: 10px 0; border-bottom: 1px solid ${c('rule')};">${L.goalLine(h.goal)}</div>`).join('')}
      ${small('In past-day mode the aside keeps only the goals, so a late tick still shows what it moved. Mood, level and the Sunday banner belong to today.', 'padding-top: 10px;')}
    </aside>
  </main>
</div>`,
};

// ---------- #25a laptop all habits ----------
const lapHabits = {
  file: 'L1-Habits.dc.html', title: 'All habits · laptop', w: 1280, h: 800, row: 9, expand: true,
  body: `<div style="display: flex; flex-wrap: wrap; flex-grow: 1; align-items: stretch;">
  ${L.sidebar('Today', SIDE_P1)}
  <main style="flex: 999 1 560px; min-width: 0; padding: 32px 40px; display: flex; flex-direction: column; gap: 24px;">
    ${lapHead(backLink('Today', 'L1-Today.dc.html'), 'Habits', `<a href="L1-HabitEditor.dc.html" aria-label="Add a habit" style="width: 44px; height: 44px; background: ${c('ink')}; color: ${c('inv')}; display: flex; align-items: center; justify-content: center;">${icon('plus', 22, 2.5)}</a>`)}
    <div style="max-width: 720px; display: flex; flex-direction: column; gap: 24px;">
      <div style="display: flex; flex-direction: column;">${sectionHead('Active', String(HABITS.length))}${HABITS.map((h, i) => habitLink(h.name, h.color, `${SCHEDULE[h.id]} · ${h.cue}`, i === HABITS.length - 1)).join('')}</div>
      <div style="display: flex; flex-direction: column;">${sectionHead('Archived', '1')}${habitLink('Meditate, 5 min', HC.teal, 'Archived Wed 2 Dec · check-ins kept', true)}</div>
      ${small('Archived habits are off Today and the week strip. Their check-ins are kept. Open one to bring it back.')}
    </div>
  </main>
</div>`,
};

// ---------- #24, #25b, #26 edge states ----------
const bigToggles = `<div style="width: 280px; border: 1px dashed ${c('rule')}; padding: 0; box-sizing: content-box;"><div role="group" aria-label="Days" style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); border-top: 2px solid ${c('ink')}; border-left: 2px solid ${c('ink')};">${DAYS.map(([s, l], i) => `<button aria-pressed="${i < 5}" aria-label="${l}" style="min-height: 52px; border: 0; border-right: 2px solid ${c('ink')}; border-bottom: 2px solid ${c('ink')}; background: ${i < 5 ? c('ink') : 'transparent'}; color: ${i < 5 ? c('inv') : c('ink')}; font-size: 26px; font-weight: 600; padding: 0;">${s}</button>`).join('')}</div></div>`;
const failBanner = (t) => L.banner('alert', t);
const edgeStates = {
  file: 'P1-HabitEdgeStates.dc.html', title: 'Habits: failures, all archived, 200% text', w: 1200, h: 1640, row: 9,
  body: `<div style="padding: 48px 56px; display: flex; flex-direction: column; gap: 32px;">
  ${wideHead('Habit edge states', 'Requests #24, #25, #26. A failed save keeps everything the user typed and says why. If the on-device data can’t open, say so and offer one retry.')}
  ${grid3([
    slice('01', 'Today, every habit archived', `${h2('Start with one habit you already half-do.')}${p('Link it to a goal you care about. Every tick then shows that goal move.', 'font-size: 14px;')}${L.btnPrimary('Add a habit', { ic: 'plus' })}${L.btnSecondary('Set a goal first')}<div style="display: flex; justify-content: center;">${L.btnText('All habits · 1 archived', { href: 'P1-Habits.dc.html' })}</div>`, 'P1-TodayEmpty unchanged, plus this Text action centred under the full-width buttons, only when archived habits exist. On L1-TodayEmpty it sits in the same row as the two content-width buttons, left-aligned after them, and wraps with them.'),
    slice('02', 'Save failed · storage full', `${failBanner('This habit wasn’t saved: this device is out of storage. Free up some space, then tap Save again.')}${L.btnPrimary('Save habit', { ic: null })}`, 'The banner sits above Save, the control that retries. Every field keeps its value. role="alert".'),
    slice('03', 'Save or archive failed · other', `${failBanner('This habit couldn’t be saved on this device. Tap Save to try again.')}${L.btnPrimary('Save habit', { ic: null })}${failBanner('This habit couldn’t be archived on this device. Tap Archive habit to try again.')}<div style="display: flex; justify-content: center;">${L.btnText('Archive habit')}</div>`, 'Archive failures sit above “Archive habit”. A storage-full archive uses: “This habit wasn’t archived: this device is out of storage. Free up some space, then try again.”'),
    slice('04', 'Local data can’t open', `<div style="display: flex; justify-content: space-between; align-items: center; min-height: 48px; border-bottom: 2px solid ${c('ink')};"><span style="font-size: 17px; font-weight: 800; letter-spacing: -0.02em;">GritHouse</span>${L.helpBtnSimple()}</div>${icon('alert', 32, 2)}${h2('GritHouse can’t open your data in this browser.')}${p('Nothing has been deleted. This happens in a private window, when the device is out of storage, when the browser blocks site data, or while GritHouse is updating in another tab.', 'font-size: 14px;')}${L.btnPrimary('Try again', { ic: null })}${small('Still stuck? Close other GritHouse tabs and windows, then try again.')}`, 'Replaces the whole screen; no bottom nav, no sidebar. “Try again” reopens the database (a reload). Help stays.'),
    slice('05', 'Day toggles at 200% text', `${bigToggles}${small('Full words, 44px+ cells, borders still joined. Monday to Thursday, then Friday to Sunday.')}`, 'Seven across while the row is at least 21em wide; below that, 4 columns (an em-based container query, so it follows text size). Never 3 + 3 + 1, never a scroll.'),
    slice('06', 'Undo on a toast couldn’t be saved', `${L.toastError('Meditate, 5 min is still archived', 'This device is out of storage. Free up some space, then unarchive it.', { action: 'All habits', href: 'P1-Habits.dc.html' })}${L.toastError('Meditate, 5 min is still archived', 'That change wasn’t saved on this device.', { action: 'All habits', href: 'P1-Habits.dc.html' })}`, 'The title says what stuck. The editor has closed, so the one action goes where the retry lives, on its own line under the text, right-aligned. Stays until closed, like every not-saved toast.'),
    slice('07', 'All habits, every habit archived', `<div style="display: flex; justify-content: space-between; align-items: flex-end;">${h1('Habits', 48)}<a href="P1-HabitEditor.dc.html" aria-label="Add a habit" style="width: 44px; height: 44px; background: ${c('ink')}; color: ${c('inv')}; display: flex; align-items: center; justify-content: center;">${icon('plus', 22, 2.5)}</a></div><div style="display: flex; flex-direction: column;">${sectionHead('Active')}<div style="display: flex; flex-direction: column; gap: 4px; padding: 14px 0; border-bottom: 1px solid ${c('rule')};"><span style="font-size: 16px; font-weight: 600;">No active habits.</span><span style="font-size: 14px; color: ${c('muted')}; line-height: 1.4;">Add one with +, or open an archived habit to bring it back.</span></div></div><div style="display: flex; flex-direction: column;">${sectionHead('Archived', '1')}${habitLink('Meditate, 5 min', HC.teal, 'Archived Wed 2 Dec · check-ins kept', true)}</div>`, 'The Active head stays, so the page keeps its shape, but without a count: “0” beside “No active habits.” says it twice. Plain text between rules, like “Nothing deleted.” Same on L1-Habits.'),
    slice('', 'Rules', `<div style="display: flex; flex-direction: column; gap: 8px; font-size: 13px; line-height: 1.45;"><span>Storage-full errors name the cause; every other local failure says it failed and how to retry.</span><span>Never clear the form after a failed save.</span><span>Offline is never one of these errors: writes go to the device first.</span></div>`, ''),
  ])}
</div>`,
};

// ---------- #28 tick not saved ----------
const tickFailed = {
  file: 'P1-TickFailed.dc.html', title: 'Today · tick not saved', w: 390, h: 844, row: 9,
  body: `<div style="padding: 0 20px; display: flex; flex-direction: column; gap: 16px; flex-grow: 1; overflow: hidden;">
    ${topBar('GritHouse')}
    <div style="display: flex; justify-content: space-between; align-items: flex-end;"><div style="display: flex; flex-direction: column; gap: 4px;">${label('Sunday 6 December', `color: ${c('muted')};`)}${h1('Today', 48)}</div><span class="num" style="font-size: 14px; font-weight: 600; padding-bottom: 6px;">1 of 5 done</span></div>
    <div style="display: flex; flex-direction: column;">${sectionHead('Habits', '5 today')}
      ${L.habitRow(rowOf(HABITS[0], { done: false, goal: null, week: '2 of 3 this week' }))}
      ${L.habitRow(rowOf(HABITS[1], { goal: null }))}
      ${L.habitRow(rowOf(HABITS[2], { goal: null }))}
      ${L.habitRow(rowOf(HABITS[3], { goal: null, last: true }))}
    </div>
  </div>
  <div style="position: absolute; left: 12px; right: 12px; bottom: 76px;">${L.toastError('Workout wasn’t marked done', 'This device is out of storage. Free up some space, then tap the box again.')}</div>
  ${L.navPhone('Today')}`,
};

module.exports = [habits, editorStates, todayM2, lapEditor, lapPastDay, lapHabits, edgeStates, tickFailed];
