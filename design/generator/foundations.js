const L = require('./lib.js');
const { c, icon, label, LABEL, h1, h2, p, sectionHead, bar } = L;

const swatch = (name, tok, use) => `<div style="display: flex; flex-direction: column; border: 1px solid ${c('ink')};">
  <div style="height: 64px; background: ${c(tok)}; border-bottom: 1px solid ${c('ink')};"></div>
  <div style="padding: 8px 10px; display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 13px; font-weight: 700;">${name}</span><span class="num" style="font-size: 12px; color: ${c('muted')};">--gh-${tok} · ${c(tok)}</span><span style="font-size: 12px; color: ${c('ink2')}; line-height: 1.35;">${use}</span></div>
</div>`;

const principle = (n, t, d) => `<div style="display: flex; flex-direction: column; gap: 6px; padding: 14px 0; border-top: 1px solid ${c('rule')};">
  <span class="num" style="font-size: 12px; font-weight: 700; color: ${c('ink')};">${n}</span>
  <span style="font-size: 17px; font-weight: 700; letter-spacing: -0.01em;">${t}</span>
  ${p(d, 'font-size: 14px;')}
</div>`;

const typeRow = (name, spec, sample, style) => `<div style="display: grid; grid-template-columns: 180px minmax(0, 1fr); gap: 20px; align-items: baseline; padding: 12px 0; border-top: 1px solid ${c('rule')};">
  <div style="display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 13px; font-weight: 700;">${name}</span><span class="num" style="font-size: 12px; color: ${c('muted')};">${spec}</span></div>
  <div style="${style}">${sample}</div>
</div>`;

const voice = (doT, dontT) => `<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1px; background: ${c('ink')}; border: 1px solid ${c('ink')};">
  <div style="background: ${c('paper')}; padding: 10px 12px; display: flex; gap: 8px; align-items: flex-start;">${icon('check', 16, 2.5, 'margin-top: 2px;')}<span style="font-size: 14px; line-height: 1.4;">${doT}</span></div>
  <div style="background: ${c('paper')}; padding: 10px 12px; display: flex; gap: 8px; align-items: flex-start; color: ${c('muted')};">${icon('x', 16, 2.5, 'margin-top: 2px;')}<span style="font-size: 14px; line-height: 1.4; text-decoration: line-through;">${dontT}</span></div>
</div>`;

