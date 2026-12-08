const L = require('./lib.js');
const { c, icon, label, LABEL, h1, h2, p, small, sectionHead, bar, phone, topBar } = L;
const { HC, GOALS, HABITS, weekLabel } = require('./data.js');

const rowOf = (h, over = {}) => Object.assign({ name: h.name, color: h.color, cue: h.cue, week: weekLabel(h), done: h.done, goal: h.goal, unlinked: h.unlinked }, over);
const habitList = (overrides = {}) => HABITS.map((h, i) => L.habitRow(rowOf(h, Object.assign({ last: i === HABITS.length - 1 }, overrides[h.id] || {})))).join('');

// ---------------- M1 ----------------
const signIn = {
  file: 'P1-SignIn.dc.html', title: 'Sign in', w: 390, h: 844, row: 0,
  body: phone(`
    <div style="display: flex; justify-content: space-between; align-items: center; min-height: 48px; border-bottom: 2px solid ${c('ink')};"><span style="font-size: 17px; font-weight: 800; letter-spacing: -0.02em;">GritHouse</span>${L.helpBtnSimple()}</div>
    <div style="display: flex; flex-direction: column; gap: 12px; padding-top: 48px;">
      ${h1('Habits that move your goals.', 44)}
      ${p('Sign in with your email. No password to remember.')}
    </div>
    <div style="display: flex; flex-direction: column; gap: 14px; padding-top: 16px;">
      ${L.field('Email', '', { id: 'si-email', type: 'email', placeholder: 'you@example.com', hint: 'Pasting is fine. Only your email is stored, no name.' })}
      ${L.btnPrimary('Email me a sign-in link', { href: 'P1-CheckEmail.dc.html' })}
    </div>
    <div style="margin-top: auto; display: flex; gap: 10px; align-items: flex-start; border-top: 1px solid ${c('rule')}; padding-top: 14px;">${icon('shield', 18, 2)}${small('No ads, no trackers. Your data is never sold. Everything you log is saved on this device first and works offline.')}</div>
  `, { pad: '0 20px 28px' }),
};

const checkEmail = {
  file: 'P1-CheckEmail.dc.html', title: 'Check your email', w: 390, h: 844, row: 0,
  body: phone(`
    ${topBar('Sign in', { sync: null, back: 'P1-SignIn.dc.html' })}
    <div style="display: flex; flex-direction: column; gap: 12px; padding-top: 32px;">
      ${icon('mail', 40, 2)}
      ${h1('Check your email', 40)}
      ${p('We sent a sign-in link to <b>you@example.com</b>. Open the email on this device and tap the link.')}
    </div>
    <div style="display: flex; gap: 10px; align-items: flex-start; border-top: 1px solid ${c('rule')}; border-bottom: 1px solid ${c('rule')}; padding: 14px 0;">${icon('alert', 18, 2, 'flex-shrink: 0; margin-top: 1px;')}${p('The link only works in this browser, where you asked for it. Opened anywhere else, it’s used up and you’ll need a new one.', 'font-size: 14px;')}</div>
    <div style="display: flex; justify-content: space-between; padding-top: 4px;">${L.textWait('Send again in 0:52')}${L.btnText('Use a different email', { href: 'P1-SignIn.dc.html' })}</div>
    <div style="margin-top: auto;">${small('The link lasts 15 minutes and works once.')}</div>
  `, { pad: '0 20px 28px' }),
};

const todayEmpty = {
  file: 'P1-TodayEmpty.dc.html', title: 'Today · first run', w: 390, h: 844, row: 0,
  body: phone(`
    ${topBar('GritHouse')}
    <div style="display: flex; justify-content: space-between; align-items: baseline;">${h1('Today', 48)}<span class="num" style="font-size: 14px; color: ${c('muted')};">Sun 6 Dec</span></div>
    <div style="display: flex; flex-direction: column; gap: 10px; padding-top: 8px;">
      ${h2('Start with one habit you already half-do.')}
      ${p('Link it to a goal you care about. Every tick then shows that goal move.')}
    </div>
    <div aria-hidden="true" style="display: flex; gap: 14px; padding: 14px; border: 1px dashed ${c('muted')};">
      <span style="width: 44px; height: 44px; border: 2px dashed ${c('muted')}; box-sizing: border-box; flex-shrink: 0;"></span>
      <div style="flex-grow: 1; display: flex; flex-direction: column; gap: 6px; color: ${c('muted')};"><span style="font-size: 16px; font-weight: 600;">Read 20 pages</span><span style="font-size: 13px;">In bed, before lights out</span><span class="num" style="font-size: 12px; display: flex; gap: 6px; align-items: center;">${icon('arrowR', 12, 2.5)}Read 12 books in 2027 · 0/12</span></div>
    </div>
    <div style="display: flex; flex-direction: column; gap: 10px;">
      ${L.btnPrimary('Add a habit', { href: 'P1-HabitEditor.dc.html', ic: 'plus' })}
      ${L.btnSecondary('Set a goal first', { href: 'P1-GoalEditor.dc.html' })}
    </div>
    ${small('Tip: a habit with a “when” works better than one without. “After dinner” beats “sometime”.', 'margin-top: 4px;')}
  `, { nav: 'Today' }),
};

