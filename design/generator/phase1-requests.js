// Answers to design requests #1–#8 (M1). Rows 5 and 6 of the Phase 1 page.
const L = require('./lib.js');
const { c, icon, label, LABEL, h1, h2, p, small, sectionHead, bar, phone, topBar } = L;

const wideHead = (title, sub) => `<div style="display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; border-bottom: 2px solid ${c('ink')}; padding-bottom: 14px;">
  ${h1(title, 48, 'letter-spacing: -0.04em;')}<span style="font-size: 14px; color: ${c('ink2')}; max-width: 560px; text-align: right; line-height: 1.45;">${sub}</span>
</div>`;
const slice = (n, title, inner, note) => `<div style="display: flex; flex-direction: column; gap: 10px; min-width: 0;">
  <span style="${LABEL}"><span class="num" style="color: ${c('ink')};">${n}</span> · ${title}</span>
  <div style="border: 1px solid ${c('rule')}; padding: 16px; display: flex; flex-direction: column; gap: 14px;">${inner}</div>
  ${note ? p(note, 'font-size: 13px;') : ''}
</div>`;
const grid3 = (cells) => `<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 32px; align-items: start;">${cells.join('')}</div>`;
const alertBanner = (ic, t, action) => `<div role="alert" style="display: flex; align-items: center; gap: 10px; padding: 8px 8px 8px 12px; min-height: 52px; box-sizing: border-box; border: 2px solid ${c('ink')};">${icon(ic, 18, 2)}<span style="flex-grow: 1; font-size: 14px; font-weight: 500; line-height: 1.35;">${t}</span>${action ? `<a href="#" style="min-height: 44px; display: flex; align-items: center; padding: 0 8px; font-size: 14px; font-weight: 700; color: inherit; white-space: nowrap;">${action}</a>` : ''}</div>`;
let emailN = 0;
const emailFilled = (v = 'you@example.com') => L.field('Email', v, { id: 'ss-email-' + (++emailN), type: 'email' });
const sendBtn = L.btnPrimary('Email me a sign-in link', { ic: 'arrowR' });
const btnDisabled = (t) => `<button aria-disabled="true" style="min-height: 52px; width: 100%; box-sizing: border-box; background: transparent; color: ${c('muted')}; border: 2px dashed ${c('muted')}; display: flex; align-items: center; justify-content: center; padding: 0 18px; font-size: 15px; font-weight: 700;"><span class="num">${t}</span></button>`;

// ---------- #2 sign-in states ----------
const signInStates = {
  file: 'P1-SignInStates.dc.html', title: 'Sign-in: waiting and errors', w: 1200, h: 1320, row: 5,
  body: `<div style="padding: 48px 56px; display: flex; flex-direction: column; gap: 32px;">
  ${wideHead('Sign-in states', 'Requests #2, #17. Banners sit directly above the control they relate to and replace each other. Link expired and link used are on P1-CheckEmailStates. Field errors sit under their field. Both clear as soon as the user edits the field or taps again.')}
  ${grid3([
    slice('01', 'Sending', `${emailFilled()}<button aria-busy="true" style="min-height: 52px; width: 100%; box-sizing: border-box; background: ${c('ink')}; color: ${c('inv')}; border: 2px solid ${c('ink')}; display: flex; align-items: center; justify-content: space-between; padding: 0 18px; font-size: 15px; font-weight: 700;"><span>Sending link…</span>${icon('sync', 18, 2.5)}</button>`, 'The button label changes and further taps are ignored until the request returns. The field stays editable. On success, go to Check your email.'),
    slice('02', 'Email isn’t valid', `${L.fieldError('Email', 'you@example', 'Enter a full email address, like name@example.com.', { id: 'ss-inv', type: 'email' })}${sendBtn}`, 'Checked when Send is tapped, never while typing. Focus moves to the field. 3px ink border plus the message; no red.'),
    slice('03', 'Offline', `${emailFilled()}${alertBanner('cloudOff', 'You’re offline. Sign-in needs a connection: connect, then send again.', '')}${sendBtn}`, 'Shown when Send is tapped with no connection. The button stays active so a retry works the moment the phone is back online.'),
    slice('04', 'Too many requests', `${emailFilled()}${alertBanner('mail', 'Too many links asked for. You can send another in a minute.', '')}${btnDisabled('Send again in 0:45')}`, 'Server rate limit. The button counts down from the wait the server returns, then becomes “Email me a sign-in link” again. Dashed muted = waiting.'),
    slice('05', 'Couldn’t send', `${emailFilled()}${alertBanner('alert', 'We couldn’t send the link. Try again in a moment.', 'Try again')}${sendBtn}`, 'Any other server or network error. “Try again” repeats the same request.'),
    slice('06', 'Link opened in another browser', `${alertBanner('alert', 'That link only works in the browser where you asked for it, and it’s now used up. Send a new link from here to sign in on this device.', '')}${L.field('Email', '', { id: 'ss-other', type: 'email', placeholder: 'you@example.com' })}${sendBtn}`, 'On Sign in, when a link arrives in a browser that didn’t ask for it: another device, or Safari instead of the Home Screen app. The form below lets the user sign in here instead.'),
    slice('07', 'For screen readers', `<div style="display: flex; flex-direction: column; gap: 8px; font-size: 13px; line-height: 1.45;"><span>Banners: <code>role="alert"</code>, announced once.</span><span>Field errors: <code>aria-invalid="true"</code> and <code>aria-describedby</code> pointing at the message.</span><span>Sending: <code>aria-busy="true"</code> on the button.</span><span>Countdown: announce only the start and the end, not every second.</span></div>`, ''),
  ])}
</div>`,
};

