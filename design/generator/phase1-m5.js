// Answers to design requests #68–#73 (M5 mood, energy, game). Row 15 of the Phase 1 page.
const L = require('./lib.js');
const { HABITS, GOALS, weekLabel } = require('./data.js');
const { c, icon, label, LABEL, h1, h2, p, small, sectionHead, topBar, SIDE_P1 } = L;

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

const MOODS = ['Rough', 'Low', 'Okay', 'Good', 'Great'];
const ENERGY = ['Drained', 'Low', 'Steady', 'Good', 'High'];
const energyBtn = (t) => `<button style="min-height: 44px; margin: -12px 0; border: 0; background: transparent; padding: 0; font-size: 13px; font-weight: 600; color: ${c('ink')}; text-decoration: underline; text-underline-offset: 3px;">${t}</button>`;
// The mood row with the M5 energy button in its title row.
const moodRow = (sel = -1, energy = null) => {
  const btns = MOODS.map((m, i) => {
    const on = i === sel;
    return `<button aria-pressed="${on}" style="min-height: 56px; border: 2px solid ${c('ink')}; ${i ? 'margin-left: -2px;' : ''} background: ${on ? c('ink') : 'transparent'}; color: ${on ? c('inv') : c('ink')}; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; padding: 4px 0;"><span class="num" style="font-size: 17px; font-weight: 800;">${i + 1}</span><span style="font-size: 11px;">${m}</span></button>`;
  });
  const right = sel < 0 ? '' : energyBtn(energy === null ? 'Add energy' : `Energy · ${ENERGY[energy]}`);
  return `<div style="display: flex; flex-direction: column; gap: 8px;">
    <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; min-height: 20px;">${label('How’s today?')}${right}</div>
    <div role="group" aria-label="Mood" style="display: grid; grid-template-columns: repeat(5, minmax(0, 1fr));">${btns.join('')}</div>
  </div>`;
};
const moodSaved = (v) => `<div style="display: flex; align-items: center; gap: 12px;"><span class="num" style="width: 52px; height: 52px; background: ${c('ink')}; color: ${c('inv')}; display: flex; align-items: center; justify-content: center; font-size: 24px; font-weight: 800;">${v + 1}</span><div style="display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 17px; font-weight: 700;">${MOODS[v]}</span>${small('Sunday 6 Dec')}</div></div>`;
const energyCtl = (sel) => L.segmented(ENERGY, sel, { lbl: 'Energy (optional)', compact: false });
const lockLine = `<div style="display: flex; gap: 10px; align-items: flex-start;">${icon('lock', 16, 2, 'margin-top: 2px;')}${small('Mood stays in your account. It is never sent to analytics.')}</div>`;
const sheetBox = (title, body) => `<div role="dialog" aria-modal="true" aria-label="${title}" style="border-top: 2px solid ${c('ink')}; margin: 0 -16px -16px; padding: 8px 16px 20px; display: flex; flex-direction: column; gap: 14px;">
  <div style="display: flex; justify-content: center; padding-top: 2px;"><span style="width: 40px; height: 4px; background: ${c('rule')};"></span></div>
  <div style="display: flex; justify-content: space-between; align-items: center;">${h2(title)}<button aria-label="Close" style="width: 44px; height: 44px; margin-right: -10px; border: 0; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center;">${icon('x', 22, 2)}</button></div>
  ${body}
</div>`;
const live = (t) => `<span style="font-size: 12px; color: ${c('muted')}; border: 1px dashed ${c('rule')}; padding: 4px 8px; width: fit-content;">Screen reader: “${t}”</span>`;