const main = {
  file: 'Main.dc.html', title: 'Foundations', page: 'foundations', w: 1200, h: 1900, row: 0,
  body: `<div style="padding: 48px 56px; display: flex; flex-direction: column; gap: 40px;">
  <div style="display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid ${c('ink')}; padding-bottom: 14px;">
    <div style="display: flex; flex-direction: column; gap: 8px;">${label('GritHouse design · v1 · Dec 2026', `color: ${c('muted')};`)}${h1('Foundations', 64, 'letter-spacing: -0.04em;')}</div>
    <span style="font-size: 15px; color: ${c('ink2')}; max-width: 420px; text-align: right; line-height: 1.45;">A Swiss grid for a forgiving habit tracker. Ink on paper, one signal colour for progress, square corners, system fonts.</span>
  </div>

  <div style="display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 24px;">
    ${principle('01', 'Goals are the hero', 'Every habit shows the goal it feeds, and every tick shows that goal move: “+1 → Get fit by March · 20/48”.')}
    ${principle('02', 'Forgiving, never strict', 'No streak counters, no resets, no red for a miss. Progress reads “3 of 4 this week”. Any of the last 7 days stays loggable.')}
    ${principle('03', 'The game is quiet feedback', 'XP and levels confirm progress and are never taken away. Users choose Off, Subtle (default) or Full in Settings. Signal marks progress, not prizes.')}
    ${principle('04', 'Instant on a cheap phone', 'System fonts, flat colour, inline SVG icons, no images. Each tap answers in under 100 ms, saved on the device first.')}
    ${principle('05', 'Plain adult tone', 'Short sentences, no exclamation marks, no mascots or emoji. Say what happened and what it moved.')}
  </div>

  <div style="display: flex; flex-direction: column; gap: 14px;">
    ${sectionHead('Colour · switch Theme in Tweaks to see dark', '10 tokens')}
    <div style="display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 16px;">
      ${swatch('Paper', 'paper', 'Page ground. Warm off-white; never pure white.')}
      ${swatch('Surface', 'surface', 'Inputs and raised fields only.')}
      ${swatch('Ink', 'ink', 'Text, 2px structure rules, done boxes, primary buttons.')}
      ${swatch('Ink 2', 'ink2', 'Body copy and secondary text.')}
      ${swatch('Muted', 'muted', 'Labels, meta, captions. Passes 4.5:1 on paper.')}
      ${swatch('Rule', 'rule', '1px list dividers. Decorative, never a control edge.')}
      ${swatch('Track', 'track', 'Empty part of progress bars and rings.')}
      ${swatch('Signal', 'signal', 'Progress moments only: goal moves, XP, level, today.')}
      ${swatch('On signal', 'onSignal', 'Text on a signal fill.')}
      ${swatch('Inverse', 'inv', 'Text on ink fills (buttons, toasts, done boxes).')}
    </div>
    <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px;">
      ${p('<b>Signal is scarce.</b> At most one or two signal marks per screen. It never colours a miss, an error or a destructive action: those use ink plus words.', 'font-size: 14px;')}
      ${p('<b>Signal is red, #C8290F (dark #FF6A4D).</b> Build with this. From M14 users may swap it for blue, green or ink on the Appearance screen; each swap has its own light and dark value.', 'font-size: 14px;')}
      ${p('<b>State is never colour alone.</b> Done = filled box + tick + the word “Done”. Selected = ink fill + aria-pressed. Lightness carries the difference.', 'font-size: 14px;')}
    </div>
  </div>

  <div style="display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 48px;">
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Type · system fonts only (plan: perf budget)', 'system-ui')}
      ${typeRow('Display', '48 / 800 / −0.03em / 1.0', 'Today', 'font-size: 48px; font-weight: 800; letter-spacing: -0.03em; line-height: 1;')}
      ${typeRow('Title 1', '40 / 800 / −0.03em', 'Get fit by March', 'font-size: 40px; font-weight: 800; letter-spacing: -0.03em; line-height: 1.02;')}
      ${typeRow('Title 2', '22 / 700 / −0.02em', 'Link to a goal', 'font-size: 22px; font-weight: 700; letter-spacing: -0.02em;')}
      ${typeRow('Row title', '16 / 600', 'Code for an hour', 'font-size: 16px; font-weight: 600;')}
      ${typeRow('Body', '15 / 400 / 1.45', 'Nothing resets. Log a missed day from the week strip.', `font-size: 15px; line-height: 1.45; color: ${c('ink2')};`)}
      ${typeRow('Meta', '12–13 / 400–600, tabular', '3 of 4 this week · 19/48', `font-size: 13px; color: ${c('muted')}; font-variant-numeric: tabular-nums;`)}
      ${typeRow('Label', '11 / 600 / +0.12em / caps', 'This week', `${LABEL}`)}
      ${p('Numbers are always tabular (<code>font-variant-numeric: tabular-nums</code>) so counts don’t jiggle as they change. Text scales with the user’s setting: sizes in rem in code, tested at 200%.', 'font-size: 13px; margin-top: 12px;')}
    </div>
    <div style="display: flex; flex-direction: column; gap: 20px;">
      <div style="display: flex; flex-direction: column;">
        ${sectionHead('Space & shape')}
        <div style="display: flex; align-items: flex-end; gap: 10px; padding: 16px 0;">
          ${[4, 8, 12, 16, 20, 24, 32, 40].map((s) => `<div style="display: flex; flex-direction: column; align-items: center; gap: 6px;"><div style="width: ${s}px; height: ${s}px; background: ${c('ink')};"></div><span class="num" style="font-size: 11px; color: ${c('muted')};">${s}</span></div>`).join('')}
        </div>
        ${p('4 px base. Phone gutters 20, laptop 40. Radius is <b>0</b> everywhere; only rings and the help mark are round.', 'font-size: 14px;')}
      </div>
      <div style="display: flex; flex-direction: column; gap: 10px;">
        ${sectionHead('Lines')}
        <div style="display: flex; align-items: center; gap: 12px;"><div style="width: 80px; height: 2px; background: ${c('ink')};"></div><span style="font-size: 13px;">2px ink · structure: under top bars, section heads, nav</span></div>
        <div style="display: flex; align-items: center; gap: 12px;"><div style="width: 80px; height: 1px; background: ${c('rule')};"></div><span style="font-size: 13px;">1px rule · between list rows</span></div>
        <div style="display: flex; align-items: center; gap: 12px;"><div style="width: 80px; height: 0; border-top: 1px dashed ${c('muted')};"></div><span style="font-size: 13px;">1px dashed · “not yet”: unlinked, dropped</span></div>
      </div>
      <div style="display: flex; flex-direction: column; gap: 10px;">
        ${sectionHead('Targets & focus')}
        <div style="display: flex; align-items: center; gap: 16px;">
          <div style="width: 44px; height: 44px; border: 2px solid ${c('ink')}; box-sizing: border-box; outline: 3px solid ${c('ink')}; outline-offset: 3px;"></div>
          ${p('44 × 44 for check-ins and main buttons (plan, above WCAG’s 24). Focus: 3px ink outline, 3px offset (on-signal colour on the level-up screen). Never signal. Bottom nav never covers the focused item: <code>scroll-padding-bottom</code> = nav height.', 'font-size: 13px;')}
        </div>
      </div>
    </div>
  </div>

  <div style="display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 48px;">
    <div style="display: flex; flex-direction: column; gap: 10px;">
      ${sectionHead('Voice')}
      ${voice('3 of 4 this week', 'Streak: 0 days')}
      ${voice('Missed Thursday? Log it from the week strip.', 'You broke your streak!')}
      ${voice('+1 → Get fit by March · 20/48', 'Great job!! You’re on fire')}
      ${voice('Not counting towards anything · Link to goal', 'Unassigned habit')}
      ${voice('Welcome back. Everything you built is still here.', 'You’ve been gone 12 days. Let’s get back on track!')}
    </div>
    <div style="display: flex; flex-direction: column; gap: 10px;">
      ${sectionHead('Motion')}
      ${[
        ['Tick', '120 ms', 'Box fills ink, tick draws. Haptic 10 ms. The goal bar under the row grows in 240 ms.'],
        ['Toast', '180 ms in, 4 s hold', 'Slides up above the nav with the goal move and Undo. Replaced, not stacked.'],
        ['Weekly target hit', '400 ms', 'The row’s “4 of 4” turns signal; the toast says “Weekly target hit”.'],
        ['Level up', '600 ms', 'Full-screen signal card fades in; one tap dismisses it.'],
        ['Reduce motion', '0 ms', 'All of the above become instant state changes. Haptics have their own switch.'],
      ].map(([a, b, d]) => `<div style="display: grid; grid-template-columns: 150px 120px minmax(0, 1fr); gap: 12px; padding: 9px 0; border-bottom: 1px solid ${c('rule')}; font-size: 13px; line-height: 1.4;"><b>${a}</b><span class="num" style="color: ${c('muted')};">${b}</span><span>${d}</span></div>`).join('')}
    </div>
  </div>
</div>`,
};