// ---------- #1 help ----------
const HELP_TODAY = [
  ['How do I mark a habit done?', 'Tap its box. A tick and the word “Done” appear. Tap again to undo.'],
  ['I missed a day.', 'Nothing resets. Tap the day in the week strip at the top to log it: any of the last 7 days.'],
  ['What’s the line under a habit?', 'The goal it counts towards and how far along that goal is. Each tick moves it.'],
  ['What does “3 of 4 this week” mean?', 'Ticks so far this week against the habit’s weekly target. Weeks run Monday to Sunday.'],
];
const helpList = (items) => `<dl style="margin: 0; display: flex; flex-direction: column;">${items.map(([q, a], i) => `<div style="padding: 12px 0; ${i < items.length - 1 ? `border-bottom: 1px solid ${c('rule')};` : ''} display: flex; flex-direction: column; gap: 4px;"><dt style="font-size: 15px; font-weight: 700;">${q}</dt><dd style="margin: 0; font-size: 14px; line-height: 1.45; color: ${c('ink2')};">${a}</dd></div>`).join('')}</dl>`;

const help = {
  file: 'P1-Help.dc.html', title: 'Help sheet', w: 390, h: 844, row: 5,
  body: L.sheetScreen('Help · Today', `
    ${helpList(HELP_TODAY)}
    ${small('Works offline. The text changes with the screen you opened it from.')}
  `, { behind: `${topBar('GritHouse')}<div style="padding-top: 16px;">${h1('Today', 48)}</div>` }),
};

const lapHelp = {
  file: 'L1-Help.dc.html', title: 'Help panel · laptop', w: 1280, h: 800, row: 5, expand: true,
  body: `<div style="display: flex; flex-wrap: wrap; flex-grow: 1; align-items: stretch; position: relative;">
  ${L.sidebar('Today', [['Today', 'home', 'L1-Today.dc.html'], ['Goals', 'flag', 'L1-Goals.dc.html'], ['Results', 'chart', 'P1-Results.dc.html'], ['Settings', 'gear', 'P1-Settings.dc.html']], { sync: 'savedDevice' })}
  <main aria-hidden="true" style="flex: 999 1 560px; min-width: 0; padding: 32px 40px; opacity: 0.45;">
    <div style="display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid ${c('ink')}; padding-bottom: 12px;"><div style="display: flex; flex-direction: column; gap: 4px;">${label('Sunday 6 December', `color: ${c('muted')};`)}${h1('Today', 56)}</div></div>
  </main>
  <aside role="dialog" aria-modal="false" aria-label="Help · Today" style="position: absolute; top: 0; right: 0; bottom: 0; width: min(400px, 100%); box-sizing: border-box; background: ${c('paper')}; border-left: 2px solid ${c('ink')}; padding: 24px 28px; display: flex; flex-direction: column; gap: 16px; overflow-y: auto;">
    <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid ${c('ink')}; padding-bottom: 10px;">${h2('Help · Today')}<button aria-label="Close help" style="width: 44px; height: 44px; margin-right: -10px; border: 0; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center;">${icon('x', 22, 2)}</button></div>
    ${helpList(HELP_TODAY)}
    ${small('On laptop, help opens as this panel on the right; the page behind stays usable. Esc closes it and returns focus to the Help button.')}
  </aside>
</div>`,
};

