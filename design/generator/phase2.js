const L = require('./lib.js');
const { c, icon, label, LABEL, h1, h2, p, small, sectionHead, bar, phone } = L;
const { HC, GOALS, HABITS, weekLabel } = require('./data.js');

const NAV = L.NAV_P2;
const rowOf = (h, over = {}) => Object.assign({ name: h.name, color: h.color, cue: h.cue, week: weekLabel(h), done: h.done, goal: h.goal, unlinked: h.unlinked }, over);
const captureBtn = `<a href="P2-Capture.dc.html" aria-label="Capture to inbox" style="width: 44px; height: 44px; background: ${c('ink')}; color: ${c('inv')}; display: flex; align-items: center; justify-content: center;">${icon('plus', 22, 2.5)}</a>`;
const topBar = (left, o = {}) => L.topBar(left, Object.assign({ right: `${L.syncPill(o.sync || 'saved')}${o.noCapture ? '' : captureBtn}` }, o));
const prioTag = (pr) => pr === 'High' ? `<span style="font-size: 11px; font-weight: 700; letter-spacing: 0.04em; border: 1px solid ${c('ink')}; padding: 1px 6px;">High</span>` : '';
const taskRow = (t, { done = false, sub = '', pr = '', last = false } = {}) => `<div style="display: flex; align-items: center; gap: 14px; min-height: 60px; padding: 6px 0; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`}">
  <button aria-pressed="${done}" aria-label="${t}, ${done ? 'done' : 'not done'}" style="width: 44px; height: 44px; flex-shrink: 0; border: 0; background: transparent; padding: 0; display: flex; align-items: center; justify-content: center;"><span style="width: 24px; height: 24px; border-radius: 50%; border: 2px solid ${c('ink')}; box-sizing: border-box; display: flex; align-items: center; justify-content: center; background: ${done ? c('ink') : 'transparent'}; color: ${c('inv')};">${done ? icon('check', 14, 3) : ''}</span></button>
  <div style="flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px;"><span style="font-size: 15px; font-weight: 600; ${done ? `color: ${c('muted')};` : ''}">${t}</span>${sub ? `<span class="num" style="font-size: 12px; color: ${c('muted')};">${sub}</span>` : ''}</div>
  ${prioTag(pr)}