// ---------------- Today (interactive) ----------------
const TODAY_DATA = HABITS.map((h) => ({ id: h.id, name: h.name, color: h.color, cue: h.cue, weekDone: h.weekDone, weekTarget: h.weekTarget, done: !!h.done, goal: h.goal ? { name: h.goal.name, type: h.goal.type, cur: h.goal.cur, total: h.goal.total, unit: h.goal.unit || '' } : null }));
const todayJs = `
    const game = 'on';
    const gameOn = true;
    const D = ${JSON.stringify(TODAY_DATA)};
    const st = this.state;
    const self = this;
    let doneCount = 0;
    const calc = function (h) {
      const d = !!st.done[h.id];
      const wk = h.weekDone - (h.done ? 1 : 0) + (d ? 1 : 0);
      let cur = 0, hitNow = wk >= h.weekTarget, hitInit = h.weekDone >= h.weekTarget;
      if (h.goal) {
        if (h.goal.type === 'total') cur = h.goal.cur - (h.done ? 1 : 0) + (d ? 1 : 0);
        else cur = h.goal.cur - (hitInit ? 1 : 0) + (hitNow ? 1 : 0);
      }
      return { d: d, wk: wk, cur: cur, hitNow: hitNow, hitInit: hitInit };
    };
    const habits = D.map(function (h) {
      const r = calc(h);
      if (r.d) doneCount++;
      const unit = h.goal && h.goal.unit ? ' ' + h.goal.unit : '';
      return {
        name: h.name, cue: h.cue, color: h.color,
        done: r.d, notDone: !r.d,
        week: r.wk + ' of ' + h.weekTarget + ' this week',
        weekStyle: r.hitNow && gameOn ? 'color: ' + c.signal + '; font-weight: 700;' : 'color: ' + c.muted + ';',
        linked: !!h.goal, unlinked: !h.goal,
        goalName: h.goal ? h.goal.name : '',
        goalCount: h.goal ? r.cur + '/' + h.goal.total + unit : '',
        goalPct: h.goal ? Math.round(r.cur / h.goal.total * 100) : 0,
        barColor: st.last === h.id && r.d ? c.signal : c.ink,
        showXp: false,
        xp: '+' + ((h.goal ? 15 : 10) + (r.hitNow && !r.hitInit ? 50 : 0)) + ' XP',
        ariaLabel: h.name + ', ' + (r.d ? 'done today' : 'not done today') + ', ' + r.wk + ' of ' + h.weekTarget + ' this week',
        toggle: function () {
          const nd = Object.assign({}, st.done); nd[h.id] = !r.d;
          self.setState({ done: nd, last: r.d ? null : h.id });
        },
      };
    });
    let toastOn = false, toastTitle = '', toastLine = '', toastXp = '';
    const lh = D.find(function (h) { return h.id === st.last; });
    if (lh && st.done[lh.id]) {
      const r = calc(lh);
      toastOn = true;
      toastTitle = lh.name + ' done';
      if (!lh.goal) toastLine = 'Not counting towards a goal yet';
      else if (lh.goal.type === 'total') toastLine = '+1 → ' + lh.goal.name + ' · ' + r.cur + '/' + lh.goal.total;
      else if (r.hitNow && !r.hitInit) toastLine = 'Weekly target hit → ' + lh.goal.name + ' · ' + r.cur + '/' + lh.goal.total + ' wks';
      else toastLine = r.wk + ' of ' + lh.weekTarget + ' this week → ' + lh.goal.name;
      toastXp = gameOn ? '+' + ((lh.goal ? 15 : 10) + (r.hitNow && !r.hitInit ? 50 : 0)) + ' XP' : '';
    }
    const moods = ['Rough', 'Low', 'Okay', 'Good', 'Great'].map(function (m, i) {
      const on = st.mood === i;
      return { n: i + 1, word: m, pressed: on ? 'true' : 'false', style: on ? 'background: ' + c.ink + '; color: ' + c.inv + ';' : 'background: transparent; color: ' + c.ink + ';', pick: function () { self.setState({ mood: on ? -1 : i }); } };
    });
    const xpToday = 45 + D.reduce(function (a, h) { const r = calc(h); return a + ((r.d && !h.done) ? (h.goal ? 15 : 10) + (r.hitNow && !r.hitInit ? 50 : 0) : 0) - ((!r.d && h.done) ? (h.goal ? 15 : 10) : 0); }, 0);
    const xpCur = 1195 + xpToday;
    return {
      c: c, habits: habits, doneLabel: doneCount + ' of ' + D.length + ' done',
      gameOn: gameOn,
      xpLine: xpCur.toLocaleString('en') + ' / 1,500 XP', xpPct: Math.min(100, Math.round(xpCur / 1500 * 100)), xpToGo: (1500 - xpCur) + ' XP to Level 7', xpToday: '+' + xpToday + ' today',
      toastOn: toastOn, toastTitle: toastTitle, toastLine: toastLine, toastXp: toastXp, hasXp: toastXp !== '',
      undo: function () { const nd = Object.assign({}, st.done); nd[st.last] = false; self.setState({ done: nd, last: null }); },
      dismiss: function () { self.setState({ last: null }); },
      moods: moods,
    };`;

const habitTpl = `<sc-for list="{{habits}}" as="h" hint-placeholder-count="5">
<div style="display: flex; gap: 14px; padding: 12px 0; border-bottom: 1px solid ${c('rule')};">
  <sc-if value="{{h.done}}" hint-placeholder-val="{{false}}"><button aria-pressed="true" aria-label="{{h.ariaLabel}}" onClick="{{h.toggle}}" style="width: 44px; height: 44px; border: 2px solid ${c('ink')}; background: ${c('ink')}; color: ${c('inv')}; display: flex; align-items: center; justify-content: center; padding: 0; flex-shrink: 0;">${icon('check', 20, 3)}</button></sc-if>
  <sc-if value="{{h.notDone}}" hint-placeholder-val="{{true}}"><button aria-pressed="false" aria-label="{{h.ariaLabel}}" onClick="{{h.toggle}}" style="width: 44px; height: 44px; border: 2px solid ${c('ink')}; background: transparent; padding: 0; flex-shrink: 0;"></button></sc-if>
  <div style="flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; padding-top: 2px;">
    <div style="display: flex; justify-content: space-between; align-items: baseline; gap: 8px;">
      <span style="font-size: 16px; font-weight: 600; line-height: 1.25; display: flex; align-items: center; gap: 8px;"><span aria-hidden="true" style="width: 8px; height: 8px; background: {{h.color}}; flex-shrink: 0;"></span>{{h.name}}</span>
      <span style="display: flex; gap: 8px; align-items: baseline; flex-shrink: 0;"><sc-if value="{{h.done}}" hint-placeholder-val="{{false}}"><span style="font-size: 12px; font-weight: 600;">Done</span></sc-if><span class="num" style="font-size: 12px; {{h.weekStyle}}">{{h.week}}</span></span>
    </div>
    <span style="font-size: 13px; color: ${c('muted')}; line-height: 1.3;">{{h.cue}}</span>
    <sc-if value="{{h.linked}}" hint-placeholder-val="{{true}}"><div style="display: flex; flex-direction: column; gap: 5px;">
      <a href="P1-GoalDetail.dc.html" class="num" style="display: flex; align-items: center; gap: 6px; font-size: 12px; color: ${c('ink2')}; text-decoration: none;">${icon('arrowR', 12, 2.5)}<span style="flex-grow: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">{{h.goalName}}</span><span style="font-weight: 600; color: ${c('ink')};">{{h.goalCount}}</span></a>
      <div style="height: 3px; background: ${c('track')}; position: relative;"><div style="position: absolute; left: 0; top: 0; bottom: 0; width: {{h.goalPct}}%; background: {{h.barColor}};"></div></div>
    </div></sc-if>
    <sc-if value="{{h.unlinked}}" hint-placeholder-val="{{false}}">${L.unlinkedChip()}</sc-if>
    
  </div>
</div>
</sc-for>`;