// ---------- #68, #73 mood states ----------
const moodStates = {
  file: 'P1-MoodStates.dc.html', title: 'Mood: change, clear, energy later, not saved', w: 1200, h: 1720, row: 15,
  body: board('Mood states', 'Requests #68, #73. One tap sets the day’s mood. Energy is optional and can be added or changed any time from the mood row. Nothing about mood is ever a warning.', [
    slice('01', 'Mood set, no energy', `${moodRow(3, null)}`, 'Once a mood is set, the title row shows a text button on the right: “Add energy”. It opens the Energy sheet (03). The sheet after a pick (P1-MoodEnergy) opens only when the day has no energy yet.'),
    slice('02', 'Mood and energy set', `${moodRow(3, 2)}`, 'The button names the energy: “Energy · Steady”. Same sheet. Its accessible name is “Energy, Steady. Change”.'),
    slice('03', 'Energy sheet from the button', `${moodRow(3, 2)}${sheetBox('Energy', `${moodSaved(3)}${energyCtl(2)}${L.btnPrimary('Done', { ic: null })}${lockLine}`)}`, 'Title “Energy” (after a mood pick it stays “Mood saved”). An energy tap saves at once; tapping the selected one clears it. Done, ×, Esc and the scrim close it; focus returns to the button that opened it.'),
    slice('04', 'Another mood tapped', `${moodRow(4, 2)}${live('Mood changed to Great')}`, 'The new value replaces the old at once. Energy is kept: it describes the day, not the mood. No sheet, no toast; a polite live message only. No more XP: the +5 is once per day.'),
    slice('05', 'Selected mood tapped: cleared', `${moodRow(-1)}${live('Mood cleared')}`, 'The row goes back to unpicked and the energy button goes with it (energy needs a mood). No toast, no Undo: one tap sets it again, energy included if it was set. The day’s +5 XP stays.'),
    slice('06', 'Mood not saved · storage full', `${moodRow(1, null)}${L.toastError('Your mood wasn’t saved', 'This device is out of storage. Free up some space, then tap it again.')}`, 'The scale goes back to what was there before the tap (here: Low), and no sheet opens. Same error toast as P1-TickFailed, in the same place above the nav: role="alert", a close button, no Undo, no XP.'),
    slice('07', 'Mood not saved · other, and a failed clear', `${L.toastError('Your mood wasn’t saved', 'That change wasn’t saved on this device. Tap it again to try again.')}${L.toastError('Your mood is still Good', 'That change wasn’t saved on this device. Tap it again to try again.')}`, 'A failed change uses the first title; a failed clear says what stuck. Storage full on a clear: “This device is out of storage. Free up some space, then tap it again.” The toast stays until closed, the scale is tapped again, or another save succeeds.'),
    slice('08', 'Energy not saved, in the sheet', `${sheetBox('Mood saved', `${moodSaved(3)}${L.banner('alert', 'Energy wasn’t saved: this device is out of storage. Free up some space, then pick it again.')}${energyCtl(-1)}${L.btnPrimary('Done', { ic: null })}`)}`, 'The control goes back to what it was, and a banner sits directly above it, the control that retries. Other failures: “Energy wasn’t saved on this device. Pick it again to try again.” The banner clears on the next pick. Done still closes; the mood itself was saved.'),
    slice('', 'Rules', rules([
      'Every mood write appends one event (mood, energy) for the day; the latest wins and a null mood clears the day. Energy alone is the current mood with the new energy.',
      'The scale and the energy control show a tap at once and go back only if the write fails.',
      'XP: the first mood of the day earns +5, once. Changing, clearing and setting it again never adds or removes XP. No XP chip anywhere on mood.',
      'Past days: mood is for today only. The past-day mode doesn’t show the mood row (P1-PastDay).',
      'The energy button is 44px tall, its underline text 13/600; at large text it drops under “How’s today?” on its own line, left-aligned.',
    ]), ''),
  ]),
};

// ---------- #69 energy on laptop ----------
const lapHead = `<div style="display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid ${c('ink')}; padding-bottom: 12px;"><div style="display: flex; flex-direction: column; gap: 4px;">${label('Sunday 6 December', `color: ${c('muted')};`)}${h1('Today', 56)}</div></div>`;
const panel = (title, body) => `<aside role="dialog" aria-modal="true" aria-label="${title}" style="position: absolute; top: 0; right: 0; bottom: 0; width: min(400px, 100%); box-sizing: border-box; background: ${c('paper')}; border-left: 2px solid ${c('ink')}; padding: 24px 28px; display: flex; flex-direction: column; gap: 16px; overflow-y: auto;">
    <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid ${c('ink')}; padding-bottom: 10px;">${h2(title)}<button aria-label="Close" style="width: 44px; height: 44px; margin-right: -10px; border: 0; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center;">${icon('x', 22, 2)}</button></div>
    ${body}
  </aside>`;