</div>`;

// ---------------- Row 0: Today grows ----------------
const today2 = {
  file: 'P2-Today.dc.html', title: 'Today · Phase 2', w: 390, h: 1620, row: 0,
  body: phone(`
    ${topBar('GritHouse')}
    ${L.weekStrip(6)}
    <div style="display: flex; justify-content: space-between; align-items: flex-end;"><div style="display: flex; flex-direction: column; gap: 4px;">${label('Sunday 6 December', `color: ${c('muted')};`)}${h1('Today', 48)}</div><span class="num" style="font-size: 14px; font-weight: 600; padding-bottom: 6px;">2 of 6 done</span></div>
    ${L.levelSubtle()}
    <a href="P2-Area.dc.html" aria-label="Area scores this week" style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; padding: 12px 0; border-top: 1px solid ${c('rule')}; border-bottom: 1px solid ${c('rule')}; text-decoration: none; color: ${c('ink')};">
      ${L.ring(80, 'Health', { size: 60 })}${L.ring(75, 'Craft', { size: 60 })}${L.ring(100, 'Mind', { size: 60, color: c('signal') })}${L.ring(40, 'People', { size: 60 })}
    </a>
    ${L.moodRow(3)}
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Habits', '6 today')}
      ${L.habitRow(rowOf(HABITS[0]))}
      ${L.habitRow(rowOf(HABITS[1]))}
      ${L.habitRow({ name: 'Drink water', color: HC.teal, cue: 'With every meal', week: '5 of 8 glasses', goal: { name: 'Drink 600 glasses by March', cur: 214, total: 600 }, control: `<div style="display: flex; flex-direction: column; align-items: center; border: 2px solid ${c('ink')}; width: 44px; flex-shrink: 0;"><button aria-label="Add one glass" style="width: 40px; height: 40px; border: 0; background: ${c('ink')}; color: ${c('inv')}; display: flex; align-items: center; justify-content: center; padding: 0;">${icon('plus', 18, 2.5)}</button><span class="num" style="font-size: 12px; font-weight: 700; padding: 3px 0;">5/8</span></div>` })}
      ${L.habitRow(rowOf(HABITS[2]))}
      ${L.habitRow(rowOf(HABITS[3]))}
      ${L.habitRow(rowOf(HABITS[4], { last: true }))}
    </div>
    ${L.habitActions()}
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Tasks due', '2')}
      ${taskRow('Write the sync conflict tests', { sub: 'Sync engine · Ship GritHouse Phase 1', pr: 'High' })}
      ${taskRow('Book a physio session', { sub: 'Inbox · due today', last: true })}
    </div>
    <div style="display: flex; align-items: center; gap: 10px; border: 1px dashed ${c('muted')}; padding: 10px 12px;">${icon('snow', 18, 2)}<span style="flex-grow: 1; font-size: 13px; line-height: 1.35;">Friday had habits left to do. A freeze can cover it. You have <b>2</b>.</span><a href="P2-Freeze.dc.html" style="min-height: 44px; display: flex; align-items: center; font-size: 13px; font-weight: 700;">Use one</a><button aria-label="Not now" style="width: 44px; height: 44px; border: 0; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center;">${icon('x', 16, 2)}</button></div>
    <div style="display: flex; justify-content: center;">${L.btnText('Edit Today’s sections', { href: 'P2-Customize.dc.html' })}</div>
  `, { nav: 'Today', navItems: NAV }),
};

const capture = {
  file: 'P2-Capture.dc.html', title: 'Capture to inbox', w: 390, h: 844, row: 0,
  body: `<div style="position: relative; flex-grow: 1; display: flex; flex-direction: column;">
    <div aria-hidden="true" style="padding: 0 20px; opacity: 0.5;">${topBar('GritHouse')}<div style="padding-top: 16px;">${h1('Today', 48)}</div></div>
    <div style="position: absolute; inset: 0; background: ${c('scrim')};"></div>
    <div role="dialog" aria-modal="true" aria-label="Capture" style="position: absolute; left: 0; right: 0; top: 0; background: ${c('paper')}; border-bottom: 2px solid ${c('ink')}; padding: 12px 20px 20px; display: flex; flex-direction: column; gap: 14px;">
      <div style="display: flex; justify-content: space-between; align-items: center;">${label('Capture · goes to Inbox')}<button aria-label="Close" style="width: 44px; height: 44px; margin-right: -10px; border: 0; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center;">${icon('x', 22, 2)}</button></div>
      <label for="cap-text" style="position: absolute; left: -9999px;">What’s on your mind?</label>
      <textarea id="cap-text" rows="2" style="border: 2px solid ${c('ink')}; background: ${c('surface')}; color: ${c('ink')}; padding: 12px; font-size: 18px; font-weight: 600; resize: none; border-radius: 0;">Book a physio session</textarea>
      <div style="display: flex; gap: 8px; flex-wrap: wrap;">${['Today', 'Tomorrow', 'High priority', 'Project…'].map((t, i) => `<button aria-pressed="${i === 0}" style="min-height: 40px; padding: 0 12px; border: 2px solid ${c('ink')}; background: ${i === 0 ? c('ink') : 'transparent'}; color: ${i === 0 ? c('inv') : c('ink')}; font-size: 13px; font-weight: 600;">${t}</button>`).join('')}</div>
      ${L.btnPrimary('Add to inbox', { ic: 'inbox' })}
      ${small('Tap 1: the + on any screen. Tap 2: Add. Sort it later from Tasks › Inbox.')}
    </div>
  </div>`,
};

const tasks = {
  file: 'P2-Tasks.dc.html', title: 'Tasks', w: 390, h: 1100, row: 0,
  body: phone(`
    ${topBar('GritHouse')}
    ${h1('Tasks', 48)}
    ${L.segmented(['Inbox · 3', 'Today · 2', 'Upcoming', 'Projects'], 0, { compact: true })}
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Inbox', 'to sort')}
      ${taskRow('Book a physio session', { sub: 'Captured today' })}
      ${taskRow('Look into PowerSync free tier', { sub: 'Captured Fri' })}
      ${taskRow('Buy resistance bands', { sub: 'Captured Wed', last: true })}
      ${small('Swipe or open a task to give it a date, priority, project or goal.', 'padding-top: 10px;')}
    </div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Projects')}
      ${[['Sync engine', 'Ship GritHouse Phase 1', 5, 8], ['Today screen', 'Ship GritHouse Phase 1', 7, 7], ['Home gym corner', 'Get fit by March', 1, 4]].map(([n, g, d, t], i) => `<a href="P2-Project.dc.html" style="display: flex; flex-direction: column; gap: 8px; padding: 12px 0; ${i < 2 ? `border-bottom: 1px solid ${c('rule')};` : ''} text-decoration: none; color: ${c('ink')};"><div style="display: flex; justify-content: space-between; gap: 8px;"><span style="font-size: 15px; font-weight: 700;">${n}</span><span class="num" style="font-size: 13px; font-weight: 600;">${d}/${t} tasks</span></div>${bar(Math.round(d / t * 100), { h: 3 })}<span style="font-size: 12px; color: ${c('muted')}; display: flex; align-items: center; gap: 6px;">${icon('arrowR', 12, 2.5)}${g}</span></a>`).join('')}
    </div>
  `, { nav: 'Tasks', navItems: NAV }),
};

const project = {
  file: 'P2-Project.dc.html', title: 'Project', w: 390, h: 1000, row: 0,
  body: phone(`
    ${topBar('Tasks', { back: 'P2-Tasks.dc.html' })}
    <div style="display: flex; flex-direction: column; gap: 8px;">
      <a href="P1-GoalDetail.dc.html" style="font-size: 12px; color: ${c('ink2')}; display: flex; align-items: center; gap: 6px;">${icon('flag', 14, 2)}Ship GritHouse Phase 1</a>
      ${h1('Sync engine', 40)}
    </div>
    <div style="display: flex; flex-direction: column; gap: 8px;"><div style="display: flex; align-items: baseline; gap: 6px;"><span class="num" style="font-size: 40px; font-weight: 800; letter-spacing: -0.03em; line-height: 1;">5</span><span class="num" style="font-size: 15px; color: ${c('muted')};">/ 8 tasks done</span></div>${bar(63, { h: 6 })}</div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Open', '3')}
      ${taskRow('Write the sync conflict tests', { sub: 'Due today', pr: 'High' })}
      ${taskRow('HLC clock for check-ins', { sub: 'Due Tue 8 Dec' })}
      ${taskRow('Merge rules for journal versions', { sub: 'No date', last: true })}
    </div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Done', '5')}
      ${taskRow('UUIDv7 ids on device', { done: true, sub: 'Done Thu 3 Dec' })}
      ${taskRow('Append-only check-in log', { done: true, sub: 'Done Tue 1 Dec', last: true })}
      ${L.btnText('Show 3 more')}
    </div>
    ${L.btnSecondary('Add task', { ic: 'plus' })}
  `, { nav: 'Tasks', navItems: NAV }),
};

const area = {
  file: 'P2-Area.dc.html', title: 'Area score', w: 390, h: 1020, row: 0,
  body: phone(`
    ${topBar('Today', { back: 'P2-Today.dc.html' })}
    <div style="display: flex; flex-direction: column; gap: 4px;">${label('This week · resets Monday', `color: ${c('muted')};`)}${h1('Health', 40)}</div>
    <div style="display: flex; align-items: center; gap: 16px;">${L.ring(80, 'Health', { size: 112, sw: 10 })}${p('Your habits in Health against their weekly targets, combined. 100 means every target in this area was hit.', 'font-size: 14px;')}</div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Making up the score')}
      ${[['Workout', HC.clay, '2 of 3', 67], ['Stretch, 10 min', HC.moss, '4 of 7', 57], ['Lights out by 11', HC.slate, '5 of 5', 100], ['Drink water', HC.teal, '38 of 56', 68]].map(([n, col, v, pc], i) => `<div style="display: flex; flex-direction: column; gap: 6px; padding: 12px 0; ${i < 3 ? `border-bottom: 1px solid ${c('rule')};` : ''}"><div style="display: flex; justify-content: space-between;"><span style="font-size: 15px; font-weight: 600; display: flex; align-items: center; gap: 8px;"><span aria-hidden="true" style="width: 8px; height: 8px; background: ${col};"></span>${n}</span><span class="num" style="font-size: 13px; color: ${c('muted')};">${v}</span></div>${bar(pc, { h: 3 })}</div>`).join('')}
    </div>
    <div style="display: flex; flex-direction: column; gap: 8px;">${sectionHead('Last 6 weeks')}<div class="num" style="display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 4px; text-align: center;">${[62, 71, 90, 55, 84, 80].map((v, i) => `<div style="display: flex; flex-direction: column; gap: 4px;"><span style="height: 36px; display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 700; ${i === 5 ? `background: ${c('ink')}; color: ${c('inv')};` : `border: 1px solid ${c('ink')};`}">${v}</span><span style="font-size: 11px; color: ${c('muted')};">${['26 Oct', '2 Nov', '9 Nov', '16 Nov', '23 Nov', 'Now'][i]}</span></div>`).join('')}</div></div>
    <div style="display: flex;">${L.btnText('Edit areas', { href: 'P2-Areas.dc.html' })}</div>
  `, { nav: 'Today', navItems: NAV }),
};

const freeze = {
  file: 'P2-Freeze.dc.html', title: 'Use a freeze', w: 390, h: 844, row: 0,
  body: L.sheetScreen('Use a freeze on Friday?', `
    <div style="display: flex; align-items: center; gap: 14px;"><span style="width: 52px; height: 52px; border: 2px solid ${c('ink')}; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">${icon('snow', 28, 2)}</span><div style="display: flex; flex-direction: column; gap: 2px;"><span class="num" style="font-size: 17px; font-weight: 700;">2 freezes left</span>${small('You earn one for each perfect week, up to 3.')}</div></div>
    ${p('Friday 4 Dec will count as covered: this week’s area scores and the perfect-week check won’t ask it of <b>Workout</b> and <b>Read 20 pages</b>.', 'font-size: 14px;')}
    ${p('Nothing is marked done. Your XP, goals and Results stay as they are.', 'font-size: 14px;')}
    ${L.btnPrimary('Use 1 freeze', { ic: 'snow' })}
    <div style="display: flex; justify-content: center;">${L.btnText('Log Friday as done instead', { href: 'P1-PastDay.dc.html' })}</div>
  `, { behind: `${topBar('GritHouse')}<div style="padding-top: 16px;">${L.weekStrip(4, [3, 4, 2, 4, 0, 1, 2])}</div>` }),
};

// ---------------- Row 1: Journal ----------------
const journal = {
  file: 'P2-Journal.dc.html', title: 'Journal', w: 390, h: 960, row: 1,
  body: phone(`
    ${topBar('GritHouse')}
    <div style="display: flex; justify-content: space-between; align-items: flex-end;">${h1('Journal', 48)}<div style="display: flex; gap: 8px;"><a href="P2-JournalUnlock.dc.html" aria-label="Lock journal" style="width: 44px; height: 44px; border: 2px solid ${c('ink')}; color: ${c('ink')}; display: flex; align-items: center; justify-content: center;">${icon('lock', 20, 2)}</a><a href="P2-JournalEntry.dc.html" aria-label="New entry" style="width: 44px; height: 44px; border: 2px solid ${c('ink')}; color: ${c('ink')}; display: flex; align-items: center; justify-content: center;">${icon('pen', 20, 2)}</a></div></div>
    <div style="display: flex; align-items: center; gap: 8px; font-size: 12px; color: ${c('muted')};">${icon('lock', 14, 2)}Encrypted on this device before it syncs</div>
    <div style="display: flex; flex-wrap: wrap; gap: 6px;">${['All', 'work', 'health', 'ideas', 'people'].map((t, i) => `<button aria-pressed="${i === 0}" style="min-height: 36px; padding: 0 12px; border: 1px solid ${c('ink')}; background: ${i === 0 ? c('ink') : 'transparent'}; color: ${i === 0 ? c('inv') : c('ink')}; font-size: 13px; font-weight: 600;">${t}</button>`).join('')}</div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('December 2026')}
      ${[['Sun 6 Dec', 'Sunday notes', 'Good week for code. Reading slipped midweek because of the late calls; moving it before dinner might work better.', 'work · Mood 4'], ['Thu 3 Dec', 'Calls ran late', 'Skipped the read, logged it Friday morning. Felt fine about it.', 'Mood 2'], ['Tue 1 Dec', 'New week', 'Three things: the sync tests, two workouts before Wednesday, call Ama.', 'people · health · Mood 3']].map(([d, t, b, m], i) => `<a href="P2-JournalEntry.dc.html" style="display: flex; flex-direction: column; gap: 6px; padding: 14px 0; ${i < 2 ? `border-bottom: 1px solid ${c('rule')};` : ''} text-decoration: none; color: ${c('ink')};"><span class="num" style="${LABEL} color: ${c('muted')};">${d}</span><span style="font-size: 17px; font-weight: 700;">${t}</span><span style="font-size: 14px; line-height: 1.45; color: ${c('ink2')}; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">${b}</span><span style="font-size: 12px; color: ${c('muted')};">${m}</span></a>`).join('')}
    </div>
  `, { nav: 'Journal', navItems: NAV }),
};

const journalEntry = {
  file: 'P2-JournalEntry.dc.html', title: 'Journal entry', w: 390, h: 844, row: 1,
  body: phone(`
    ${topBar('Journal', { back: 'P2-Journal.dc.html', noCapture: true })}
    <div style="display: flex; justify-content: space-between; align-items: center;"><button aria-label="Date: Sunday 6 December. Change" style="min-height: 44px; border: 0; background: transparent; padding: 0; color: ${c('muted')}; display: inline-flex; align-items: center; gap: 6px; ${LABEL}">Sunday 6 December${icon('chevD', 14, 2)}</button><span style="font-size: 12px; color: ${c('muted')}; display: flex; align-items: center; gap: 6px;">${icon('lock', 12, 2)}Saved, encrypted</span></div>
    <label for="je-title" style="position: absolute; left: -9999px;">Title</label>
    <input id="je-title" value="Sunday notes" style="border: 0; border-bottom: 2px solid ${c('ink')}; background: transparent; color: ${c('ink')}; font-size: 28px; font-weight: 800; letter-spacing: -0.02em; padding: 4px 0 8px; border-radius: 0;">
    <label for="je-body" style="position: absolute; left: -9999px;">Entry</label>
    <textarea id="je-body" style="flex-grow: 1; min-height: 360px; border: 0; background: transparent; color: ${c('ink')}; font-size: 16px; line-height: 1.6; resize: none; padding: 0;">Good week for code. Four sessions, and the sync tests are finally sketched out.