// ---------- #5 sync sheet ----------
const syncPanel = (ic, title, body, facts) => `<div role="dialog" aria-label="${title}" style="background: ${c('paper')}; border: 1px solid ${c('rule')}; border-top: 2px solid ${c('ink')}; padding: 8px 20px 24px; display: flex; flex-direction: column; gap: 14px;">
  <div style="display: flex; justify-content: center; padding-top: 2px;"><span style="width: 40px; height: 4px; background: ${c('rule')};"></span></div>
  <div style="display: flex; justify-content: space-between; align-items: center;"><div style="display: flex; align-items: center; gap: 10px;">${icon(ic, 22, 2)}${h2(title)}</div><button aria-label="Close" style="width: 44px; height: 44px; margin-right: -10px; border: 0; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center;">${icon('x', 22, 2)}</button></div>
  ${p(body, 'font-size: 14px;')}
  <div style="display: flex; flex-direction: column;">${facts.map(([a, b], i) => `<div class="num" style="display: flex; justify-content: space-between; gap: 12px; padding: 10px 0; ${i < facts.length - 1 ? `border-bottom: 1px solid ${c('rule')};` : ''} font-size: 14px;"><span style="color: ${c('muted')};">${a}</span><span style="font-weight: 600; text-align: right;">${b}</span></div>`).join('')}</div>
</div>`;
const syncStates = {
  file: 'P1-SyncStates.dc.html', title: 'Sync pill sheet', w: 1200, h: 1060, row: 5,
  body: `<div style="padding: 48px 56px; display: flex; flex-direction: column; gap: 32px;">
  ${wideHead('Sync sheet', 'Request #5. Tapping the sync pill opens this bottom sheet (laptop: the same panel as Help, on the right). One sheet per state; it updates live if the state changes while open. No buttons: syncing is automatic.')}
  ${grid3([
    slice('M1–M2', 'Saved on this phone · before sync exists', syncPanel('device', 'Saved on this phone', 'Everything you log is saved on this device and works offline. Syncing with your other devices arrives in a later update.', [['This device', 'Phone · Chrome']]), 'The only state until M3.'),
    slice('M3+', 'Saved on this phone', syncPanel('device', 'Saved on this phone', 'Everything you log is saved here first, so it’s instant and works offline. It copies to your account in the background.', [['Waiting to sync', '2 changes'], ['Last synced', '2 min ago']]), 'Online, with changes not yet sent.'),
    slice('M3+', 'Syncing', syncPanel('sync', 'Syncing', 'Copying your changes to your account. Keep using the app; nothing waits on this.', [['Sending', '2 changes'], ['Last synced', '2 min ago']]), ''),
    slice('M3+', 'Synced', syncPanel('cloud', 'Synced', 'This phone and your account match. Changes from your other devices show up here whenever this phone is online.', [['Last synced', 'Just now'], ['Signed in as', 'you@example.com']]), ''),
    slice('M3+', 'Offline · N waiting', syncPanel('cloudOff', 'Offline', 'Keep ticking as usual. Your changes are saved on this phone and will sync the next time it’s online. Nothing is lost.', [['Waiting to sync', '3 changes'], ['Last synced', 'Sat 5 Dec, 21:40']]), 'Information, not an error: ink only, no warning icon.'),
    slice('', 'Rules', `<div style="display: flex; flex-direction: column; gap: 8px; font-size: 13px; line-height: 1.45;"><span>“Last synced” uses relative time under an hour (“Just now”, “2 min ago”), then “Sat 5 Dec, 21:40”.</span><span>Counts are changes, not records: a tick and its undo are 2.</span><span>“This device” names the device type and browser from the user agent.</span><span>Pill and sheet title always use the same words.</span><span>On a laptop, tablet or anything that isn’t a phone, “phone” becomes “device” in every string: “Saved on this device”, “This device and your account match”.</span></div>`, ''),
  ])}
</div>`,
};

// ---------- #3 goals empty ----------
const goalsEmptyBody = (action) => `
    ${topBar('GritHouse')}
    ${h1('Goals', 48)}
    <div style="display: flex; flex-direction: column; gap: 10px; padding-top: 8px;">
      ${label('No goals yet', `color: ${c('muted')};`)}
      ${h2('A goal gives your habits somewhere to go.')}
      ${p('Pick something with a finish line, like “Exercise 48 times by the end of February”. Link habits to it and every tick moves it.')}
    </div>
    <div aria-hidden="true" style="display: flex; flex-direction: column; gap: 10px; padding: 14px; border: 1px dashed ${c('muted')}; color: ${c('muted')};">
      <span style="font-size: 18px; font-weight: 700;">Get fit by March</span>
      <span class="num" style="font-size: 12px;">Total · ends 28 Feb 2027</span>
      <div style="display: flex; align-items: baseline; gap: 6px;"><span class="num" style="font-size: 32px; font-weight: 800; line-height: 1;">0</span><span class="num" style="font-size: 14px;">/ 48 workouts</span></div>
      <div style="height: 4px; background: ${c('track')};"></div>
    </div>
    ${action}`;