const today = {
  file: 'P1-Today.dc.html', title: 'Today', w: 390, h: 1240, row: 1, interactive: true,
  state: `{ done: ${JSON.stringify(Object.fromEntries(HABITS.map((h) => [h.id, !!h.done])))}, mood: -1, last: null }`,
  js: todayJs,
  body: phone(`
    ${topBar('GritHouse')}
    ${L.weekStrip(6)}
    <div style="display: flex; justify-content: space-between; align-items: flex-end; gap: 12px;">
      <div style="display: flex; flex-direction: column; gap: 4px;">${label('Sunday 6 December', `color: ${c('muted')};`)}${h1('Today', 48)}</div>
      <span class="num" style="font-size: 14px; font-weight: 600; padding-bottom: 6px;">{{doneLabel}}</span>
    </div>
    <a href="P1-Settings.dc.html" class="num" style="display: flex; flex-direction: column; gap: 5px; text-decoration: none; color: ${c('ink')};"><div style="display: flex; justify-content: space-between; font-size: 12px;"><span style="font-weight: 600;">Level 6</span><span style="color: ${c('muted')};">{{xpLine}}</span></div><div style="height: 3px; background: ${c('track')}; position: relative;"><div style="position: absolute; left: 0; top: 0; bottom: 0; width: {{xpPct}}%; background: ${c('signal')};"></div></div></a>
    ${L.banner('chart', 'It’s Sunday. Your week is ready to review.', { action: 'Review', href: 'P1-Results.dc.html', tone: 'signal' })}
    <div style="display: flex; flex-direction: column; gap: 8px;">
      ${label('How’s today?')}
      <div role="group" aria-label="Mood" style="display: grid; grid-template-columns: repeat(5, minmax(0, 1fr));">
        <sc-for list="{{moods}}" as="m" hint-placeholder-count="5"><button aria-pressed="{{m.pressed}}" onClick="{{m.pick}}" style="min-height: 56px; border: 2px solid ${c('ink')}; margin-right: -2px; {{m.style}} display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; padding: 4px 0;"><span class="num" style="font-size: 17px; font-weight: 800;">{{m.n}}</span><span style="font-size: 11px; font-weight: 500;">{{m.word}}</span></button></sc-for>
      </div>
    </div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Habits', '5 today')}
      ${habitTpl}
    </div>
    ${L.habitActions()}
    ${small('Missed a day? Tap it in the week strip to log it: any of the last 7 days. Nothing resets.')}
    <sc-if value="{{toastOn}}" hint-placeholder-val="{{false}}"><div role="status" style="position: absolute; left: 12px; right: 12px; bottom: 76px; display: flex; align-items: center; gap: 10px; background: ${c('ink')}; color: ${c('inv')}; padding: 8px 6px 8px 14px; min-height: 56px; box-sizing: border-box;">
      <div style="flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 14px; font-weight: 700;">{{toastTitle}}</span><span class="num" style="font-size: 13px;">{{toastLine}}</span></div>
      <sc-if value="{{hasXp}}" hint-placeholder-val="{{true}}"><span class="num" style="font-size: 13px; font-weight: 700; border: 1px solid ${c('inv')}; padding: 2px 6px; flex-shrink: 0;">{{toastXp}}</span></sc-if>
      <button onClick="{{undo}}" style="min-height: 44px; min-width: 52px; border: 0; background: transparent; color: ${c('inv')}; font-size: 14px; font-weight: 700; text-decoration: underline; text-underline-offset: 3px;">Undo</button>
    </div></sc-if>
  `, { nav: 'Today' }),
};

// Static: tick moment
const todayTick = {
  file: 'P1-TodayTick.dc.html', title: 'Today · tick feedback', w: 390, h: 844, row: 1,
  body: `<div style="padding: 0 20px; display: flex; flex-direction: column; gap: 16px; flex-grow: 1; overflow: hidden;">
    ${topBar('GritHouse')}
    <div style="display: flex; justify-content: space-between; align-items: flex-end;"><div style="display: flex; flex-direction: column; gap: 4px;">${label('Sunday 6 December', `color: ${c('muted')};`)}${h1('Today', 48)}</div><span class="num" style="font-size: 14px; font-weight: 600; padding-bottom: 6px;">3 of 5 done</span></div>
    ${L.levelSubtle(6, 1300, 1500)}
    <div style="display: flex; flex-direction: column;">${sectionHead('Habits', '5 today')}
    ${L.habitRow(rowOf(HABITS[0]))}
    ${L.habitRow(rowOf(HABITS[1], { done: true, week: '4 of 4 this week', goal: Object.assign({}, GOALS.ship, { cur: 6, hot: true }) }))}
    ${L.habitRow(rowOf(HABITS[2]))}
    ${L.habitRow(rowOf(HABITS[3], { last: true }))}
    </div>
  </div>
  <div style="position: absolute; left: 12px; right: 12px; bottom: 76px;">${L.toast(`<span style="font-size: 14px; font-weight: 700;">Weekly target hit</span><span class="num" style="font-size: 13px;">Code for an hour → Ship GritHouse Phase 1 · 6/12 wks</span>`, { xp: '+65 XP' })}</div>
  ${L.navPhone('Today')}`,
};

const pastDay = {
  file: 'P1-PastDay.dc.html', title: 'Log a past day', w: 390, h: 980, row: 1,
  body: phone(`
    ${topBar('GritHouse')}
    ${L.weekStrip(3, [3, 4, 2, 1, 3, 1, 2])}
    ${L.banner('calendar', 'Logging for <b>Thursday 3 Dec</b>', { action: 'Back to today', href: 'P1-Today.dc.html' })}
    <div style="display: flex; justify-content: space-between; align-items: flex-end;"><div style="display: flex; flex-direction: column; gap: 4px;">${label('3 days ago', `color: ${c('muted')};`)}${h1('Thursday', 44)}</div><span class="num" style="font-size: 14px; font-weight: 600; padding-bottom: 6px;">1 of 4 done</span></div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Scheduled that day', '4')}
      ${L.habitRow(rowOf(HABITS[1], { done: true, past: true, week: 'counted in this week' }))}
      ${L.habitRow(rowOf(HABITS[2], { done: false, past: true, week: 'counted in this week' }))}
      ${L.habitRow(rowOf(HABITS[3], { done: false, past: true, week: 'counted in this week' }))}
      ${L.habitRow(rowOf(HABITS[4], { done: false, past: true, week: 'counted in this week', last: true }))}
    </div>
    ${small('Thursday is judged by the schedule you had on Thursday. You can log it until Wednesday 9 Dec.')}
  `, { nav: 'Today' }),
};

const moodSheet = {
  file: 'P1-MoodEnergy.dc.html', title: 'Mood · add energy', w: 390, h: 844, row: 1,
  body: L.sheetScreen('Mood saved', `
    <div style="display: flex; align-items: center; gap: 12px;"><span class="num" style="width: 52px; height: 52px; background: ${c('ink')}; color: ${c('inv')}; display: flex; align-items: center; justify-content: center; font-size: 24px; font-weight: 800;">4</span><div style="display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 17px; font-weight: 700;">Good</span>${small('Sunday 6 Dec')}</div></div>
    ${L.segmented(['Drained', 'Low', 'Steady', 'Good', 'High'], 2, { lbl: 'Energy (optional)', compact: false })}
    ${L.btnPrimary('Done', { ic: null })}
    <div style="display: flex; gap: 10px; align-items: flex-start;">${icon('lock', 16, 2, 'margin-top: 2px;')}${small('Mood stays in your account. It is never sent to analytics.')}</div>
  `, { behind: `${topBar('GritHouse')}<div style="padding-top: 16px;">${h1('Today', 48)}</div><div style="padding-top: 16px;">${L.moodRow(3)}</div>` }),
};