Reading slipped midweek because of the late calls. Moving it before dinner might work better than in bed.

Next week: two workouts before Wednesday.</textarea>
    <div style="display: flex; flex-wrap: wrap; gap: 6px; align-items: center;">${['work', 'health'].map((t) => `<span style="min-height: 32px; display: inline-flex; align-items: center; gap: 6px; padding: 0 10px; border: 1px solid ${c('ink')}; font-size: 13px; font-weight: 600;">${t}<button aria-label="Remove tag ${t}" style="width: 24px; height: 24px; border: 0; background: transparent; color: ${c('ink')}; padding: 0; display: flex; align-items: center; justify-content: center;">${icon('x', 12, 2.5)}</button></span>`).join('')}<button style="min-height: 32px; padding: 0 10px; border: 1px dashed ${c('muted')}; background: transparent; color: ${c('ink')}; font-size: 13px;">+ Tag</button></div>
    <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid ${c('rule')}; padding-top: 10px;">${small('+5 XP earned today')}${L.btnText('Delete')}</div>
  `, { pad: '0 20px 20px' }),
};

const journalLock = {
  file: 'P2-JournalLock.dc.html', title: 'Journal passphrase', w: 390, h: 844, row: 1,
  body: phone(`
    ${topBar('Journal', { back: 'P2-Journal.dc.html', noCapture: true })}
    <div style="display: flex; flex-direction: column; gap: 12px; padding-top: 16px;">${icon('key', 36, 2)}${h1('Set a journal passphrase', 36)}${p('Your journal is encrypted on this device with this passphrase before it syncs. Nobody else can read it, including us.')}</div>
    ${L.field('Passphrase', '', { id: 'jl-pass', type: 'password', hint: 'Four or more words is easiest to remember. Pasting from a password manager is fine.' })}
    ${L.field('Type it again', '', { id: 'jl-pass2', type: 'password' })}
    <div style="border: 2px solid ${c('ink')}; padding: 12px 14px; display: flex; gap: 10px; align-items: flex-start;">${icon('lock', 18, 2, 'margin-top: 1px;')}<span style="font-size: 14px; line-height: 1.45;"><b>If you forget it, your journal is lost.</b> We can’t reset it. Your habits, goals and mood are not affected.</span></div>
    <label style="display: flex; gap: 12px; align-items: center; min-height: 44px;"><input type="checkbox" style="width: 24px; height: 24px; margin: 0; accent-color: ${c('ink')};"><span style="font-size: 14px;">I understand a lost passphrase means a lost journal</span></label>
    <div style="margin-top: auto;">${L.btnPrimary('Turn on journal', { ic: null })}</div>
  `, { pad: '0 20px 28px' }),
};

const journalConflict = {
  file: 'P2-JournalConflict.dc.html', title: 'Edited on two devices', w: 390, h: 900, row: 1,
  body: phone(`
    ${topBar('Journal', { back: 'P2-Journal.dc.html', noCapture: true })}
    ${h1('Edited on two devices', 36)}
    ${p('“Sunday notes” changed on this device and another one while one was offline. The later version is current. The other is kept here; nothing was lost.', 'font-size: 14px;')}
    <div style="display: flex; flex-direction: column; gap: 12px;">
      <div style="border: 2px solid ${c('ink')}; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px;"><div style="display: flex; justify-content: space-between; align-items: center;">${label('Current · this device')}<span class="num" style="font-size: 12px; color: ${c('muted')};">Sun 6 Dec, 21:42</span></div><span style="font-size: 14px; line-height: 1.5;">Good week for code. Four sessions, and the sync tests are finally sketched out. Reading slipped midweek…</span></div>
      <div style="border: 1px dashed ${c('muted')}; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px;"><div style="display: flex; justify-content: space-between; align-items: center;">${label('Other version · another device', `color: ${c('muted')};`)}<span class="num" style="font-size: 12px; color: ${c('muted')};">Sun 6 Dec, 21:15</span></div><span style="font-size: 14px; line-height: 1.5; color: ${c('ink2')};">Good week for code. Reading slipped. Try reading on the bus on Tuesday and Thursday…</span></div>
    </div>
    <div style="display: flex; flex-direction: column; gap: 8px; margin-top: auto;">${L.btnPrimary('Keep current', { ic: null })}${L.btnSecondary('Use the other version')}${L.btnText('Keep both as separate entries')}</div>
  `, { pad: '0 20px 28px' }),
};

// ---------------- Row 2: reminders, types, quests, lists ----------------
const reminders = {
  file: 'P2-Reminders.dc.html', title: 'Reminders', w: 390, h: 1000, row: 2,
  body: phone(`
    ${topBar('More', { back: 'P2-More.dc.html' })}
    ${h1('Reminders', 44)}
    ${L.banner('phone', 'On iPhone, reminders only work after you add GritHouse to your Home Screen.', { action: 'How', href: '#' })}
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Habits', 'at their “when”')}
      ${[['Workout', 'After work, 6 pm', '18:00', true], ['Code for an hour', 'After dinner, at the desk', '20:30', true], ['Read 20 pages', 'In bed, before lights out', '22:15', false], ['Lights out by 11', 'When the 10:30 alarm goes', '22:30', true]].map(([n, cue, t, on], i) => `<div style="display: flex; align-items: center; gap: 12px; padding: 10px 0; ${i < 3 ? `border-bottom: 1px solid ${c('rule')};` : ''}"><div style="flex-grow: 1; display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 15px; font-weight: 600;">${n}</span><span style="font-size: 12px; color: ${c('muted')};">${cue}</span></div><button aria-label="Reminder time for ${n}" class="num" style="min-height: 40px; padding: 0 10px; border: 1px solid ${c('ink')}; background: transparent; color: ${c('ink')}; font-size: 14px; font-weight: 600;">${t}</button><button role="switch" aria-checked="${on}" aria-label="Remind me: ${n}" style="width: 52px; height: 32px; flex-shrink: 0; border: 2px solid ${c('ink')}; background: ${on ? c('ink') : 'transparent'}; padding: 2px; display: flex; justify-content: ${on ? 'flex-end' : 'flex-start'}; box-sizing: border-box;"><span style="width: 24px; height: 24px; background: ${on ? c('inv') : c('ink')};"></span></button></div>`).join('')}
    </div>
    <div style="display: flex; flex-direction: column;">${sectionHead('Weekly')}${L.toggle('Sunday review nudge', true, { desc: 'Sunday 19:00 · “Your week is ready to review.”' })}</div>
    ${small('Reminders never say you missed something. They say what is next.')}
  `, { nav: 'More', navItems: NAV }),
};

const goalTypes = {
  file: 'P2-GoalTypes.dc.html', title: 'New goal · all types', w: 390, h: 1180, row: 2,
  body: phone(`
    ${topBar('New goal', { back: 'P1-Goals.dc.html', noCapture: true })}
    ${L.field('Goal', 'Launch the GritHouse MVP', { id: 'gt-name' })}
    <div role="radiogroup" aria-label="How it counts" style="display: flex; flex-direction: column;">
      <span style="font-size: 13px; font-weight: 600; padding-bottom: 6px;">How it counts</span>
      ${[['Total', 'Each tick adds 1', 'Exercise 48 times by end of Feb'], ['Consistency', 'Each week a habit hits its target counts 1', 'Hit 4 sessions a week for 12 weeks'], ['Amount', 'Adds up the quantity logged', 'Meditate 1,000 minutes in 2027'], ['Run', 'The longest run of days', 'Meditate 30 days in a row'], ['Mixed', 'Habits and tasks together', 'Launch an MVP: its tasks + code 1 hour a day']].map(([t, d, e], i) => `<label style="display: flex; gap: 12px; align-items: flex-start; padding: 10px 12px; margin-top: -2px; border: 2px solid ${c('ink')}; ${i === 4 ? `background: ${c('ink')}; color: ${c('inv')};` : ''}"><input type="radio" name="gt" ${i === 4 ? 'checked' : ''} style="width: 20px; height: 20px; margin: 2px 0 0; accent-color: ${i === 4 ? c('inv') : c('ink')};"><span style="display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 15px; font-weight: 700;">${t}</span><span style="font-size: 13px; line-height: 1.35;">${d}. <span style="${i === 4 ? '' : `color: ${c('muted')};`}">“${e}”</span></span></span></label>`).join('')}
    </div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('What counts, and how much', 'equal by default')}
      ${[['Project: Sync engine', '8 tasks', 50], ['Code for an hour', 'habit · 4 a week', 50]].map(([n, s, w], i) => `<div style="display: flex; align-items: center; gap: 12px; padding: 10px 0; ${i < 1 ? `border-bottom: 1px solid ${c('rule')};` : ''}"><div style="flex-grow: 1; display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 15px; font-weight: 600;">${n}</span><span style="font-size: 12px; color: ${c('muted')};">${s}</span></div><label class="num" style="display: flex; align-items: center; gap: 6px; font-size: 13px;"><span>Weight</span><input value="${w}%" aria-label="Weight for ${n}" style="width: 64px; min-height: 40px; box-sizing: border-box; border: 1px solid ${c('ink')}; background: ${c('surface')}; color: ${c('ink')}; text-align: center; font-size: 14px; font-weight: 600;"></label></div>`).join('')}
      <div style="padding-top: 6px;">${L.btnText('+ Add habit or project')}</div>
    </div>
    <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;">${L.field('Starts', '7 Dec 2026', { id: 'gt-s' })}${L.field('Ends', '31 Mar 2027', { id: 'gt-e' })}</div>
    <div style="margin-top: auto;">${L.btnPrimary('Create goal', { ic: null })}</div>
  `, { pad: '0 20px 28px' }),
};

const achv = (t, d, got, prog = '') => `<div style="display: flex; flex-direction: column; gap: 8px; padding: 14px; border: ${got ? `2px solid ${c('ink')}` : `1px dashed ${c('muted')}`}; ${got ? '' : `color: ${c('muted')};`}">
  <span style="width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; ${got ? `background: ${c('ink')}; color: ${c('inv')};` : `border: 1px solid ${c('muted')};`}">${icon('trophy', 20, 2)}</span>
  <span style="font-size: 14px; font-weight: 700; ${got ? `color: ${c('ink')};` : ''}">${t}</span><span class="num" style="font-size: 12px; line-height: 1.35;">${d}</span>${prog}