const goalsEmpty = {
  file: 'P1-GoalsEmpty.dc.html', title: 'Goals · empty', w: 390, h: 844, row: 6,
  body: phone(goalsEmptyBody(L.btnPrimary('Create a goal', { href: 'P1-GoalEditor.dc.html', ic: 'plus' })), { nav: 'Goals' }),
};

// ---------- #4 results empty ----------
const resultsEmpty = {
  file: 'P1-ResultsEmpty.dc.html', title: 'Results · nothing yet', w: 390, h: 844, row: 6,
  body: phone(`
    ${topBar('GritHouse')}
    <div style="display: flex; flex-direction: column; gap: 4px;">${label('This week · 30 Nov – 6 Dec', `color: ${c('muted')};`)}${h1('Results', 48)}</div>
    <div style="display: flex; flex-direction: column; gap: 10px; padding-top: 8px;">
      ${h2('Nothing to count yet.')}
      ${p('Each week, this shows how every habit did against its weekly target, Monday to Sunday. Your first check-in starts it.')}
    </div>
    <div aria-hidden="true" style="display: flex; flex-direction: column; color: ${c('muted')};">
      <div style="display: grid; grid-template-columns: minmax(0, 1fr) 58px 62px; gap: 8px; border-bottom: 1px dashed ${c('muted')}; padding: 4px 0 6px;">${label('Habit')}${label('Days', 'text-align: right;')}${label('Target', 'text-align: right;')}</div>
      ${[0, 1, 2].map(() => `<div style="display: grid; grid-template-columns: minmax(0, 1fr) 58px 62px; gap: 8px; padding: 14px 0; border-bottom: 1px dashed ${c('muted')};"><span style="height: 10px; width: 60%; background: ${c('track')};"></span><span style="height: 10px; width: 28px; justify-self: end; background: ${c('track')};"></span><span style="height: 10px; width: 36px; justify-self: end; background: ${c('track')};"></span></div>`).join('')}
    </div>
    ${L.btnSecondary('Go to Today', { href: 'P1-Today.dc.html' })}
  `, { nav: 'Results' }),
};

// ---------- #7 laptop first run ----------
const SIDE_P1 = [['Today', 'home', 'L1-Today.dc.html'], ['Goals', 'flag', 'L1-Goals.dc.html'], ['Results', 'chart', 'P1-Results.dc.html'], ['Settings', 'gear', 'P1-Settings.dc.html']];
const lapTodayEmpty = {
  file: 'L1-TodayEmpty.dc.html', title: 'Today · first run, laptop', w: 1280, h: 800, row: 6, expand: true,
  body: `<div style="display: flex; flex-wrap: wrap; flex-grow: 1; align-items: stretch;">
  ${L.sidebar('Today', SIDE_P1, { sync: 'savedDevice' })}
  <main style="flex: 999 1 560px; min-width: 0; padding: 32px 40px; display: flex; flex-wrap: wrap; gap: 40px; align-content: flex-start;">
    <div style="flex: 3 1 480px; min-width: 0; display: flex; flex-direction: column; gap: 20px;">
      <div style="display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid ${c('ink')}; padding-bottom: 12px;"><div style="display: flex; flex-direction: column; gap: 4px;">${label('Sunday 6 December', `color: ${c('muted')};`)}${h1('Today', 56)}</div>${L.helpBtnSimple()}</div>
      <div style="display: flex; flex-direction: column; gap: 10px; max-width: 560px;">${h2('Start with one habit you already half-do.')}${p('Link it to a goal you care about. Every tick then shows that goal move.')}</div>
      <div aria-hidden="true" style="display: flex; gap: 14px; padding: 14px; border: 1px dashed ${c('muted')}; max-width: 560px;">
        <span style="width: 44px; height: 44px; border: 2px dashed ${c('muted')}; box-sizing: border-box; flex-shrink: 0;"></span>
        <div style="flex-grow: 1; display: flex; flex-direction: column; gap: 6px; color: ${c('muted')};"><span style="font-size: 16px; font-weight: 600;">Read 20 pages</span><span style="font-size: 13px;">In bed, before lights out</span><span class="num" style="font-size: 12px; display: flex; gap: 6px; align-items: center;">${icon('arrowR', 12, 2.5)}Read 12 books in 2027 · 0/12</span></div>
      </div>
      <div style="display: flex; gap: 12px; flex-wrap: wrap;">${L.btnPrimary('Add a habit', { href: 'P1-HabitEditor.dc.html', ic: 'plus', full: false })}${L.btnSecondary('Set a goal first', { href: 'P1-GoalEditor.dc.html', full: false })}</div>
    </div>
    <aside style="flex: 2 1 300px; min-width: 0; display: flex; flex-direction: column; gap: 4px;">
      ${sectionHead('How it works')}
      ${[['01', 'Add a habit with a “when”', '“After dinner” beats “sometime”.'], ['02', 'Link it to a goal', 'A goal with a finish line: “48 workouts by March”.'], ['03', 'Tick it', 'Each tick shows the goal move. Missed days never reset anything.']].map(([n, t, d], i) => `<div style="display: flex; gap: 14px; padding: 14px 0; ${i < 2 ? `border-bottom: 1px solid ${c('rule')};` : ''}"><span class="num" style="font-size: 13px; font-weight: 700; color: ${c('ink')}; padding-top: 2px;">${n}</span><div style="display: flex; flex-direction: column; gap: 4px;"><span style="font-size: 15px; font-weight: 700;">${t}</span><span style="font-size: 14px; line-height: 1.4; color: ${c('ink2')};">${d}</span></div></div>`).join('')}
    </aside>
  </main>
</div>`,
};