const welcomeBack = {
  file: 'P1-WelcomeBack.dc.html', title: 'Welcome back', w: 390, h: 844, row: 1,
  body: phone(`
    ${topBar('GritHouse')}
    <div style="display: flex; flex-direction: column; gap: 12px; padding-top: 24px;">
      ${label('12 days since your last check-in', `color: ${c('muted')};`)}
      ${h1('Welcome back.', 48)}
      ${p('Nothing was reset. Everything you’ve logged is where you left it. This week starts fresh.')}
    </div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Still here')}
      ${[['Get fit by March', '19/48'], ['Ship GritHouse Phase 1', '5/12 wks'], ['Level', '6 · 1,240 XP']].map(([a, b], i) => `<div class="num" style="display: flex; justify-content: space-between; padding: 12px 0; ${i < 2 ? `border-bottom: 1px solid ${c('rule')};` : ''} font-size: 15px;"><span>${a}</span><span style="font-weight: 700;">${b}</span></div>`).join('')}
    </div>
    <div style="margin-top: auto; display: flex; flex-direction: column; gap: 10px;">
      ${L.btnPrimary('Pick one habit for today', { href: 'P1-Today.dc.html' })}
      ${L.btnSecondary('Log days I missed', { href: 'P1-PastDay.dc.html', ic: 'calendar' })}
      ${small('You can log any of the last 7 days.', 'text-align: center;')}
    </div>
  `, { pad: '0 20px 28px' }),
};

// ---------------- Habits & goals ----------------
const iconPick = ['flag', 'book', 'pen', 'target', 'sun', 'moon', 'repeat', 'star'];
const habitEditor = {
  file: 'P1-HabitEditor.dc.html', title: 'New habit', w: 390, h: 1220, row: 2,
  body: phone(`
    ${topBar('New habit', { sync: null, back: 'P1-Today.dc.html' })}
    ${L.field('Name', 'Code for an hour', { id: 'he-name' })}
    <div style="display: flex; flex-direction: column; gap: 8px;">
      <span style="font-size: 13px; font-weight: 600;">Icon and colour</span>
      <div role="group" aria-label="Icon" style="display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 4px;">${iconPick.map((ic, i) => `<button aria-label="${ic}" aria-pressed="${i === 2}" style="height: 40px; border: 2px solid ${i === 2 ? c('ink') : c('rule')}; background: ${i === 2 ? c('ink') : 'transparent'}; color: ${i === 2 ? c('inv') : c('ink')}; display: flex; align-items: center; justify-content: center; padding: 0;">${icon(ic, 18, 2)}</button>`).join('')}</div>
      <div role="group" aria-label="Colour" style="display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px;">${['clay', 'indigo', 'plum', 'slate', 'moss', 'teal', 'ochre'].map((k, i) => `<button aria-label="${k}" aria-pressed="${i === 1}" style="height: 40px; border: 2px solid ${i === 1 ? c('ink') : 'transparent'}; background: transparent; padding: 3px; box-sizing: border-box;"><span style="display: block; width: 100%; height: 100%; background: ${HC[k]};"></span></button>`).join('')}</div>
    </div>
    <div style="display: flex; flex-direction: column; gap: 10px;">
      ${L.segmented(['Daily', 'Times a week', 'Set days'], 1, { lbl: 'How often' })}
      <div style="display: flex; align-items: center; justify-content: space-between; border: 2px solid ${c('ink')}; padding-left: 12px;"><span class="num" style="font-size: 15px; font-weight: 600;">4 times a week</span><div style="display: flex;"><button aria-label="Fewer" style="width: 44px; height: 44px; border: 0; border-left: 2px solid ${c('ink')}; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center;">${icon('minus', 18, 2.5)}</button><button aria-label="More" style="width: 44px; height: 44px; border: 0; border-left: 2px solid ${c('ink')}; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center;">${icon('plus', 18, 2.5)}</button></div></div>
      ${small('Any 4 days count.')}
    </div>
    ${L.field('When will you do it?', 'After dinner, at the desk', { id: 'he-when', placeholder: 'After I… / At… / When…', hint: 'Optional. A clear “when” makes a habit far more likely to happen.' })}
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Counts towards', 'optional')}
      ${[['Ship GritHouse Phase 1', 'Consistency · 5/12 wks', true], ['Get fit by March', 'Total · 19/48', false], ['Read 5 nights a week', 'Consistency · 3/8 wks', false]].map(([n, s, on], i) => `<label style="display: flex; align-items: center; gap: 12px; min-height: 56px; ${i < 2 ? `border-bottom: 1px solid ${c('rule')};` : ''}"><input type="checkbox" ${on ? 'checked' : ''} style="width: 24px; height: 24px; margin: 0; accent-color: ${c('ink')};"><span style="flex-grow: 1; display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 15px; font-weight: 600;">${n}</span><span class="num" style="font-size: 12px; color: ${c('muted')};">${s}</span></span></label>`).join('')}
      <div style="padding-top: 6px;">${L.btnText('+ New goal', { href: 'P1-GoalEditor.dc.html' })}</div>
    </div>
    <div style="margin-top: auto; display: flex; flex-direction: column; gap: 8px;">${L.btnPrimary('Save habit', { ic: null })}</div>
  `, { pad: '0 20px 28px' }),
};

const linkGoal = {
  file: 'P1-LinkGoal.dc.html', title: 'Link to goal', w: 390, h: 844, row: 2,
  body: L.sheetScreen('Link “Stretch, 10 min”', `
    ${p('Pick the goals this habit should move. Each tick will show its effect.', 'font-size: 14px;')}
    <div role="group" aria-label="Goals" style="display: flex; flex-direction: column;">
      ${[['Get fit by March', 'Total · 19/48', true], ['Sleep before 11', 'Consistency · 2/8 wks', false], ['Ship GritHouse Phase 1', 'Consistency · 5/12 wks', false]].map(([n, s, on], i) => `<label style="display: flex; align-items: center; gap: 12px; min-height: 60px; ${i < 2 ? `border-bottom: 1px solid ${c('rule')};` : ''}"><input type="checkbox" ${on ? 'checked' : ''} style="width: 24px; height: 24px; margin: 0; accent-color: ${c('ink')};"><span style="flex-grow: 1; display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 15px; font-weight: 600;">${n}</span><span class="num" style="font-size: 12px; color: ${c('muted')};">${s}</span></span></label>`).join('')}
    </div>
    ${small('Counts from today. Ticks from earlier days don’t count towards a newly linked goal.')}
    ${L.btnPrimary('Link 1 goal', { ic: 'link' })}
    <div style="display: flex; justify-content: space-between;">${L.btnText('+ New goal', { href: 'P1-GoalEditor.dc.html' })}${L.btnText('Not now', { href: 'P1-Today.dc.html' })}</div>
  `, { behind: `${topBar('GritHouse')}<div style="padding-top: 16px;">${h1('Today', 48)}</div><div style="padding-top: 16px;">${L.habitRow(rowOf(HABITS[4], { last: true }))}</div>` }),
};