</div>`;
const achievements = {
  file: 'P2-Achievements.dc.html', title: 'Achievements', w: 390, h: 1000, row: 2,
  body: phone(`
    ${topBar('More', { back: 'P2-More.dc.html' })}
    <div style="display: flex; justify-content: space-between; align-items: flex-end;">${h1('Achievements', 40)}<span class="num" style="font-size: 14px; font-weight: 600; padding-bottom: 4px;">5 of 18</span></div>
    ${p('Milestones you’ve passed. They can’t be lost.', 'font-size: 14px;')}
    <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;">
      ${achv('First 7-day run', 'Any habit, 7 days in a row · 14 Oct', true)}
      ${achv('First goal reached', 'Read 6 books · 2 Nov', true)}
      ${achv('4 perfect weeks', 'Every target hit, 4 weeks · 29 Nov', true)}
      ${achv('Back again', 'Checked in after 10+ days away · 18 Oct', true)}
      ${achv('100 workouts', '61 so far', false, bar(61, { h: 3, color: c('muted') }))}
      ${achv('12 weekly reviews', '9 so far', false, bar(75, { h: 3, color: c('muted') }))}
    </div>
  `, { nav: 'More', navItems: NAV }),
};

const quests = {
  file: 'P2-Quests.dc.html', title: 'Weekly quests', w: 390, h: 900, row: 2,
  body: phone(`
    ${topBar('More', { back: 'P2-More.dc.html' })}
    <div style="display: flex; flex-direction: column; gap: 4px;">${label('Week 49 · ends Sunday night', `color: ${c('muted')};`)}${h1('This week’s quests', 40)}</div>
    ${p('Optional. Picked from your own habits each Monday. Skipping one costs nothing.', 'font-size: 14px;')}
    ${[['Exercise 3× and journal 5 days', [['Workout', 2, 3], ['Journal', 4, 5]], '+100 XP'], ['Hit every Craft target', [['Code for an hour', 3, 4]], '+75 XP'], ['Log mood all 7 days', [['Mood', 7, 7]], '+50 XP', true]].map(([t, parts, xp, done]) => `<div style="display: flex; flex-direction: column; gap: 10px; padding: 14px; border: 2px solid ${c('ink')}; ${done ? `background: ${c('ink')}; color: ${c('inv')};` : ''}"><div style="display: flex; justify-content: space-between; gap: 10px; align-items: flex-start;"><span style="font-size: 16px; font-weight: 700; line-height: 1.25;">${t}</span><span class="num" style="font-size: 13px; font-weight: 700; ${done ? '' : `color: ${c('signal')};`} flex-shrink: 0;">${done ? 'Done · ' : ''}${xp}</span></div>${parts.map(([n, a, b]) => `<div style="display: flex; flex-direction: column; gap: 4px;"><div class="num" style="display: flex; justify-content: space-between; font-size: 12px;"><span>${n}</span><span>${a} of ${b}</span></div>${bar(Math.round(a / b * 100), { h: 3, color: done ? c('inv') : c('ink'), track: done ? c('muted') : c('track') })}</div>`).join('')}</div>`).join('')}
  `, { nav: 'More', navItems: NAV }),
};

const lists = {
  file: 'P2-Lists.dc.html', title: 'Reading and Ideas', w: 390, h: 900, row: 2,
  body: phone(`
    ${topBar('More', { back: 'P2-More.dc.html' })}
    ${h1('Reading', 44)}
    ${L.segmented(['Reading · 6', 'Ideas · 11'], 0, { compact: true })}
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Now')}
      ${L.listRow('Atomic Habits', { sub: 'James Clear · started 20 Nov', right: 'p. 142', ic: 'book' })}
      ${L.listRow('Designing Data-Intensive Applications', { sub: 'Martin Kleppmann · started 2 Nov', right: 'p. 210', ic: 'book', last: true })}
    </div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Next')}
      ${L.listRow('Local-first software', { sub: 'Essay · Ink & Switch', ic: 'book' })}
      ${L.listRow('The Brain at Rest', { sub: 'Joseph Jebelli', ic: 'book', last: true })}
    </div>
    <div style="display: flex; flex-direction: column;">${sectionHead('Finished', '2')}${L.listRow('Show finished', { ic: 'check', last: true })}</div>
    ${L.btnSecondary('Add book', { ic: 'plus' })}
  `, { nav: 'More', navItems: NAV }),
};

// ---------------- Row 3: More, customise, appearance, trends ----------------
const more = {
  file: 'P2-More.dc.html', title: 'More', w: 390, h: 1000, row: 3,
  body: phone(`
    ${topBar('GritHouse')}
    ${h1('More', 48)}
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Progress')}
      ${L.listRow('Weekly results', { ic: 'chart', href: 'P1-Results.dc.html', right: 'Week 49' })}
      ${L.listRow('Trends', { ic: 'chart', href: 'P2-Trends.dc.html' })}
      ${L.listRow('Quests', { ic: 'target', href: 'P2-Quests.dc.html', right: '1 of 3' })}
      ${L.listRow('Achievements', { ic: 'trophy', href: 'P2-Achievements.dc.html', right: '5 of 18', last: true })}
    </div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Lists')}
      ${L.listRow('Reading', { ic: 'book', href: 'P2-Lists.dc.html', right: '6' })}
      ${L.listRow('Ideas', { ic: 'bulb', href: 'P2-Lists.dc.html', right: '11', last: true })}
    </div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Settings')}
      ${L.listRow('Reminders', { ic: 'bell', href: 'P2-Reminders.dc.html' })}
      ${L.listRow('Today’s sections', { ic: 'list', href: 'P2-Customize.dc.html' })}
      ${L.listRow('Appearance and names', { ic: 'palette', href: 'P2-Appearance.dc.html' })}
      ${L.listRow('Game, data and account', { ic: 'gear', href: 'P1-Settings.dc.html', last: true })}
    </div>
  `, { nav: 'More', navItems: NAV }),
};

const secRow = (n, on, i, last) => `<div style="display: flex; align-items: center; gap: 8px; min-height: 56px; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`} ${on ? '' : `color: ${c('muted')};`}">
  <span aria-hidden="true" style="width: 32px; height: 44px; display: flex; align-items: center; justify-content: center; color: ${c('muted')}; cursor: grab;">${icon('grip', 20, 3)}</span>
  <span style="flex-grow: 1; font-size: 15px; font-weight: 600;">${n}</span>
  <button aria-label="Move ${n} up" ${i === 0 ? 'disabled' : ''} style="width: 44px; height: 44px; border: 1px solid ${c('ink')}; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center; ${i === 0 ? 'opacity: 0.35;' : ''}">${icon('up', 18, 2)}</button>
  <button aria-label="Move ${n} down" ${last ? 'disabled' : ''} style="width: 44px; height: 44px; margin-left: -1px; border: 1px solid ${c('ink')}; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center; ${last ? 'opacity: 0.35;' : ''}">${icon('down', 18, 2)}</button>
  <button role="switch" aria-checked="${on}" aria-label="Show ${n}" style="width: 52px; height: 32px; margin-left: 6px; flex-shrink: 0; border: 2px solid ${c('ink')}; background: ${on ? c('ink') : 'transparent'}; padding: 2px; display: flex; justify-content: ${on ? 'flex-end' : 'flex-start'}; box-sizing: border-box;"><span style="width: 24px; height: 24px; background: ${on ? c('inv') : c('ink')};"></span></button>