// ---------- #7, #8: features not built yet ----------
const todayPending = `${topBar('GritHouse')}${h1('Today', 48)}<div style="display: flex; flex-direction: column; gap: 10px;">${h2('Start with one habit you already half-do.')}${p('Link it to a goal you care about. Every tick then shows that goal move.', 'font-size: 14px;')}</div>${L.pending('Adding habits arrives in a later update.')}`;
const goalsPending = `${topBar('GritHouse')}${h1('Goals', 48)}<div style="display: flex; flex-direction: column; gap: 10px;">${label('No goals yet', `color: ${c('muted')};`)}${h2('A goal gives your habits somewhere to go.')}${p('Pick something with a finish line, like “Exercise 48 times by the end of February”.', 'font-size: 14px;')}</div>${L.pending('Creating goals arrives in a later update.')}`;
const settingsM1 = `${topBar('GritHouse')}${h1('Settings', 48)}<div style="display: flex; flex-direction: column;">${sectionHead('Account')}${L.listRow('you@example.com', { sub: 'Signed in with email link', ic: 'mail', chevron: false })}${L.listRow('Sign out', { ic: 'arrowR', chevron: false, last: true })}</div><div style="display: flex; gap: 10px; align-items: flex-start;">${icon('shield', 16, 2, 'margin-top: 2px;')}${small('No ads, no trackers, data never sold. GritHouse 0.1')}</div>`;

const notBuilt = {
  file: 'P1-NotBuiltYet.dc.html', title: 'Before a feature ships', w: 1200, h: 1040, row: 6,
  body: `<div style="padding: 48px 56px; display: flex; flex-direction: column; gap: 32px;">
  ${wideHead('Before a feature ships', 'Requests #3, #7, #8. One rule: what isn’t built yet isn’t shown. No disabled or inert controls, no dead links.')}
  ${grid3([
    slice('M1', 'Today, before the habit editor (M2)', todayPending, 'The phone and laptop first-run screens, with the two buttons replaced by the dashed note. From M2: “Add a habit” appears. From M4: “Set a goal first” appears.'),
    slice('M1–M3', 'Goals, before the goal editor (M4)', goalsPending, 'Same empty state as P1-GoalsEmpty, without the example goal and with the note instead of “Create a goal”.'),
    slice('M1', 'Settings, before its features', settingsM1, 'Sign out is always here. Sections and rows are added as their features ship (table below).'),
  ])}
  <div style="display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 48px;">
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Settings rows by milestone')}
      ${[['M1', 'Account (email, Sign out) · privacy line and version'], ['M3', 'Your data › Sync · Recently deleted'], ['M5', 'Game section (Game layer, Celebrations, Haptics)'], ['M6', 'Your data › Export everything · Week starts on']].map(([m, t], i, a) => `<div style="display: grid; grid-template-columns: 56px minmax(0, 1fr); gap: 12px; padding: 10px 0; ${i < a.length - 1 ? `border-bottom: 1px solid ${c('rule')};` : ''} font-size: 14px;"><b class="num">${m}</b><span>${t}</span></div>`).join('')}
      ${small('Section order is fixed as on P1-Settings: Game, Your data, Account. A section with no rows yet is left out entirely.', 'padding-top: 10px;')}
    </div>
    <div style="display: flex; flex-direction: column; gap: 10px;">
      ${sectionHead('The rule, everywhere')}
      ${p('<b>Rows, links and nav items</b> for unbuilt features are left out, not greyed out.', 'font-size: 14px;')}
      ${p('<b>An empty state whose main action isn’t built</b> keeps its heading and explanation and swaps the button for the dashed note: “&lt;Thing&gt; arrives in a later update.” Dashed = not yet, as elsewhere in the system.', 'font-size: 14px;')}
      ${p('<b>Help text</b> leaves out answers about features that aren’t built.', 'font-size: 14px;')}
      ${p('<b>Never</b> name milestones in the UI; the note says “a later update”.', 'font-size: 14px;')}
    </div>
  </div>
</div>`,
};