const goalCard = (g, { status = 'In progress', meta, fed, pct, big, sm, dashed = false }) => `<a href="P1-GoalDetail.dc.html" style="display: flex; flex-direction: column; gap: 10px; padding: 16px 0; border-bottom: 1px solid ${c('rule')}; text-decoration: none; color: ${c('ink')};">
  <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px;"><span style="font-size: 18px; font-weight: 700; letter-spacing: -0.01em; line-height: 1.2;">${g}</span>${L.statusTag(status)}</div>
  <span class="num" style="font-size: 12px; color: ${c('muted')};">${meta}</span>
  <div style="display: flex; align-items: baseline; gap: 6px;"><span class="num" style="font-size: 32px; font-weight: 800; letter-spacing: -0.03em; line-height: 1;">${big}</span><span class="num" style="font-size: 14px; color: ${c('muted')};">${sm}</span></div>
  ${bar(pct, { h: 4 })}
  ${fed ? `<span style="font-size: 13px; color: ${c('ink2')};">Fed by ${fed}</span>` : `<span style="font-size: 13px; color: ${c('muted')}; display: flex; align-items: center; gap: 6px;">${icon('link', 14, 2)}No habits feed this yet · <span style="font-weight: 600; color: ${c('ink')}; text-decoration: underline;">Link a habit</span></span>`}
</a>`;

const goals = {
  file: 'P1-Goals.dc.html', title: 'Goals', w: 390, h: 1080, row: 2,
  body: phone(`
    ${topBar('GritHouse')}
    <div style="display: flex; justify-content: space-between; align-items: flex-end;">${h1('Goals', 48)}<a href="P1-GoalEditor.dc.html" aria-label="New goal" style="width: 44px; height: 44px; background: ${c('ink')}; color: ${c('inv')}; display: flex; align-items: center; justify-content: center;">${icon('plus', 22, 2.5)}</a></div>
    ${L.segmented(['Active · 4', 'Achieved · 1', 'Dropped · 1'], 0, { compact: true })}
    <div style="display: flex; flex-direction: column;">
      ${goalCard('Get fit by March', { meta: 'Total · ends 28 Feb 2027', fed: 'Workout', pct: 40, big: '19', sm: '/ 48 workouts' })}
      ${goalCard('Ship GritHouse Phase 1', { meta: 'Consistency · ends 28 Feb 2027', fed: 'Code for an hour', pct: 42, big: '5', sm: '/ 12 weeks' })}
      ${goalCard('Read 5 nights a week', { meta: 'Consistency · ends 31 Jan 2027', fed: 'Read 20 pages', pct: 38, big: '3', sm: '/ 8 weeks' })}
      ${goalCard('Learn basic Twi', { status: 'Not started', meta: 'Total · starts 4 Jan 2027', fed: null, pct: 0, big: '0', sm: '/ 30 sessions' })}
    </div>
  `, { nav: 'Goals' }),
};

const weeksChart = (vals, target, { hide = [] } = {}) => `<div style="display: flex; flex-direction: column; gap: 6px;">
  <div role="img" aria-label="Workouts per week, last 8 weeks: ${vals.join(', ')}. Pace needed ${target} a week." style="position: relative; height: 96px; display: grid; grid-template-columns: repeat(${vals.length}, minmax(0, 1fr)); gap: 6px; align-items: end; border-bottom: 2px solid ${c('ink')};">
    <div aria-hidden="true" style="position: absolute; left: 0; right: 0; bottom: ${target / 4 * 96}px; border-top: 1px dashed ${c('muted')};"></div>
    ${vals.map((v, i) => `<div style="height: ${v / 4 * 96}px; background: ${i === vals.length - 1 ? c('signal') : c('ink')};"></div>`).join('')}
  </div>
  <div class="num" style="display: grid; grid-template-columns: repeat(${vals.length}, minmax(0, 1fr)); gap: 6px; font-size: 11px; color: ${c('muted')}; text-align: center;">${['12 Oct', '', '26 Oct', '', '9 Nov', '', '23 Nov', 'This'].map((t, i, a) => `<span style="${i === 0 ? 'text-align: left;' : i === a.length - 1 ? 'text-align: right; direction: rtl;' : ''}${hide.includes(i) ? ' visibility: hidden;' : ''}">${t}</span>`).join('')}</div>
</div>`;

const goalDetail = {
  file: 'P1-GoalDetail.dc.html', title: 'Goal detail', w: 390, h: 1200, row: 2,
  body: phone(`
    ${topBar('Goals', { back: 'P1-Goals.dc.html' })}
    <div style="display: flex; flex-direction: column; gap: 10px;">
      <div style="display: flex; gap: 8px; align-items: center;">${L.statusTag('In progress')}<span class="num" style="font-size: 12px; color: ${c('muted')};">Total</span></div>
      ${h1('Get fit by March', 40)}
      ${small('Each tick adds 1. Ends Sunday 28 February 2027.')}
    </div>
    <div style="display: flex; flex-direction: column; gap: 10px; padding: 16px 0; border-top: 2px solid ${c('ink')}; border-bottom: 1px solid ${c('rule')};">
      <div style="display: flex; align-items: baseline; gap: 8px;"><span class="num" style="font-size: 72px; font-weight: 800; letter-spacing: -0.04em; line-height: 0.9;">19</span><span class="num" style="font-size: 20px; font-weight: 600; color: ${c('muted')};">/ 48 workouts</span></div>
      ${bar(40, { h: 8 })}
      <div class="num" style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; font-size: 13px;"><div style="display: flex; flex-direction: column; gap: 2px;"><span style="color: ${c('muted')};">To go</span><b>29</b></div><div style="display: flex; flex-direction: column; gap: 2px;"><span style="color: ${c('muted')};">Weeks left</span><b>12</b></div><div style="display: flex; flex-direction: column; gap: 2px;"><span style="color: ${c('muted')};">Pace needed</span><b>2.4 a week</b></div></div>
    </div>
    <div style="display: flex; flex-direction: column; gap: 10px;">${sectionHead('Per week', 'pace 2.4 a week')}${weeksChart([2, 3, 1, 3, 2, 3, 3, 2], 2.4)}</div>
    <div style="display: flex; flex-direction: column;">${sectionHead('Fed by')}${L.listRow('Workout', { sub: '3 times a week · after work, 6 pm', right: '2 of 3', href: 'P1-HabitEditor.dc.html', last: true })}</div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('What moved it', 'latest first')}
      ${[['Sun 6 Dec', 'Workout', '19'], ['Thu 3 Dec', 'Workout · logged Fri', '18'], ['Tue 1 Dec', 'Workout', '17'], ['Sat 28 Nov', 'Workout', '16']].map(([d, w, n], i) => `<div class="num" style="display: grid; grid-template-columns: 90px minmax(0, 1fr) auto; gap: 8px; padding: 10px 0; ${i < 3 ? `border-bottom: 1px solid ${c('rule')};` : ''} font-size: 14px;"><span style="color: ${c('muted')};">${d}</span><span>${w}</span><span style="font-weight: 700;">+1 → ${n}</span></div>`).join('')}
    </div>
    <div style="display: flex; gap: 10px;">${L.btnSecondary('Edit goal', { href: 'P1-GoalEditor.dc.html', ic: 'pen' })}${L.btnSecondary('Mark achieved', { ic: 'check' })}</div>
    <div>${L.btnText('Drop this goal')}</div>
  `, { nav: 'Goals' }),
};