</div>`;
const customize = {
  file: 'P2-Customize.dc.html', title: 'Today’s sections', w: 390, h: 900, row: 3,
  body: phone(`
    ${topBar('More', { back: 'P2-More.dc.html' })}
    ${h1('Today’s sections', 40)}
    ${p('Drag the handle, or use the arrows. Hidden sections keep their data.', 'font-size: 14px;')}
    <div style="display: flex; flex-direction: column;">
      ${[['Level', true], ['Area scores', true], ['Mood', true], ['Habits', true], ['Tasks due', true], ['Freezes', true], ['Reading', false]].map(([n, on], i, a) => secRow(n, on, i, i === a.length - 1)).join('')}
    </div>
    ${small('Habits can move but can’t be hidden: it’s what Today is for.')}
  `, { nav: 'More', navItems: NAV }),
};

const appearance = {
  file: 'P2-Appearance.dc.html', title: 'Appearance and names', w: 390, h: 1400, row: 3, accentTweak: true,
  body: phone(`
    ${topBar('More', { back: 'P2-More.dc.html' })}
    ${h1('Appearance and names', 36)}
    <div style="display: flex; flex-direction: column; gap: 16px;">
      ${L.segmented(['Light', 'Dark', 'Match phone'], 2, { lbl: 'Theme' })}
      <div style="display: flex; flex-direction: column; gap: 6px;"><span style="font-size: 13px; font-weight: 600;">Accent</span><div role="group" aria-label="Accent" style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px;">${[['Red', '#C8290F'], ['Blue', '#1F4FD8'], ['Green', '#0E7C5A'], ['Ink', '#111111']].map(([n, h], i) => `<button aria-pressed="${i === 0}" style="min-height: 64px; border: 2px solid ${i === 0 ? c('ink') : c('rule')}; background: transparent; color: ${c('ink')}; padding: 6px; display: flex; flex-direction: column; gap: 6px; align-items: stretch;"><span style="height: 24px; background: ${h};"></span><span style="font-size: 12px; font-weight: 600;">${n}</span></button>`).join('')}</div></div>
      ${L.segmented(['Comfy', 'Compact'], 0, { lbl: 'Spacing' })}
      ${L.segmented(['Off', 'Subtle', 'Full'], 1, { lbl: 'Game' })}
      ${small('Subtle: level line and XP in the toast. Full adds the level card, the week’s quest on Today and XP on each row. Off removes XP and levels.', 'margin-top: -8px;')}
    </div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Names')}
      ${L.listRow('Hub name', { right: 'GritHouse' })}
      ${L.listRow('Week starts on', { right: 'Monday' })}
      ${L.listRow('Section names', { right: 'Today, Habits, Tasks' })}
      ${L.listRow('Level names', { right: 'Starter … Steady … Consistent' })}
      ${L.listRow('Mood scale', { right: '1–5 · Rough → Great' })}
      ${L.listRow('Journal tags', { right: '6', last: true })}
    </div>
    <div style="display: flex; flex-direction: column;">${sectionHead('Modules')}${L.toggle('Tasks and projects', true)}${L.toggle('Journal', true)}${L.toggle('Reading and Ideas', false, { desc: 'Off by default' })}</div>
  `, { nav: 'More', navItems: NAV }),
};

const trendChart = (title, vals, max, unit) => `<div style="display: flex; flex-direction: column; gap: 8px;">
  ${sectionHead(title, unit)}
  <div role="img" aria-label="${title}: ${vals.join(', ')}" style="height: 88px; display: grid; grid-template-columns: repeat(${vals.length}, minmax(0, 1fr)); gap: 3px; align-items: end; border-bottom: 2px solid ${c('ink')};">${vals.map((v, i) => `<div style="height: ${Math.round(v / max * 88)}px; background: ${i === vals.length - 1 ? c('signal') : c('ink')};"></div>`).join('')}</div>
  <div class="num" style="display: flex; justify-content: space-between; font-size: 11px; color: ${c('muted')};"><span>14 Sep</span><span>This week</span></div>