// ---------- #17 link-only check email ----------
const linkNote = `<div style="display: flex; gap: 10px; align-items: flex-start;">${icon('alert', 18, 2, 'margin-top: 1px;')}${p('The link only works in this browser, where you asked for it. Opened anywhere else, it’s used up and you’ll need a new one.', 'font-size: 14px;')}</div>`;
const linksRow = ({ again = L.btnText('Send it again'), diff = 'P1-SignIn.dc.html' } = {}) => `<div style="display: flex; justify-content: space-between; gap: 16px; flex-wrap: wrap;">${again}${L.btnText('Use a different email', { href: diff })}</div>`;
const waitText = L.textWait;
const sentLine = `<p role="status" style="margin: 0; display: flex; gap: 8px; align-items: center; font-size: 14px; font-weight: 600;">${icon('mail', 18, 2)}New link sent. Only the newest link works.</p>`;
const ceIntro = p('We sent a sign-in link to <b>you@example.com</b>. Open the email on this device and tap the link.', 'font-size: 14px;');
const checkEmailStates = {
  file: 'P1-CheckEmailStates.dc.html', title: 'Check your email: link-only states', w: 1200, h: 940, row: 7,
  body: `<div style="padding: 48px 56px; display: flex; flex-direction: column; gap: 32px;">
  ${wideHead('Check your email', 'Request #17. M1 is link-only: the built-in email can’t carry a code. A banner sits above the links row, the control that fixes it, as on Sign in it sits above the button.')}
  ${grid3([
    slice('01', 'Sent again', `${ceIntro}${sentLine}${linksRow({ again: waitText('Send again in 0:45') })}`, 'After every send, the first one included, “Send it again” waits out the server’s limit (one link per address a minute): muted, no underline, not focusable as a link. At 0:00 it becomes the underlined “Send it again”. The status line is announced once.'),
    slice('02', 'Link expired', `${ceIntro}${alertBanner('mail', 'That sign-in link has expired. Links last 15 minutes.', 'Send new')}${linksRow()}`, 'When an expired link is opened in this browser, the app opens here with this banner.'),
    slice('03', 'Link already used', `${ceIntro}${alertBanner('mail', 'That link has already been used. Send a new one to sign in.', 'Send new')}${linksRow()}`, 'Each link works once. “Send new” sends to the same address, then shows Sent again.'),
    slice('04', 'Offline', `${ceIntro}${alertBanner('cloudOff', 'You’re offline. Sending a new link needs a connection: connect, then try again.', '')}${linksRow()}`, 'Shown when Send it again is tapped offline. The link stays tappable.'),
    slice('05', 'Couldn’t send', `${ceIntro}${alertBanner('alert', 'We couldn’t send the link. Try again in a moment.', 'Try again')}${linksRow()}`, 'Any other server or network error.'),
    slice('', 'Rules', `<div style="display: flex; flex-direction: column; gap: 8px; font-size: 13px; line-height: 1.45;"><span>Reloading or relaunching reopens this screen with the stored address while the link is under 15 minutes old; after that the app opens on Sign in with the address filled in.</span><span>Sending again replaces the previous link.</span><span>While “Send again in m:ss” counts down, an expired or used banner keeps its words but drops “Send new”; the action returns at 0:00.</span><span>No code field and no “code” wording anywhere until the email can carry one (P1-CodeStates).</span></div>`, ''),
  ])}
</div>`,
};