const lapEnergy = {
  file: 'L1-MoodEnergy.dc.html', title: 'Mood · add energy, laptop panel', w: 1280, h: 800, row: 15, expand: true,
  body: `<div style="display: flex; flex-wrap: wrap; flex-grow: 1; align-items: stretch; position: relative;">
  ${L.sidebar('Today', SIDE_P1)}
  <main aria-hidden="true" style="flex: 999 1 560px; min-width: 0; padding: 32px 40px; display: flex; flex-wrap: wrap; gap: 40px; align-content: flex-start;">
    <div style="flex: 3 1 480px; min-width: 0; display: flex; flex-direction: column; gap: 20px;">${lapHead}</div>
    <div style="flex: 2 1 300px; min-width: 0; display: flex; flex-direction: column; gap: 28px; padding-top: 96px;">${moodRow(3, null)}</div>
  </main>
  <div aria-hidden="true" style="position: absolute; inset: 0; background: ${c('scrim')};"></div>
  ${panel('Mood saved', `${moodSaved(3)}${energyCtl(-1)}${L.btnPrimary('Done', { ic: null })}${lockLine}${small('On laptop the Energy sheet is this right panel, like Link and Help: 400px, scrim over the page, focus trapped inside. Opened from “Add energy” it is titled “Energy”. On close, focus returns to the mood button just picked, or to the energy button that opened it.', 'padding-top: 8px;')}`)}
</div>`,
};

// ---------- #70 level up on laptop ----------
const lapLevelUp = {
  file: 'L1-LevelUp.dc.html', title: 'Level up · laptop', w: 1280, h: 800, row: 15, expand: true,
  body: `<div role="dialog" aria-modal="true" aria-label="Level 7 reached" data-surface="signal" style="flex-grow: 1; background: ${c('signal')}; color: ${c('onSignal')}; display: flex; flex-direction: column;">
    <div style="display: flex; justify-content: space-between; align-items: center; min-height: 64px; padding: 0 40px; border-bottom: 2px solid ${c('onSignal')};">${label('Level up')}<button aria-label="Close" style="width: 44px; height: 44px; margin-right: -10px; border: 0; background: transparent; color: ${c('onSignal')}; display: flex; align-items: center; justify-content: center;">${icon('x', 22, 2)}</button></div>
    <div style="flex-grow: 1; display: flex; justify-content: center; padding: 56px 40px;">
      <div style="width: 100%; max-width: 640px; display: flex; flex-direction: column; gap: 16px;">
        <span class="num" style="font-size: 280px; font-weight: 800; letter-spacing: -0.06em; line-height: 0.8;">7</span>
        <span style="font-size: 40px; font-weight: 800; letter-spacing: -0.02em; padding-top: 16px;">Consistent</span>
        <p style="margin: 0; font-size: 18px; line-height: 1.45; max-width: 520px;">1,500 XP. It came from 61 ticks and 4 weekly targets over 23 days. XP never goes down.</p>
        <div style="display: flex; gap: 16px; align-items: center; flex-wrap: wrap; padding-top: 16px;">
          <a href="L1-Today.dc.html" style="min-height: 52px; padding: 0 28px; background: ${c('onSignal')}; color: ${c('signal')}; display: flex; align-items: center; justify-content: center; text-decoration: none; font-size: 15px; font-weight: 700;">Back to today</a>
          <a href="L1-Settings.dc.html" style="min-height: 44px; display: flex; align-items: center; font-size: 14px; font-weight: 600; color: ${c('onSignal')};">Change game settings</a>
        </div>
      </div>
    </div>
  </div>`,
};