const goalEditor = {
  file: 'P1-GoalEditor.dc.html', title: 'New goal', w: 390, h: 1160, row: 2,
  body: phone(`
    ${topBar('New goal', { sync: null, back: 'P1-Goals.dc.html' })}
    ${L.field('Goal', 'Get fit by March', { id: 'ge-name' })}
    <div style="display: flex; flex-direction: column; gap: 10px;">
      ${L.segmented(['Total', 'Consistency'], 0, { lbl: 'How habits count' })}
      <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1px; background: ${c('ink')}; border: 1px solid ${c('ink')};">
        <div style="background: ${c('ink')}; color: ${c('inv')}; padding: 10px 12px; display: flex; flex-direction: column; gap: 4px;"><b style="font-size: 13px;">Total</b><span style="font-size: 12px; line-height: 1.35;">Each tick adds 1. “Exercise 48 times by end of Feb.”</span></div>
        <div style="background: ${c('paper')}; padding: 10px 12px; display: flex; flex-direction: column; gap: 4px;"><b style="font-size: 13px;">Consistency</b><span style="font-size: 12px; line-height: 1.35; color: ${c('ink2')};">Each week a habit hits its target counts 1. “4 sessions a week for 12 weeks.”</span></div>
      </div>
    </div>
    <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;">${L.field('Target', '48', { id: 'ge-target', mono: true, hint: 'Ticks in total, from the habits that feed it.' })}${L.field('Unit', 'workouts', { id: 'ge-unit', hint: 'What one tick is, like “workouts”. Empty: “ticks”.' })}</div>
    <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;">${L.field('Starts', '', { id: 'ge-start', type: 'date', hint: 'Optional. Empty: it counts from now.' })}${L.field('Ends', '2027-02-28', { id: 'ge-end', type: 'date', hint: 'Optional. Empty: no end date.' })}</div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Habits that feed it')}
      ${[['Workout', true], ['Stretch, 10 min', false]].map(([n, on], i) => `<label style="display: flex; align-items: center; gap: 12px; min-height: 52px; ${i < 1 ? `border-bottom: 1px solid ${c('rule')};` : ''}"><input type="checkbox" ${on ? 'checked' : ''} style="width: 24px; height: 24px; margin: 0; accent-color: ${c('ink')};"><span style="font-size: 15px; font-weight: 600;">${n}</span></label>`).join('')}
    </div>
    <div style="margin-top: auto;">${L.btnPrimary('Create goal', { ic: null })}</div>
  `, { pad: '0 20px 28px' }),
};

// ---------------- Game, results, settings ----------------
const levelUp = {
  file: 'P1-LevelUp.dc.html', title: 'Level up', w: 390, h: 844, row: 3,
  body: `<div role="dialog" aria-modal="true" aria-label="Level 7 reached" data-surface="signal" style="flex-grow: 1; background: ${c('signal')}; color: ${c('onSignal')}; padding: 0 20px 28px; display: flex; flex-direction: column; gap: 16px;">
    <div style="display: flex; justify-content: space-between; align-items: center; min-height: 48px; border-bottom: 2px solid ${c('onSignal')};">${label('Level up')}<button aria-label="Close" style="width: 44px; height: 44px; margin-right: -10px; border: 0; background: transparent; color: ${c('onSignal')}; display: flex; align-items: center; justify-content: center;">${icon('x', 22, 2)}</button></div>
    <div style="display: flex; flex-direction: column; gap: 4px; padding-top: 40px;">
      <span class="num" style="font-size: 200px; font-weight: 800; letter-spacing: -0.06em; line-height: 0.8;">7</span>
      <span style="font-size: 28px; font-weight: 800; letter-spacing: -0.02em; padding-top: 16px;">Consistent</span>
    </div>
    <p style="margin: 0; font-size: 16px; line-height: 1.45;">1,500 XP. It came from 61 ticks and 4 weekly targets over 23 days. XP never goes down.</p>
    <div style="margin-top: auto; display: flex; flex-direction: column; gap: 8px;">
      <a href="P1-Today.dc.html" style="min-height: 52px; background: ${c('onSignal')}; color: ${c('signal')}; display: flex; align-items: center; justify-content: center; text-decoration: none; font-size: 15px; font-weight: 700;">Back to today</a>
      <a href="P1-Settings.dc.html" style="min-height: 44px; display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 600; color: ${c('onSignal')};">Change game settings</a>
    </div>
  </div>`,
};

const resRow = (n, color, logged, hit, linked, last = false) => `<div style="display: grid; grid-template-columns: minmax(0, 1fr) 58px 62px; gap: 8px; align-items: center; padding: 11px 0; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`}">
  <div style="display: flex; flex-direction: column; gap: 3px; min-width: 0;"><span style="font-size: 15px; font-weight: 600; display: flex; align-items: center; gap: 8px;"><span aria-hidden="true" style="width: 8px; height: 8px; background: ${color}; flex-shrink: 0;"></span>${n}</span><span style="font-size: 12px; color: ${c('muted')};">${linked}</span></div>
  <span class="num" style="font-size: 15px; font-weight: 700; text-align: right;">${logged}</span>
  <span style="font-size: 12px; font-weight: 600; text-align: right; ${hit === 'Hit' ? `color: ${c('ink')};` : `color: ${c('muted')};`}">${hit === 'Hit' ? `<span style="display: inline-flex; align-items: center; gap: 4px;">${icon('check', 14, 3)}Hit</span>` : hit}</span>