// ---------- #11 laptop sign-in ----------
const lapHeader = `<header style="display: flex; justify-content: space-between; align-items: center; min-height: 64px; padding: 0 40px; border-bottom: 2px solid ${c('ink')};"><span style="font-size: 20px; font-weight: 800; letter-spacing: -0.02em;">GritHouse</span>${L.helpBtnSimple()}</header>`;
const lapSignedOut = (left, right, foot) => `<div style="display: flex; flex-direction: column; flex-grow: 1;">
  ${lapHeader}
  <main style="flex-grow: 1; display: flex; flex-wrap: wrap; align-content: center; align-items: flex-end; gap: 48px 80px; padding: 64px 40px;">
    <div style="flex: 7 1 420px; min-width: 0; display: flex; flex-direction: column; gap: 16px;">${left}</div>
    <div style="flex: 5 1 320px; min-width: 0; max-width: 440px; display: flex; flex-direction: column; gap: 14px; border-top: 2px solid ${c('ink')}; padding-top: 20px;">${right}</div>
  </main>
  <footer style="display: flex; gap: 10px; align-items: flex-start; border-top: 1px solid ${c('rule')}; padding: 16px 40px 24px;">${foot}</footer>
</div>`;
const lapSignIn = {
  file: 'L1-SignIn.dc.html', title: 'Sign in · laptop', w: 1280, h: 800, row: 7, expand: true,
  body: lapSignedOut(
    `${h1('Habits that move your goals.', 72, 'letter-spacing: -0.045em; max-width: 680px;')}${p('Sign in with your email. No password to remember.', 'font-size: 17px;')}`,
    `${L.field('Email', '', { id: 'lsi-email', type: 'email', placeholder: 'you@example.com', hint: 'Pasting is fine. Only your email is stored, no name.' })}${L.btnPrimary('Email me a sign-in link', { href: 'L1-CheckEmail.dc.html' })}`,
    `${icon('shield', 18, 2)}${small('No ads, no trackers. Your data is never sold. Everything you log is saved on this device first and works offline.')}`),
};
const lapCheckEmail = {
  file: 'L1-CheckEmail.dc.html', title: 'Check your email · laptop', w: 1280, h: 800, row: 7, expand: true,
  body: lapSignedOut(
    `<a href="L1-SignIn.dc.html" style="min-height: 44px; width: fit-content; margin-left: -6px; display: inline-flex; align-items: center; gap: 4px; font-size: 14px; font-weight: 600; color: inherit; text-decoration: none;">${icon('chevL', 20, 2)}Sign in</a>${icon('mail', 48, 2)}${h1('Check your email', 64, 'letter-spacing: -0.045em;')}${p('We sent a sign-in link to <b>you@example.com</b>. Open the email on this device and tap the link.', 'font-size: 17px; max-width: 560px;')}`,
    `${linkNote}${linksRow({ again: waitText('Send again in 0:52'), diff: 'L1-SignIn.dc.html' })}`,
    `${small('The link lasts 15 minutes and works once.')}`),
};