// ---------- #71 welcome back ----------
const stillRow = (a, b, last) => `<div class="num" style="display: flex; justify-content: space-between; gap: 12px; padding: 12px 0; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`} font-size: 15px;"><span>${a}</span><span style="font-weight: 700; flex: none;">${b}</span></div>`;
const moreRow = (n) => `<div style="padding: 12px 0; border-bottom: 1px solid ${c('rule')}; font-size: 14px; color: ${c('muted')};">${n} more goals</div>`;
const still = (rows) => rows.length ? `<div style="display: flex; flex-direction: column;">${sectionHead('Still here')}${rows.join('')}</div>` : '';
const WB_LINE = 'Nothing was reset. Everything you’ve logged is where you left it. This week starts fresh.';
const wbTop = `${label('12 days since your last check-in', `color: ${c('muted')};`)}${h1('Welcome back.', 40)}${p(WB_LINE, 'font-size: 15px;')}`;
const LEVEL = ['Level', '6 · 1,240 XP'];
const welcomeStates = {
  file: 'P1-WelcomeBackStates.dc.html', title: 'Welcome back: what Still here lists', w: 1200, h: 1160, row: 15,
  body: board('Welcome back states', 'Request #71. Still here shows what kept going while the user was away: up to three goals, then the level. It never shows on an account that has no check-in yet.', [
    slice('01', 'Many goals', `${wbTop}${still([stillRow('Get fit by March', '19/48'), stillRow('Ship GritHouse Phase 1', '5/12 wks'), stillRow('Read 5 nights a week', '3/8 wks'), moreRow(2), stillRow(...LEVEL, true)])}`, 'Active goals only (not achieved or dropped), at most three: the ones with the most recent counted tick first, then newest. Over three, a muted “N more goals” line (no link; Goals is one tab away). Level is always the last row.'),
    slice('02', 'One goal', `${wbTop}${still([stillRow('Get fit by March', '19/48'), stillRow(...LEVEL, true)])}`, 'The same rows, as many as there are. Counts read as on the Goals list.'),
    slice('03', 'No goals', `${wbTop}${still([stillRow(...LEVEL, true)])}`, 'Level only. Nothing invites the user to make a goal here: this screen is about coming back, not setting up.'),
    slice('04', 'Game off', `${wbTop}${still([stillRow('Get fit by March', '19/48'), stillRow('Ship GritHouse Phase 1', '5/12 wks', true)])}`, 'No Level row. With no goals as well, the Still here section is left out and the buttons follow the sentence.'),
    slice('05', 'Game off, no goals', `${wbTop}${L.btnPrimary('Pick one habit for today', { href: 'P1-Today.dc.html' })}${L.btnSecondary('Log days I missed', { ic: 'calendar' })}`, 'The sentence is the same in every case, so it never names something the user doesn’t have.'),
    slice('', 'Rules', rules([
      'Shown once, on the first open of the app when the latest check-in is 7 or more days old by the device’s date. The label counts the days since that check-in.',
      'Never on an account with no check-in at all, however old: a new account has nothing to come back to. First run (P1-TodayEmpty) covers that.',
      'Once shown, it doesn’t show again until another 7-day gap follows a new check-in.',
      'Primary goes to Today; Secondary opens past-day mode on yesterday; the week strip reaches the other days.',
      'Same on phone and laptop (L1-WelcomeBack); only the layout differs.',
    ]), ''),
  ]),
};
const lapWelcome = {
  file: 'L1-WelcomeBack.dc.html', title: 'Welcome back · laptop', w: 1280, h: 800, row: 15, expand: true,
  body: `<div style="display: flex; flex-wrap: wrap; flex-grow: 1; align-items: stretch;">
  ${L.sidebar('Today', SIDE_P1)}
  <main style="flex: 999 1 560px; min-width: 0; padding: 32px 40px; display: flex; flex-direction: column; gap: 32px;">
    <div style="display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; border-bottom: 2px solid ${c('ink')}; padding-bottom: 12px;"><div style="display: flex; flex-direction: column; gap: 4px;">${label('12 days since your last check-in', `color: ${c('muted')};`)}${h1('Welcome back.', 72, 'letter-spacing: -0.04em;')}</div>${L.helpBtnSimple()}</div>
    <div style="display: flex; flex-wrap: wrap; gap: 40px 64px; align-items: flex-start;">
    <div style="flex: 1 1 360px; max-width: 520px; display: flex; flex-direction: column; gap: 16px;">
      ${p(WB_LINE, 'font-size: 16px;')}
      <div style="display: flex; gap: 12px; flex-wrap: wrap; padding-top: 8px;">${L.btnPrimary('Pick one habit for today', { href: 'L1-Today.dc.html', full: false })}${L.btnSecondary('Log days I missed', { href: 'L1-PastDay.dc.html', ic: 'calendar', full: false })}</div>
      ${small('You can log any of the last 7 days.')}
    </div>
    <div style="flex: 1 1 300px; max-width: 400px;">${still([stillRow('Get fit by March', '19/48'), stillRow('Ship GritHouse Phase 1', '5/12 wks'), stillRow('Read 5 nights a week', '3/8 wks'), moreRow(2), stillRow(...LEVEL, true)])}</div>
    </div>
  </main>
</div>`,
};