</div>`;

const results = {
  file: 'P1-Results.dc.html', title: 'Weekly results', w: 390, h: 1120, row: 3,
  body: phone(`
    ${topBar('GritHouse')}
    <div style="display: flex; justify-content: space-between; align-items: flex-end;"><div style="display: flex; flex-direction: column; gap: 4px;">${label('23 – 29 November', `color: ${c('muted')};`)}${h1('Last week', 44)}</div><div style="display: flex;"><button aria-label="Previous week" style="width: 44px; height: 44px; border: 2px solid ${c('ink')}; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center;">${icon('chevL', 20, 2)}</button><button aria-label="Next week" style="width: 44px; height: 44px; border: 2px solid ${c('ink')}; margin-left: -2px; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center;">${icon('chevR', 20, 2)}</button></div></div>
    <div style="background: ${c('ink')}; color: ${c('inv')}; padding: 16px; display: flex; flex-direction: column; gap: 6px;">
      <span style="${LABEL}">A goal-consistent week</span>
      <span class="num" style="font-size: 36px; font-weight: 800; letter-spacing: -0.03em; line-height: 1;">3 of 4</span>
      <span style="font-size: 14px; line-height: 1.4;">linked habits hit their weekly target. Workout moved Get fit by March from 16 to 19.</span>
    </div>
    <div style="display: flex; flex-direction: column;">
      <div style="display: grid; grid-template-columns: minmax(0, 1fr) 58px 62px; gap: 8px; border-bottom: 2px solid ${c('ink')}; padding: 4px 0 6px;">${label('Habit')}${label('Days', 'text-align: right;')}${label('Target', 'text-align: right;')}</div>
      ${resRow('Workout', HC.clay, '3/3', 'Hit', '→ Get fit by March')}
      ${resRow('Code for an hour', HC.indigo, '4/4', 'Hit', '→ Ship GritHouse Phase 1')}
      ${resRow('Read 20 pages', HC.plum, '3/5', '2 short', '→ Read 5 nights a week')}
      ${resRow('Lights out by 11', HC.slate, '5/5', 'Hit', '→ Sleep before 11')}
      ${resRow('Stretch, 10 min', HC.moss, '4/7', '3 short', 'Not linked to a goal', true)}
    </div>
    <div style="display: flex; flex-direction: column; gap: 10px;">
      ${sectionHead('Mood', '6 of 7 days')}
      <div style="display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px;">${[['M', 3], ['T', 4], ['W', 4], ['T', 2], ['F', 4], ['S', 5], ['S', 0]].map(([d, v]) => `<div style="display: flex; flex-direction: column; align-items: center; gap: 4px;"><span class="num" style="width: 100%; height: 40px; display: flex; align-items: center; justify-content: center; font-size: 15px; font-weight: 700; ${v ? `background: ${c('ink')}; color: ${c('inv')};` : `border: 1px dashed ${c('muted')}; color: ${c('muted')}; box-sizing: border-box;`}">${v || '–'}</span><span style="font-size: 11px; color: ${c('muted')};">${d}</span></div>`).join('')}</div>
      ${small('Average 3.7 · Good on the days you worked out.')}
    </div>
    <div style="display: flex; gap: 10px; align-items: center; border-top: 1px solid ${c('rule')}; padding-top: 12px;">${icon('star', 18, 2)}<span style="flex-grow: 1; font-size: 13px; color: ${c('ink2')};">Reviewed on Sunday · +25 XP</span>${L.btnText('Export', { href: 'P1-Settings.dc.html' })}</div>
  `, { nav: 'Results' }),
};

const settings = {
  file: 'P1-Settings.dc.html', title: 'Settings', w: 390, h: 1220, row: 3,
  body: phone(`
    ${topBar('GritHouse', { sync: 'synced' })}
    ${h1('Settings', 48)}
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Game')}
      ${L.toggle('Game layer', true, { desc: 'XP and levels as feedback on progress. Goal progress shows either way.' })}
      ${L.toggle('Celebrations', true, { desc: 'Tick and level-up animations. Off automatically when your phone asks for reduced motion.' })}
      ${L.toggle('Haptics', true, { desc: 'A short buzz on each tick.' })}
    </div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Your data')}
      ${L.listRow('Sync', { sub: 'Synced', right: '2 min ago', ic: 'sync', href: 'P1-SyncStates.dc.html' })}
      <div style="display: flex; flex-direction: column; gap: 8px; padding: 12px 0; border-bottom: 1px solid ${c('rule')};"><span style="display: flex; align-items: center; gap: 12px; font-size: 15px; font-weight: 600;">${icon('download', 20, 2)}Export everything</span><div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px;">${L.btnSecondary('JSON', { full: true })}${L.btnSecondary('CSV', { full: true })}</div></div>
      ${L.listRow('Recently deleted', { sub: 'Kept for 30 days', ic: 'restore', right: '2', href: 'P1-Deleted.dc.html' })}
      ${L.listRow('Week starts on', { ic: 'calendar', right: 'Monday', last: true })}
    </div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Account')}
      ${L.listRow('you@example.com', { sub: 'Signed in with email link', ic: 'mail', chevron: false })}
      ${L.listRow('Sign out', { ic: 'arrowR', chevron: false, last: true })}
    </div>
    <div style="display: flex; gap: 10px; align-items: flex-start;">${icon('shield', 16, 2, 'margin-top: 2px;')}${small('No ads, no trackers, data never sold. GritHouse 0.6 · Phase 1')}</div>
  `, { nav: 'Settings' }),
};

const deleted = {
  file: 'P1-Deleted.dc.html', title: 'Recently deleted', w: 390, h: 844, row: 3,
  body: phone(`
    ${topBar('Settings', { back: 'P1-Settings.dc.html' })}
    ${h1('Recently deleted', 40)}
    ${p('Deleted items stay here for 30 days, on every device, then they’re gone for good.', 'font-size: 14px;')}
    <div style="display: flex; flex-direction: column;">
      ${[['Meditate, 5 min', 'Habit · deleted Thu 3 Dec', '27 days left'], ['Run 5k', 'Habit · deleted Sun 8 Nov', '1 day left']].map(([n, s, r], i) => `<div style="display: flex; align-items: center; gap: 12px; padding: 12px 0; ${i < 1 ? `border-bottom: 1px solid ${c('rule')};` : ''}"><div style="flex-grow: 1; display: flex; flex-direction: column; gap: 3px;"><span style="font-size: 15px; font-weight: 600;">${n}</span><span class="num" style="font-size: 12px; color: ${c('muted')};">${s} · ${r}</span></div>${L.btnSecondary('Restore', { full: false, ic: 'restore', extra: 'min-height: 44px;' })}</div>`).join('')}
    </div>
    ${small('Restoring brings back its check-ins and schedule too.')}
  `, { nav: 'Settings' }),
};

// ---------------- Laptop ----------------
const { SIDE_P1 } = L;
const lapToday = {
  file: 'L1-Today.dc.html', title: 'Today · laptop', w: 1280, h: 900, row: 4, expand: true,
  body: `<div style="display: flex; flex-wrap: wrap; flex-grow: 1; align-items: stretch;">
  ${L.sidebar('Today', SIDE_P1)}
  <main style="flex: 999 1 560px; min-width: 0; padding: 32px 40px; display: flex; flex-wrap: wrap; gap: 40px; align-content: flex-start;">
    <div style="flex: 3 1 480px; min-width: 0; display: flex; flex-direction: column; gap: 20px;">
      <div style="display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid ${c('ink')}; padding-bottom: 12px; gap: 16px; flex-wrap: wrap;"><div style="display: flex; flex-direction: column; gap: 4px;">${label('Sunday 6 December', `color: ${c('muted')};`)}${h1('Today', 56)}</div><div style="display: flex; align-items: center; gap: 16px;"><span class="num" style="font-size: 15px; font-weight: 600;">2 of 5 done</span>${L.helpBtnSimple()}</div></div>
      <div style="max-width: 520px;">${L.weekStrip(6)}</div>
      <div style="display: flex; flex-direction: column;">${sectionHead('Habits', '5 today')}${habitList()}</div>
      ${L.habitActions({ add: 'L1-HabitEditor.dc.html' })}
    </div>
    <aside style="flex: 2 1 300px; min-width: 0; display: flex; flex-direction: column; gap: 28px;">
      ${L.banner('chart', 'It’s Sunday. Your week is ready to review.', { action: 'Review', href: 'P1-Results.dc.html', tone: 'signal' })}
      ${L.levelSubtle()}
      ${L.moodRow(-1)}
      <div style="display: flex; flex-direction: column; gap: 4px;">${sectionHead('Goals this week')}
        ${[GOALS.fit, GOALS.ship, GOALS.read, GOALS.sleep].map((g) => `<div style="padding: 10px 0; border-bottom: 1px solid ${c('rule')};">${L.goalLine(g)}</div>`).join('')}
      </div>
    </aside>
  </main>