</div>`;
const trends = {
  file: 'P2-Trends.dc.html', title: 'Trends', w: 390, h: 1000, row: 3,
  body: phone(`
    ${topBar('More', { back: 'P2-More.dc.html' })}
    ${h1('Trends', 44)}
    ${L.segmented(['12 weeks', '6 months', 'Year'], 0, { compact: true })}
    ${trendChart('Weekly targets hit', [2, 3, 3, 1, 4, 3, 4, 2, 3, 4, 4, 3], 5, 'of 5 habits')}
    ${trendChart('Check-ins per week', [18, 22, 25, 12, 27, 24, 28, 15, 23, 29, 30, 26], 35, 'ticks')}
    <div style="display: flex; flex-direction: column; gap: 8px;">${sectionHead('Mood, weekly average', '1–5')}
      <div role="img" aria-label="Mood weekly average, 12 weeks" style="height: 72px; position: relative; border-bottom: 2px solid ${c('ink')};"><svg aria-hidden="true" width="100%" height="72" viewBox="0 0 350 72" preserveAspectRatio="none"><polyline fill="none" stroke="${c('ink')}" stroke-width="2.5" points="0,40 32,34 64,30 96,52 128,26 160,30 192,24 224,46 256,32 288,22 320,20 350,24"></polyline></svg></div>
      ${small('Higher in weeks with 3 workouts.')}
    </div>
  `, { nav: 'More', navItems: NAV }),
};

// ---------------- Row 4: Full game state + laptop dark ----------------
const todayFull = {
  file: 'P2-TodayFull.dc.html', title: 'Today · Game set to Full', w: 390, h: 1000, row: 4,
  body: phone(`
    ${topBar('GritHouse')}
    <div style="display: flex; justify-content: space-between; align-items: flex-end;"><div style="display: flex; flex-direction: column; gap: 4px;">${label('Sunday 6 December', `color: ${c('muted')};`)}${h1('Today', 48)}</div><span class="num" style="font-size: 14px; font-weight: 600; padding-bottom: 6px;">2 of 6 done</span></div>
    ${L.levelFull()}
    <a href="P2-Quests.dc.html" style="display: flex; flex-direction: column; gap: 8px; padding: 12px 14px; border: 2px solid ${c('ink')}; text-decoration: none; color: ${c('ink')};"><div style="display: flex; justify-content: space-between;">${label('Quest')}<span class="num" style="font-size: 12px; font-weight: 700; color: ${c('signal')};">+100 XP</span></div><span style="font-size: 15px; font-weight: 700;">Exercise 3× and journal 5 days</span>${bar(75, { h: 3 })}</a>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Habits', '6 today')}
      ${L.habitRow(rowOf(HABITS[0], { extra: `<span class="num" style="font-size: 12px; font-weight: 700; color: ${c('signal')};">+15 XP</span>` }))}
      ${L.habitRow(rowOf(HABITS[1]))}
      ${L.habitRow(rowOf(HABITS[3], { last: true, extra: `<span class="num" style="font-size: 12px; font-weight: 700; color: ${c('signal')};">+15 XP · target hit +50</span>` }))}
    </div>
    ${small('Only shown when the user picks Game › Full in Appearance. Everything else on Today is unchanged.')}
  `, { nav: 'Today', navItems: NAV }),
};

const SIDE_P2 = [['Today', 'home', 'L2-Today.dc.html'], ['Goals', 'flag', 'L1-Goals.dc.html'], ['Tasks', 'list', 'P2-Tasks.dc.html'], ['Journal', 'pen', 'P2-Journal.dc.html'], ['Results', 'chart', 'P1-Results.dc.html'], ['More', 'more', 'P2-More.dc.html']];
const lapToday2 = {
  file: 'L2-Today.dc.html', title: 'Today · laptop, dark', w: 1280, h: 1080, row: 4, expand: true, defaultTheme: 'dark',
  body: `<div style="display: flex; flex-wrap: wrap; flex-grow: 1; align-items: stretch;">
  ${L.sidebar('Today', SIDE_P2)}
  <main style="flex: 999 1 560px; min-width: 0; padding: 32px 40px; display: flex; flex-wrap: wrap; gap: 40px; align-content: flex-start;">
    <div style="flex: 3 1 480px; min-width: 0; display: flex; flex-direction: column; gap: 20px;">
      <div style="display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid ${c('ink')}; padding-bottom: 12px; gap: 16px; flex-wrap: wrap;"><div style="display: flex; flex-direction: column; gap: 4px;">${label('Sunday 6 December', `color: ${c('muted')};`)}${h1('Today', 56)}</div><div style="display: flex; align-items: center; gap: 12px;"><span class="num" style="font-size: 15px; font-weight: 600;">2 of 6 done</span>${captureBtn}${L.helpBtnSimple()}</div></div>
      <div style="max-width: 520px;">${L.weekStrip(6)}</div>
      <div style="display: flex; flex-direction: column;">${sectionHead('Habits', '6 today')}${HABITS.map((h, i) => L.habitRow(rowOf(h, { last: i === HABITS.length - 1 }))).join('')}</div>
      ${L.habitActions({ add: 'L1-HabitEditor.dc.html' })}
    </div>
    <aside style="flex: 2 1 300px; min-width: 0; display: flex; flex-direction: column; gap: 28px;">
      ${L.levelSubtle()}
      <div style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px;">${L.ring(80, 'Health', { size: 60 })}${L.ring(75, 'Craft', { size: 60 })}${L.ring(100, 'Mind', { size: 60, color: c('signal') })}${L.ring(40, 'People', { size: 60 })}</div>
      ${L.moodRow(3)}
      <div style="display: flex; flex-direction: column;">${sectionHead('Tasks due', '2')}${taskRow('Write the sync conflict tests', { sub: 'Sync engine', pr: 'High' })}${taskRow('Book a physio session', { sub: 'Inbox', last: true })}</div>
      <div style="display: flex; flex-direction: column; gap: 4px;">${sectionHead('Goals')}${[GOALS.fit, GOALS.ship, GOALS.read].map((g) => `<div style="padding: 10px 0; border-bottom: 1px solid ${c('rule')};">${L.goalLine(g)}</div>`).join('')}</div>
    </aside>
  </main>
</div>`,
};

module.exports = [today2, capture, tasks, project, area, freeze, journal, journalEntry, journalLock, journalConflict, reminders, goalTypes, achievements, quests, lists, more, customize, appearance, trends, todayFull, lapToday2].concat(require('./phase2-m7.js')).concat(require('./phase2-m8.js')).concat(require('./phase2-m9.js')).concat(require('./phase2-m10.js')).concat(require('./phase2-m11.js')).concat(require('./phase2-m12.js')).concat(require('./phase2-m13.js')).concat(require('./phase2-m14a.js')).concat(require('./phase2-m14b.js'));