// ---------- #72 game off ----------
const toast2 = (title, line, xp) => L.toast(`<span style="font-size: 14px; font-weight: 700;">${title}</span><span class="num" style="font-size: 13px;">${line}</span>`, { xp });
const gameOff = {
  file: 'P1-GameOffStates.dc.html', title: 'Game off, a tick that earns no XP, a switch not saved', w: 1200, h: 1260, row: 15,
  body: board('Game off', 'Requests #72, #74. Off removes XP, levels and the level-up screen. The tick’s own feedback (animation, buzz, toast) belongs to the habit, not the game, and stays.', [
    slice('01', 'Settings · Game, layer off', `${sectionHead('Game')}${L.toggle('Game layer', false, { desc: 'XP and levels as feedback on progress. Goal progress shows either way.' })}${L.toggle('Celebrations', true, { desc: 'The tick animation. Off automatically when your phone asks for reduced motion.' })}${L.toggle('Haptics', true, { desc: 'A short buzz on each tick.' })}`, 'Celebrations and Haptics stay visible and usable. With the layer off, Celebrations’ line drops “and level-up” because there is none. Haptics buzz on each tick either way, as the plan says.'),
    slice('02', 'Tick toast, game off', `${toast2('Workout done', '+1 → Get fit by March · 20/48', null)}`, 'No XP chip; nothing takes its place. Undo keeps its position at the right.'),
    slice('03', 'Ticked again after Undo, game on', `${toast2('Workout done', '+1 → Get fit by March · 20/48', null)}`, 'XP is counted once per habit and day and never shrinks, so a second tick of the same day earns nothing new: the chip is left out, with no line about it. The level line doesn’t move.'),
    slice('04', 'Switch not saved · storage full', `${sectionHead('Game')}${L.toggle('Game layer', true, { desc: 'XP and levels as feedback on progress. Goal progress shows either way.' })}${L.toggle('Celebrations', true, { desc: 'Tick and level-up animations. Off automatically when your phone asks for reduced motion.' })}${L.toggle('Haptics', true, { desc: 'A short buzz on each tick.' })}${L.toastError('Haptics is still on', 'This device is out of storage. Free up some space, then try again.')}`, 'The switch shows the tap at once and goes back if the write fails. The not-saved toast (as P1-TickFailed) appears in the dock above the nav; on laptop, fixed at the bottom of the window. The title says what stuck: “&lt;Switch&gt; is still on” or “… still off”.'),
    slice('05', 'Switch not saved · other', `${L.toastError('Game layer is still on', 'That change wasn’t saved on this device. Tap the switch to try again.')}`, 'Same for every Settings switch, now and later. role="alert", close button, no Undo. It stays until closed, the switch is tapped again, or another save succeeds. Never a line under the row: the row stays as it was.'),
    slice('', 'Rules', rules([
      'Game off: no level line, no XP chip, no level-up screen or its bigger buzz, no XP on Welcome back or Results. Everything else is unchanged.',
      'Turning the layer back on shows the XP earned all along: XP is derived from the log, so nothing was lost while it was off.',
      'The tick buzz (10ms) follows Haptics only; the tick animation follows Celebrations and reduced motion.',
    ]), ''),
  ]),
};