</div>`,
};

const lapGoals = {
  file: 'L1-Goals.dc.html', title: 'Goals · laptop', w: 1280, h: 960, row: 4, expand: true,
  body: `<div style="display: flex; flex-wrap: wrap; flex-grow: 1; align-items: stretch;">
  ${L.sidebar('Goals', SIDE_P1)}
  <main style="flex: 999 1 560px; min-width: 0; padding: 32px 40px; display: flex; flex-wrap: wrap; gap: 40px; align-content: flex-start;">
    <div style="flex: 1 1 320px; min-width: 0; max-width: 400px; display: flex; flex-direction: column; gap: 16px;">
      <div style="display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid ${c('ink')}; padding-bottom: 12px;">${h1('Goals', 48)}${L.btnPrimary('New goal', { full: false, ic: 'plus', href: 'P1-GoalEditor.dc.html' })}</div>
      ${L.segmented(['Active · 4', 'Achieved · 1', 'Dropped · 1'], 0, { compact: true })}
      ${[['Get fit by March', '19 / 48', 40, true], ['Ship GritHouse Phase 1', '5 / 12 wks', 42, false], ['Read 5 nights a week', '3 / 8 wks', 38, false], ['Learn basic Twi', 'Not started', 0, false]].map(([n, v, pct, on]) => `<a href="#" ${on ? 'aria-current="true"' : ''} style="display: flex; flex-direction: column; gap: 8px; padding: 14px 14px; text-decoration: none; color: ${on ? c('inv') : c('ink')}; background: ${on ? c('ink') : 'transparent'}; border-bottom: 1px solid ${c('rule')};"><div style="display: flex; justify-content: space-between; gap: 8px;"><span style="font-size: 16px; font-weight: 700;">${n}</span><span class="num" style="font-size: 13px; font-weight: 600;">${v}</span></div>${bar(pct, { h: 3, color: on ? c('inv') : c('ink'), track: on ? c('muted') : c('track') })}</a>`).join('')}
    </div>
    <div style="flex: 2 1 420px; min-width: 0; display: flex; flex-direction: column; gap: 20px;">
      <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 16px;"><div style="display: flex; flex-direction: column; gap: 8px; min-width: 0;"><div style="display: flex; gap: 8px; align-items: center;">${L.statusTag('In progress')}<span class="num" style="font-size: 12px; color: ${c('muted')};">Total · ends 28 Feb 2027</span></div>${h1('Get fit by March', 44)}</div>${L.helpBtnSimple()}</div>
      <div style="display: flex; gap: 8px; flex-wrap: wrap;">${L.btnSecondary('Edit goal', { full: false, ic: 'pen' })}${L.btnSecondary('Mark achieved', { full: false, ic: 'check' })}${L.btnText('Drop this goal', { extra: 'padding: 0 8px;' })}</div>
      <div style="display: flex; align-items: baseline; gap: 10px;"><span class="num" style="font-size: 96px; font-weight: 800; letter-spacing: -0.05em; line-height: 0.85;">19</span><span class="num" style="font-size: 24px; font-weight: 600; color: ${c('muted')};">/ 48 workouts</span></div>
      ${bar(40, { h: 8 })}
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr)); gap: 32px;">
        <div style="display: flex; flex-direction: column; gap: 10px;">${sectionHead('Per week', 'pace 2.4 a week')}${weeksChart([2, 3, 1, 3, 2, 3, 3, 2], 2.4, { hide: [6] })}</div>
        <div style="display: flex; flex-direction: column;">${sectionHead('What moved it')}${[['Sun 6 Dec', 'Workout', '19'], ['Thu 3 Dec', 'Workout · logged Fri', '18'], ['Tue 1 Dec', 'Workout', '17'], ['Sat 28 Nov', 'Workout', '16']].map(([d, w, n], i) => `<div class="num" style="display: grid; grid-template-columns: 90px minmax(0, 1fr) auto; gap: 8px; padding: 10px 0; ${i < 3 ? `border-bottom: 1px solid ${c('rule')};` : ''} font-size: 14px;"><span style="color: ${c('muted')};">${d}</span><span>${w}</span><span style="font-weight: 700;">+1 → ${n}</span></div>`).join('')}</div>
      </div>
    </div>
  </main>
</div>`,
};

module.exports = [].concat([signIn, checkEmail, todayEmpty, today, todayTick, pastDay, moodSheet, welcomeBack, habitEditor, linkGoal, goals, goalDetail, goalEditor, levelUp, results, settings, deleted, lapToday, lapGoals], require('./phase1-requests.js'), require('./phase1-m2.js'), require('./phase1-m3.js'), require('./phase1-m4.js'), require('./phase1-m5.js'));