// ---------- Components ----------
const cell = (t, inner, extra = '') => `<div style="display: flex; flex-direction: column; gap: 12px; ${extra}">${label(t, `color: ${c('muted')};`)}${inner}</div>`;

const components = {
  file: 'Components.dc.html', title: 'Components', page: 'foundations', w: 1200, h: 1880, row: 0,
  body: `<div style="padding: 48px 56px; display: flex; flex-direction: column; gap: 36px;">
  <div style="display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid ${c('ink')}; padding-bottom: 14px;">
    ${h1('Components', 56, 'letter-spacing: -0.04em;')}
    <span style="font-size: 14px; color: ${c('ink2')};">Each one is drawn at real size. Names match the skill’s component list.</span>
  </div>

  <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 40px;">
    ${cell('Habit row · not done, linked', `<div style="width: 350px;">${L.habitRow({ name: 'Code for an hour', cue: 'After dinner, at the desk', week: '3 of 4 this week', goal: { name: 'Ship GritHouse Phase 1', cur: 5, total: 12, unit: 'wks' }, last: true })}</div>`)}
    ${cell('Habit row · done today', `<div style="width: 350px;">${L.habitRow({ name: 'Workout', cue: 'After work, 6 pm', week: '2 of 3 this week', done: true, goal: { name: 'Get fit by March', cur: 20, total: 48, hot: true }, last: true })}</div>`)}
    ${cell('Habit row · unlinked', `<div style="width: 350px;">${L.habitRow({ name: 'Stretch, 10 min', cue: 'When I get out of bed', week: '4 of 7 this week', unlinked: true, last: true })}</div>`)}
  </div>

  <div style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 40px;">
    ${cell('Check-in box', `<div style="display: flex; gap: 16px; align-items: center;">${L.checkBox(false, 'Read')} ${L.checkBox(true, 'Read')}<div style="width: 44px; height: 44px; border: 2px solid ${c('ink')}; box-sizing: border-box; outline: 3px solid ${c('ink')}; outline-offset: 3px;"></div></div>${L.small('Empty · Done · Focused. 44px, 2px ink. Done adds the word “Done” in the row.')}`)}
    ${cell('Quantity stepper (M11)', `<div style="display: flex; align-items: center; border: 2px solid ${c('ink')}; width: fit-content;"><button aria-label="Remove one glass" style="width: 44px; height: 44px; border: 0; border-right: 2px solid ${c('ink')}; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center;">${icon('minus', 18, 2.5)}</button><span class="num" style="min-width: 76px; text-align: center; font-size: 15px; font-weight: 700;">5 / 8</span><button aria-label="Add one glass" style="width: 44px; height: 44px; border: 0; border-left: 2px solid ${c('ink')}; background: ${c('ink')}; color: ${c('inv')}; display: flex; align-items: center; justify-content: center;">${icon('plus', 18, 2.5)}</button></div>${L.small('Replaces the box for quantity habits. Long-press + to type a number.')}`)}
    ${cell('Goal line', `<div style="width: 240px;">${L.goalLine({ name: 'Get fit by March', cur: 20, total: 48, hot: true })}</div>${L.small('Arrow + goal + count, 3px bar. Signal fill only on the row just ticked.')}`)}
    ${cell('Goal status', `<div style="display: flex; gap: 8px; flex-wrap: wrap;">${L.statusTag('Not started')}${L.statusTag('In progress')}${L.statusTag('Achieved')}${L.statusTag('Dropped')}</div>${L.small('Outline, ink, signal fill, dashed. The word carries the meaning.')}`)}
  </div>

  <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 40px;">
    ${cell('Week strip · the last 7 days', `<div style="width: 350px;">${L.weekStrip(6)}</div>${L.small('Each day shows how much got done. Tap a past day to log it. Only today and the 6 days before are shown; all of them can be logged.')}`)}
    ${cell('Mood · one tap (M5)', `<div style="width: 350px;">${L.moodRow(3)}</div>${L.small('Numbers and words, never faces or emoji. Scale is customisable in M14.')}`)}
    ${cell('Tick toast', `<div style="width: 350px;">${L.toast(`<span style="font-size: 14px; font-weight: 700;">Workout done</span><span class="num" style="font-size: 13px;">+1 → Get fit by March · 20/48</span>`)}</div>${L.small('Above the nav, 4 s. XP chip hidden when the game is Off.')}`)}
  </div>

  <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 40px;">
    ${cell('Level line · every Today, game on', `<div style="width: 350px;">${L.levelSubtle()}</div>${L.small("Under the Today title. Tapping it opens game settings.")}`)}
    ${cell('Level card · user setting Game = Full (M14)', `<div style="width: 350px;">${L.levelFull()}</div>${L.small('Replaces the level line only when the user picks Full.')}`)}
    ${cell('Area rings (M10)', `<div style="display: flex; gap: 20px;">${L.ring(80, 'Health', { color: c('ink') })}${L.ring(55, 'Craft')}${L.ring(100, 'Mind', { color: c('signal') })}</div>${L.small('Weekly 0–100%, resets Monday. Signal only at 100%.')}`)}
  </div>

  <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 40px;">
    ${cell('Buttons', `<div style="display: flex; flex-direction: column; gap: 10px; width: 320px;">${L.btnPrimary('Save habit')}${L.btnSecondary('Add habit', { ic: 'plus' })}<div>${L.btnText('Skip for now')}</div></div>`)}
    ${cell('Field', `<div style="width: 320px; display: flex; flex-direction: column; gap: 14px;">${L.field('Habit name', 'Read 20 pages', { id: 'cmp-name' })}${L.field('Email', '', { id: 'cmp-mail', placeholder: 'you@example.com', hint: 'Pasting is fine. We send a sign-in link.' })}</div>`)}
    ${cell('Switch · Segmented control', `<div style="width: 320px; display: flex; flex-direction: column; gap: 12px;">${L.toggle('Game layer', true, { desc: 'XP and levels as feedback', id: 'cmp-game' })}${L.segmented(['Off', 'Subtle', 'Full'], 1, { lbl: 'Game' })}</div>${L.small('Settings controls. The switch ships in M5; the segmented control replaces it in M14 (default Subtle).')}`)}
  </div>

  <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 40px;">
    ${cell('Top bar', `<div style="width: 350px;">${L.topBar('GritHouse', { sync: 'saved' })}</div>${L.small('Context label left. Sync state and Help on the right, same place on every screen (WCAG 3.2.6).')}`)}
    ${cell('Sync states', `<div style="display: flex; flex-direction: column; gap: 10px;">${L.syncPill('saved')}${L.syncPill('syncing')}${L.syncPill('synced')}${L.syncPill('offline')}</div>${L.small('Never blocks a tap. Offline is information, not an error.')}`)}
    ${cell('Section head · list row', `<div style="width: 350px;">${L.sectionHead('This week', '4 habits')}${L.listRow('Export data', { sub: 'JSON and CSV', ic: 'download', last: true })}</div>`)}
  </div>

  <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 40px;">
    ${cell('Banner', `<div style="width: 350px; display: flex; flex-direction: column; gap: 10px;">${L.banner('chart', 'Your week is ready to review.', { action: 'Open', tone: 'signal' })}${L.banner('calendar', 'Logging for Thu 3 Dec', { action: 'Back to today' })}</div>`)}
    ${cell('Phone nav · Phase 1', `<div style="width: 350px; border: 1px solid ${c('rule')};">${L.navPhone('Today')}</div>`)}
    ${cell('Phone nav · Phase 2', `<div style="width: 350px; border: 1px solid ${c('rule')};">${L.navPhone('Today', L.NAV_P2)}</div>${L.small('Inbox capture is the + in the top bar on every screen (two taps).')}`)}
  </div>
</div>`,
};