// ---------- #75 level-up sentence ----------
const luCard = (n, name, sentence) => `<div data-surface="signal" style="background: ${c('signal')}; color: ${c('onSignal')}; padding: 16px; display: flex; flex-direction: column; gap: 8px;"><span class="num" style="font-size: 88px; font-weight: 800; letter-spacing: -0.06em; line-height: 0.8;">${n}</span><span style="font-size: 22px; font-weight: 800; letter-spacing: -0.02em; padding-top: 6px;">${name}</span><p style="margin: 0; font-size: 15px; line-height: 1.45;">${sentence}</p></div>`;
const levelStates = {
  file: 'P1-LevelUpStates.dc.html', title: 'Level up: the sentence in every case', w: 1200, h: 980, row: 15,
  body: board('Level-up sentence', 'Request #75. One sentence says what the XP came from, counting only what earned XP, in plain numbers. The name always shows.', [
    slice('01', 'Typical', luCard(7, 'Consistent', '1,500 XP. It came from 61 ticks, 4 weekly targets and 9 mood check-ins over 23 days. XP never goes down.'), 'Total XP at the moment of levelling (it can be a little over the threshold), with a thousands comma. Then the parts that earned anything, in this order: ticks, weekly targets, mood check-ins, weekly reviews.'),
    slice('02', 'Ones, and no weekly targets', luCard(2, 'Starter', '110 XP. It came from 9 ticks and 1 mood check-in over 4 days. XP never goes down.'), 'Each count agrees with its noun: “1 tick”, “1 weekly target”, “1 mood check-in”, “1 weekly review”. A part at zero is left out, never “0 weekly targets”. Two parts join with “and”; three or more with commas and a final “and”.'),
    slice('03', 'All in one day', luCard(2, 'Starter', '105 XP. It came from 10 ticks, all today. XP never goes down.'), 'The span runs from the day of the first XP to today, both counted. One day reads “, all today” instead of “over 1 day”.'),
    slice('04', 'Reached on a mood check-in', luCard(4, 'Regular', '420 XP. It came from 33 ticks, 2 weekly targets and 6 mood check-ins over 11 days. XP never goes down.'), 'Same sentence; the mood that tipped it over is counted with the rest. The screen waits until the Mood saved sheet closes, then opens.'),
    slice('05', 'Name unchanged from the last level', luCard(4, 'Regular', '420 XP. It came from 33 ticks and 2 weekly targets over 11 days. XP never goes down.'), 'The level name shows on every level-up, even when it is the same as the level before (3 and 4 are both Regular).'),
    slice('', 'Rules', rules([
      'Pattern: “&lt;XP&gt; XP. It came from &lt;parts&gt; over &lt;N&gt; days. XP never goes down.” One-day span: “It came from &lt;parts&gt;, all today.”',
      'Later milestones add their parts at the end of the list (tasks, journal entries) when they ship, the same way.',
      'Celebrations off, or reduced motion: the screen still opens, with no fade (instant). Game off: it never opens.',
      'Haptics: one longer pattern on level-up (30 ms, 60 ms pause, 30 ms), following the Haptics switch only. Celebrations and reduced motion don’t affect it. Game off: none.',
      'Two levels in one tick (possible at the lowest levels) show one screen for the highest level reached.',
    ]), ''),
  ]),
};