// ---------- #16 sign-in code ----------
const busyBtn = (t) => `<button aria-busy="true" style="min-height: 52px; width: 100%; box-sizing: border-box; background: ${c('ink')}; color: ${c('inv')}; border: 2px solid ${c('ink')}; display: flex; align-items: center; justify-content: space-between; padding: 0 18px; font-size: 15px; font-weight: 700;"><span>${t}</span>${icon('sync', 18, 2.5)}</button>`;
const signBtn = L.btnPrimary('Sign in', { ic: 'arrowR' });
let codeN = 0;
const code = (v, err) => L.codeField(v, { id: 'cs-' + (++codeN), err });
const codeStates = {
  file: 'P1-CodeStates.dc.html', title: 'Sign-in code (later): entry and errors', w: 1200, h: 1420, row: 8,
  body: `<div style="padding: 48px 56px; display: flex; flex-direction: column; gap: 32px;">
  ${wideHead('Sign-in code', 'Not in M1 (request #17): ships unchanged once the sign-in email can carry a code (custom email sending). Request #16. The email carries a link and a 6-digit code. The code is typed on Check your email (phone and laptop), on the device that asked. Field errors sit under the field; banners above the button, one at a time.')}
  ${grid3([
    slice('01', 'Code entered', `${code('482913')}${signBtn}`, 'Paste and one-time-code autofill both fill the field. Strip spaces and dashes as they arrive (“482 913” → 482913). Sign in only on tap or Enter, never automatically.'),
    slice('02', 'Not all 6 digits', `${code('4829', 'Enter all 6 digits from the email.')}${signBtn}`, 'Checked when Sign in is tapped. Focus moves to the field.'),
    slice('03', 'Wrong code', `${code('482931', 'That code doesn’t match. Use the code from the newest email.')}${signBtn}`, 'Sending a new email replaces the old code, so an older email’s code reads as wrong.'),
    slice('04', 'Code expired', `${alertBanner('mail', 'That code has expired. Codes last 15 minutes.', 'Send new')}${code('482913')}${signBtn}`, '“Send new” sends to the same address and shows Sending.'),
    slice('05', 'Code already used', `${alertBanner('mail', 'That code has already been used. Send a new one to sign in.', 'Send new')}${code('482913')}${signBtn}`, 'Also what the user meets if tapping the link in another browser used the code up.'),
    slice('06', 'Too many tries', `${alertBanner('alert', 'Too many wrong codes. You can try again in a few minutes.', '')}${code('482931')}${btnDisabled('Try again in 4:52')}`, 'Counts down from the wait the server returns, then the button reads “Sign in” again. The field stays editable.'),
    slice('07', 'Offline', `${alertBanner('cloudOff', 'You’re offline. Signing in needs a connection: connect, then try again.', '')}${code('482913')}${signBtn}`, 'The button stays active so a retry works the moment the device is back online.'),
    slice('08', 'Signing in', `${code('482913')}${busyBtn('Signing in…')}`, 'On success, go to Today. Repeat taps are ignored while busy.'),
    slice('09', 'Input and screen readers', `<div style="display: flex; flex-direction: column; gap: 8px; font-size: 13px; line-height: 1.45;"><span>One field, not six boxes: paste, autofill and screen readers all work.</span><span><code>inputmode="numeric"</code>, <code>autocomplete="one-time-code"</code>, label “6-digit code”.</span><span>28px bold tabular digits, 0.3em letter spacing.</span><span>Errors: <code>aria-invalid</code> plus <code>aria-describedby</code> on the message; banners <code>role="alert"</code>. Both clear when the field is edited.</span></div>`, ''),
  ])}
</div>`,
};

const signInEmail = {
  file: 'P1-SignInEmail.dc.html', title: 'Sign-in email (later, with code)', w: 640, h: 760, row: 8,
  body: `<div style="padding: 32px 40px; display: flex; flex-direction: column; gap: 16px; flex-grow: 1;">
  <div class="num" style="display: flex; flex-direction: column; gap: 4px; font-size: 13px; border-bottom: 1px solid ${c('rule')}; padding-bottom: 12px;"><span><span style="color: ${c('muted')};">From</span> GritHouse</span><span><span style="color: ${c('muted')};">Subject</span> <b>GritHouse sign-in code: 482913</b></span></div>
  <div style="background: ${c('surface')}; border: 1px solid ${c('rule')}; padding: 32px; display: flex; flex-direction: column; gap: 20px;">
    <span style="font-size: 20px; font-weight: 800; letter-spacing: -0.02em; border-bottom: 2px solid ${c('ink')}; padding-bottom: 10px;">GritHouse</span>
    <div style="display: flex; flex-direction: column; gap: 10px;">${h1('Sign in to GritHouse', 32)}${p('Tap the button on the device where you asked to sign in.', 'font-size: 15px;')}</div>
    <a href="#" style="align-self: flex-start; min-height: 52px; padding: 0 32px; display: flex; align-items: center; background: ${c('ink')}; color: ${c('inv')}; font-size: 15px; font-weight: 700; text-decoration: none;">Sign in</a>
    <div style="display: flex; flex-direction: column; gap: 8px; border-top: 1px solid ${c('rule')}; padding-top: 20px;">
      ${label('Or type this code')}
      <span class="num" style="font-size: 44px; font-weight: 800; letter-spacing: 0.12em; line-height: 1.1;">482913</span>
      ${p('Type it on the Check your email screen. Use it when this email opened on a different device or browser.', 'font-size: 14px;')}
    </div>
    ${small('The link and the code last 15 minutes and work once. If you didn’t ask to sign in, ignore this email: nothing happens.', `border-top: 1px solid ${c('rule')}; padding-top: 16px;`)}
    ${small('GritHouse · No ads, no trackers. Your data is never sold.')}
  </div>
</div>`,
};

module.exports = [signInStates, help, lapHelp, syncStates, goalsEmpty, resultsEmpty, lapTodayEmpty, notBuilt, lapSignIn, lapCheckEmail, checkEmailStates, codeStates, signInEmail];