// ---------- States: game intensity, sync, empty ----------
const todayHead = (mode) => `<div style="width: 350px; display: flex; flex-direction: column; gap: 14px; border: 1px solid ${c('rule')}; padding: 0 16px 16px;">
  ${L.topBar('GritHouse')}
  <div style="display: flex; justify-content: space-between; align-items: baseline;">${h1('Today', 40)}<span class="num" style="font-size: 14px; color: ${c('muted')};">2 of 5 done</span></div>
  ${mode === 'subtle' ? L.levelSubtle() : ''}${mode === 'full' ? L.levelFull() : ''}
  ${L.habitRow({ name: 'Workout', cue: 'After work, 6 pm', week: '2 of 3 this week', done: true, goal: { name: 'Get fit by March', cur: 20, total: 48, hot: mode !== 'off' }, last: true, extra: mode === 'full' ? `<span class="num" style="font-size: 12px; font-weight: 700; color: ${c('signal')};">+15 XP</span>` : '' })}
  ${L.toast(`<span style="font-size: 14px; font-weight: 700;">Workout done</span><span class="num" style="font-size: 13px;">+1 → Get fit by March · 20/48</span>`, { xp: mode === 'off' ? '' : '+15 XP' })}
</div>`;

const states = {
  file: 'States.dc.html', title: 'States & game setting', page: 'foundations', w: 1200, h: 1280, row: 0,
  body: `<div style="padding: 48px 56px; display: flex; flex-direction: column; gap: 36px;">
  <div style="display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid ${c('ink')}; padding-bottom: 14px;">
    ${h1('States', 56, 'letter-spacing: -0.04em;')}
    <span style="font-size: 14px; color: ${c('ink2')};">What changes with the game setting, the network and an empty account.</span>
  </div>
  <div style="display: flex; flex-direction: column; gap: 14px;">
    ${sectionHead('Game setting · chosen by the user in Settings; build all three', 'default: Subtle')}
    <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 32px;">
      <div style="display: flex; flex-direction: column; gap: 10px;">${label('Off · user setting, ships M5')}${todayHead('off')}${p('No level, no XP anywhere. Goal progress, the toast and everything else stay exactly the same: goals are the product, not the game.', 'font-size: 13px;')}</div>
      <div style="display: flex; flex-direction: column; gap: 10px;">${label('Subtle · default, ships M5 as “on”')}${todayHead('subtle')}${p('3px level line under the title, XP chip in the tick toast, level-up as the full-screen card. Until M14 the setting is just on/off and on means this.', 'font-size: 13px;')}</div>
      <div style="display: flex; flex-direction: column; gap: 10px;">${label('Full · user setting, ships M14')}${todayHead('full')}${p('Level card replaces the line, XP shows on a row after its tick, the week’s quest sits on Today. See P2-TodayFull.', 'font-size: 13px;')}</div>
    </div>
  </div>
  <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 32px;">
    <div style="display: flex; flex-direction: column; gap: 12px;">
      ${sectionHead('Offline')}
      <div style="border: 1px solid ${c('rule')}; padding: 0 16px 16px; display: flex; flex-direction: column; gap: 12px;">${L.topBar('GritHouse', { sync: 'offline' })}${L.habitRow({ name: 'Read 20 pages', cue: 'In bed, before lights out', week: '4 of 5 this week', done: true, goal: { name: 'Read 5 nights a week', cur: 3, total: 8, unit: 'wks' }, last: true })}</div>
      ${p('Ticks work the same offline. The pill counts changes waiting; tapping it explains they’ll sync when the phone is back online. No banners, no blocking.', 'font-size: 13px;')}
    </div>
    <div style="display: flex; flex-direction: column; gap: 12px;">
      ${sectionHead('Synced from another device')}
      <div style="border: 1px solid ${c('rule')}; padding: 12px 16px 16px; display: flex; flex-direction: column; gap: 12px;">${L.banner('sync', 'Your freeze balance changed after syncing. One freeze spent on Tue was undone.', { action: 'Why?' })}${L.banner('pen', '“Sunday notes” was edited on two devices. Both versions are kept.', { action: 'Compare', href: 'P2-JournalConflict.dc.html' })}</div>
      ${p('Merges are silent except the two cases the plan says to tell the user about: freeze overspend and two-device journal edits.', 'font-size: 13px;')}
    </div>
    <div style="display: flex; flex-direction: column; gap: 12px;">
      ${sectionHead('Errors')}
      <div style="border: 1px solid ${c('rule')}; padding: 12px 16px 16px; display: flex; flex-direction: column; gap: 12px;">${L.banner('mail', 'That sign-in link has expired. Links last 15 minutes.', { action: 'Send new' })}${L.banner('cloudOff', 'Export needs a connection. Your data is safe on this phone.', { action: 'Retry' })}</div>
      ${p('Errors are ink, with an icon and a fix. Never red, never a dead end.', 'font-size: 13px;')}
    </div>
  </div>
</div>`,
};

module.exports = [main, components, states];