// ---------- #78, #80 large text, and the tick that levels up ----------
const frame200 = (inner, { bg = null } = {}) => `<div style="display: flex; flex-direction: column; gap: 6px;"><span class="num" style="font-size: 12px; color: ${c('muted')};">320 px wide · 200% text</span><div style="width: 320px; box-sizing: border-box; border: 1px dashed ${c('muted')}; padding: 0 20px 20px; display: flex; flex-direction: column; gap: 16px; ${bg ? `background: ${bg}; color: ${c('onSignal')};` : ''}">${inner}</div></div>`;
const bigLevelUp = `<div style="display: flex; justify-content: space-between; align-items: center; min-height: 56px; border-bottom: 2px solid ${c('onSignal')};"><span style="${LABEL} font-size: 22px;">Level up</span><button aria-label="Close" style="width: 44px; height: 44px; margin-right: -10px; border: 0; background: transparent; color: ${c('onSignal')}; display: flex; align-items: center; justify-content: center;">${icon('x', 22, 2)}</button></div>
  <div tabindex="-1" style="display: flex; flex-direction: column; gap: 4px; padding-top: 16px; outline: 2px solid ${c('onSignal')}; outline-offset: 4px;"><span class="num" aria-hidden="true" style="font-size: 200px; font-weight: 800; letter-spacing: -0.06em; line-height: 0.8;">7</span><span style="font-size: 48px; font-weight: 800; letter-spacing: -0.02em; line-height: 1.1; padding-top: 12px;">Consistent</span></div>
  <p style="margin: 0; font-size: 32px; line-height: 1.4;">1,500 XP. It came from 61 ticks, 4 weekly targets and 9 mood check-ins over 23 days. XP never goes down.</p>
  <a href="#" style="min-height: 52px; background: ${c('onSignal')}; color: ${c('signal')}; display: flex; align-items: center; padding: 8px 18px; text-decoration: none; font-size: 30px; font-weight: 700; line-height: 1.2;">Back to today</a>
  <a href="#" style="min-height: 44px; display: flex; align-items: center; font-size: 28px; font-weight: 600; line-height: 1.2; color: ${c('onSignal')};">Change game settings</a>`;
const bigBtn = (t, { primary = false, ic = null } = {}) => `<a href="#" style="min-height: 52px; box-sizing: border-box; ${primary ? `background: ${c('ink')}; color: ${c('inv')};` : `color: ${c('ink')};`} border: 2px solid ${c('ink')}; display: flex; align-items: flex-start; ${primary ? 'justify-content: space-between;' : ''} gap: 12px; padding: 10px 16px; text-decoration: none; font-size: 30px; font-weight: 700; line-height: 1.2;">${ic ? icon(ic, 18, 2, 'flex: none; margin-top: 9px;') : ''}<span style="text-align: left;">${t}</span>${primary ? icon('arrowR', 18, 2.5, 'flex: none; margin-top: 9px;') : ''}</a>`;
const bigStill = (a, b, last) => `<div class="num" style="display: flex; flex-direction: column; gap: 2px; padding: 12px 0; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`}"><span style="font-size: 30px; line-height: 1.25;">${a}</span><span style="font-size: 30px; font-weight: 700; line-height: 1.25;">${b}</span></div>`;
const bigWelcome = `<div style="display: flex; align-items: center; justify-content: space-between; min-height: 56px; border-bottom: 2px solid ${c('ink')};"><span style="${LABEL} font-size: 22px;">GritHouse</span>${L.helpBtnSimple()}</div>
  <span style="${LABEL} font-size: 22px; color: ${c('muted')}; line-height: 1.3;">12 days since your last check-in</span>
  <h1 style="margin: 0; font-size: 54px; font-weight: 800; letter-spacing: -0.03em; line-height: 1.02;">Welcome back.</h1>
  <p style="margin: 0; font-size: 30px; line-height: 1.4; color: ${c('ink2')};">${WB_LINE}</p>`;
const largeStates = {
  file: 'P1-GameLargeText.dc.html', title: 'Level up and Welcome back at large text; the level-up tick toast', w: 1200, h: 2160, row: 15,
  body: board('Level up, Welcome back: large text', 'Requests #78, #80. The big number is a picture of the level, so it is sized to the screen, not the text. Everything else follows the 18em rule.', [
    slice('01', 'Level up at 320 · 200%', frame200(bigLevelUp, { bg: c('signal') }), 'The number is min(12.5rem, 62.5vw, 30vh) on phone (200px here and on a 390 phone; smaller on short screens) and min(17.5rem, 35vh) on laptop. It doesn’t grow with text: it is aria-hidden, and the name line carries “Level 7, Consistent” for screen readers. The name is min(1.75rem, 15vw) (48px here; 28px at 100%), so “Consistent” stays whole in the wide Linux fonts; on laptop min(2.5rem, 15vw). When the rest is taller than the screen, the dialog scrolls as one column (top bar included).'),
    slice('02', 'Focus on open', rules([
      'Focus goes to the heading (the number and name, tabindex -1, outlined in on-signal), not to “Back to today”. The top of the dialog is then always in view, and screen readers hear the level first. This replaces “focus starts on Back to today” (#70) on phone and laptop.',
      'Tab reaches Back to today, then Change game settings, then Close. Esc closes from anywhere.',
      'At 100% text on a 390 phone and on laptop, everything fits without scrolling.',
    ]), ''),
    slice('03', 'Welcome back at 320 · 200%', frame200(`${bigWelcome}${bigBtn('Pick one habit for today', { primary: true })}${bigBtn('Log days I missed', { ic: 'calendar' })}`), 'Display H1s on phone are min(their size, 17vw): 48px on a 412 phone at 100%, about 61px at 360 · 150%, 54px at 320 · 200%. That holds “Welcome” whole even in the wide Linux fonts, and it is the same rule for every display H1 (it replaces the 1.5rem floor).'),
    slice('04', 'Buttons that wrap', rules([
      'A button whose label wraps keeps its label left-aligned. The icon belongs to the label: a leading icon (calendar) sits at the start of the first line, top-aligned; the Primary’s trailing arrow stays at the right, top-aligned with the first line.',
      'Primary is left-aligned at every size (label left, arrow right), so it never switches to centred.',
      'Secondary is centred while its label fits one line; once it wraps, the icon and label move to the left together. The button grows; min height 52px (48 for Secondary) stays.',
    ]), ''),
    slice('05', 'Still here at 320 · 200%', frame200(`${sectionHead('Still here')}${bigStill('Get fit by March', '19/48')}${bigStill('Ship GritHouse Phase 1', '5/12 wks')}${bigStill('Level', '8 · 2,005 XP', true)}`), 'The #77 rule: below 15.5em the value drops under the name, left-aligned, bold. It wraps only at its “ · ” (“2,005 XP” and “19/48” never split), so “8 · 2,005” / “XP” can’t happen.'),
    slice('06', 'A tick that levels up (#80)', `${L.levelSubtle(7, 1500, 2100)}${L.toast(`<span style="font-size: 14px; font-weight: 700;">Weekly target hit</span><span class="num" style="font-size: 13px;">Code for an hour → Ship GritHouse Phase 1 · 6/12 wks</span>`, { xp: '+65 XP' })}`, 'The tick’s toast waits behind the Level-up screen and appears when it closes (Back to today, Close, Esc), with its full 4-second hold starting then. Undo works as usual: it unticks the habit, and the level stays, because XP never goes down. Change game settings goes to Settings; the toast shows on the way back to Today, like any toast still due.'),
    slice('', 'Rules', rules([
      'Order for a levelling tick: the box fills and buzzes, the Level-up screen opens, the toast waits. On close, focus returns to the tick box, then the toast appears and is announced.',
      'Game off: no Level-up screen, so the toast shows at once (without its XP chip).',
      'A levelling mood pick: the Mood saved sheet first, then the Level-up screen (P1-LevelUpStates).',
    ]), ''),
  ]),
};

module.exports = [moodStates, lapEnergy, lapLevelUp, welcomeStates, lapWelcome, gameOff, levelStates, largeStates];
