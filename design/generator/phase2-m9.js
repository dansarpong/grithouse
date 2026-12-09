// Answers to design requests #134–#144 (M9 reminders). Rows 11 and 12 of the Phase 2 page.
const L = require('./lib.js');
const { c, icon, label, LABEL, h1, h2, p, small, sectionHead, phone } = L;

const NAV_M9 = L.NAV_P2;
const SIDE_TOP = [['Today', 'home', 'L2-Today.dc.html'], ['Goals', 'flag', 'L1-Goals.dc.html'], ['Tasks', 'list', 'L2-Tasks.dc.html'], ['Journal', 'pen', 'L2-Journal.dc.html']];
const SIDE_LOW = [['Results', 'chart', 'L1-Results.dc.html'], ['Reminders', 'bell', 'L2-Reminders.dc.html'], ['Settings', 'gear', 'L1-Settings.dc.html']];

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

const sw = (on, aria) => `<button role="switch" aria-checked="${on}" aria-label="${aria}" style="width: 52px; height: 32px; flex-shrink: 0; border: 2px solid ${c('ink')}; background: ${on ? c('ink') : 'transparent'}; padding: 2px; display: flex; justify-content: ${on ? 'flex-end' : 'flex-start'}; box-sizing: border-box;"><span style="width: 24px; height: 24px; background: ${on ? c('inv') : c('ink')};"></span></button>`;
const timeBtn = (t, n) => `<input type="time" value="${t}" aria-label="Reminder time for ${n}" class="num" style="min-height: 44px; width: 104px; box-sizing: border-box; padding: 0 8px; border: 2px solid ${c('ink')}; background: transparent; color: ${c('ink')}; font-size: 15px; font-weight: 600; border-radius: 0; font-family: inherit;">`;
const setTime = (n) => `<button aria-label="Set a reminder time for ${n}" style="min-height: 44px; width: 104px; padding: 0 8px; border: 2px dashed ${c('ink')}; background: transparent; color: ${c('ink')}; font-size: 14px; font-weight: 600;">Set time</button>`;
const rrow = (n, line, t, on, { last = false, stack = false } = {}) => stack
  ? `<div style="display: flex; flex-direction: column; gap: 8px; padding: 12px 0; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`}"><div style="display: flex; flex-direction: column; gap: 3px;"><span style="font-size: 22px; font-weight: 600; line-height: 1.3;">${n}</span><span style="font-size: 18px; color: ${c('muted')}; line-height: 1.3;">${line}</span></div><div style="display: flex; gap: 12px; align-items: center;">${t ? timeBtn(t, n) : setTime(n)}${sw(on, `Remind me: ${n}`)}</div></div>`
  : `<div style="display: flex; align-items: center; gap: 12px; padding: 10px 0; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`}"><div style="flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 15px; font-weight: 600; line-height: 1.35;">${n}</span><span style="font-size: 12px; color: ${c('muted')}; line-height: 1.35;">${line}</span></div>${t ? timeBtn(t, n) : setTime(n)}${sw(on, `Remind me: ${n}`)}</div>`;
const deviceToggle = (on = true, desc = 'Reminders for every switch below come here too.') => L.toggle('Reminders on this device', on, { desc });
const ROWS = [['Workout', 'Mon, Wed, Fri · After work, 6 pm', '18:00', true], ['Code for an hour', 'Daily · After dinner, at the desk', '20:30', true], ['Read 20 pages', '3 times a week · In bed, before lights out', '22:15', false], ['Stretch, 10 min', 'Daily', '', false]];
const toastErr = (t, line) => L.toastError(t, line);

// ---------- the screen (#134, #135) ----------
const remindersBody = (stack = false) => `
  ${deviceToggle()}
  <div style="display: flex; flex-direction: column;">
    ${sectionHead('Habits', 'on their due days')}
    ${ROWS.map(([n, line, t, on], i) => rrow(n, line, t, on, { last: i === ROWS.length - 1, stack })).join('')}
  </div>
  <div style="display: flex; flex-direction: column;">
    ${sectionHead('Weekly')}
    ${rrow('Sunday review', 'Sundays · “Your week is ready to review.”', '19:00', true, { last: true, stack })}
  </div>
  ${small('Reminders never say you missed something. Each habit gets one a day, only when it’s due and not yet done.')}`;
const screen = {
  file: 'P2-RemindersM9.dc.html', title: 'Reminders at M9', w: 390, h: 1060, row: 11,
  body: phone(`
    ${L.topBar('More', { back: 'P2-MoreM9.dc.html', sync: 'synced' })}
    ${h1('Reminders', 40)}
    ${remindersBody()}
  `, { nav: 'More', navItems: NAV_M9 }),
};

const moreM9 = {
  file: 'P2-MoreM9.dc.html', title: 'More at M9', w: 390, h: 844, row: 11,
  body: phone(`
    ${L.topBar('GritHouse', { sync: 'synced' })}
    ${h1('More', 48)}
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Progress')}
      ${L.listRow('Weekly results', { ic: 'chart', href: 'P1-Results.dc.html', right: 'Week 49', last: true })}
    </div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Settings')}
      ${L.listRow('Reminders', { ic: 'bell', href: 'P2-RemindersM9.dc.html', right: '3 on' })}
      ${L.listRow('Game, data and account', { ic: 'gear', href: 'P1-Settings.dc.html', last: true })}
    </div>
  `, { nav: 'More', navItems: NAV_M9 }),
};

const lapReminders = {
  file: 'L2-Reminders.dc.html', title: 'Reminders · laptop', w: 1280, h: 940, row: 11, expand: true,
  body: `<div style="display: flex; flex-wrap: wrap; flex-grow: 1; align-items: stretch;">
  ${L.sidebar('Reminders', SIDE_TOP.concat(SIDE_LOW)).replace('<a href="L1-Results.dc.html"', `<span aria-hidden="true" style="height: 1px; background: ${c('rule')}; margin: 8px 12px;"></span><a href="L1-Results.dc.html"`)}
  <main style="flex: 999 1 560px; min-width: 0; padding: 32px 40px; display: flex; flex-direction: column; gap: 24px;">
    ${L.lapHead('', 'Reminders')}
    <div style="max-width: 640px; display: flex; flex-direction: column; gap: 20px;">${remindersBody()}</div>
  </main>
</div>`,
};

const navBoard = {
  file: 'P2-NavM9.dc.html', title: 'Reminders: where they live', w: 1200, h: 400, row: 11,
  body: board('Where Reminders live', 'Request #134. Reminders is a setting you visit rarely, so it joins More › Settings on the phone and takes a sidebar item on the laptop, where there is room.', [
    slice('01', 'Phone: More at M9 (P2-MoreM9)', `${L.listRow('Reminders', { ic: 'bell', right: '3 on', last: true })}`, 'In More › Settings, above “Game, data and account”. Value: “N on” (live habits and the Sunday review counted together; archived habits’ kept switches aren’t counted), “Off” when none is on. Below 15.5em the value joins the subline.'),
    slice('02', 'Route, title, Back', rules([
      'Route /reminders. Page title “Reminders · GritHouse”. Top bar Back labelled “More” on phone.',
      'The iPhone banner’s “How” sheet and the device notes link here; a reminder’s notification never opens it (it opens Today or Results, P2-ReminderNotification).',
    ]), ''),
    slice('03', 'Laptop (L2-Reminders)', rules([
      'Sidebar lower group: Results, Reminders, Settings (under the rule). Still no More item.',
      'The screen is one column in the main area, at most 640px wide (rows need the width for name, time and switch), nothing beside it. The page head is the laptop H1 with Help.',
    ]), ''),
  ]),
};

// ---------- #135 row states ----------
const rowStates = {
  file: 'P2-ReminderRowStates.dc.html', title: 'Reminders: rows, time, empty, large text', w: 1200, h: 1340, row: 11,
  body: board('Reminder rows', 'Request #135. Each row is a habit with its own time and switch. Everything saves as it changes, like a tick; nothing waits for a Save.', [
    slice('01', 'Row', `${rrow('Workout', 'Mon, Wed, Fri · After work, 6 pm', '18:00', true, { last: true })}`, 'Name, then a subline: the schedule as everywhere (“Daily”, “Mon, Wed, Fri”, “3 times a week”), then “ · ” and the habit’s “when” cue if it has one. So the row says which days it can come. Then the time and the switch.'),
    slice('02', 'Time', rules([
      'The time is a native time input (input type="time") styled as a 44px bordered box: the phone’s own picker opens, and it shows 12- or 24-hour as the device does. Changing it saves at once; no busy state. Clearing it puts the previous time back (a reminder always has a time).',
      'Times are the device’s local time of day; the screen doesn’t name a time zone.',
    ]), ''),
    slice('03', 'No time yet', `${rrow('Stretch, 10 min', 'Daily', '', false, { last: true })}`, 'A habit with no reminder time shows “Set time” (dashed). Turning its switch on sets 09:00 and moves focus to the time, so it can be changed at once; tapping Set time sets the time and turns the switch on.'),
    slice('04', 'Failed', `${toastErr('Workout’s reminder wasn’t saved', 'This device is out of storage. Free up some space, then try again.')}${toastErr('Workout’s reminder wasn’t saved', 'That change wasn’t saved on this device. Try again.')}`, 'The switch moves at once (written on the device first). If the write fails it moves back, and the not-saved toast says so. Same for a time.'),
    slice('05', 'No habits', `${p('No habits yet. Each habit you add can remind you on its due days.')}${L.btnText('+ Add a habit', { href: 'P1-HabitEditor.dc.html' })}`, 'In place of the Habits section; the Weekly section still shows.'),
    slice('06', 'Which habits', rules([
      'Live habits only, in Today’s order, all in one list (no groups, no paging).',
      'Archived and deleted habits aren’t listed and get no reminders. Their switch and time are kept: unarchiving or restoring brings the reminder back as it was.',
    ]), ''),
    slice('07', 'Long names, large text', `${rrow('Walk the dog round the long way past the park', 'Daily · After the 7 am alarm', '07:15', true, { last: true })}`, 'The name wraps (never clamped here); the time and switch stay right, centred on the row’s text.'),
    slice('08', 'Below 15.5em (320px at 200%)', `<div style="width: 260px;">${rrow('Workout', 'Mon, Wed, Fri · After work, 6 pm', '18:00', true, { last: true, stack: true })}</div>`, 'The time and switch drop under the text in a row, as a list row’s value joins its subline. Both keep 44px.'),
    slice('09', 'On top', rules(['No count or summary line. The only things above the list are the “Reminders on this device” switch and, when this device can’t show them, its note (P2-ReminderPermission).']), ''),
    slice('10', 'Page title at 320px, 200% text (#158)', `<div style="width: 320px; box-sizing: border-box; padding: 8px 16px 12px; border: 1px solid ${c('rule')};">${h1('Reminders', 38)}</div>`, 'Phone: the subpage title, <code>min(var(--gh-text-title1), 12vw)</code>, 800 weight: 40px at 100% text, growing with the text size only up to 12vw (38px at 320px, 47px at 390px). It fits in every fallback font with room to spare. Laptop: the laptop page H1 with Help, unchanged (the 640px column holds it at any text size). If a font is ever so wide the word can’t fit, it breaks (<code>overflow-wrap: break-word</code>) rather than scroll sideways; it is never hyphenated, clamped or cut.'),
  ]),
};

// ---------- #136, #138 permission and device states ----------
const permBoard = {
  file: 'P2-ReminderPermission.dc.html', title: 'Reminders: permission and this device', w: 1200, h: 1260, row: 11,
  body: board('Can this device show them?', 'Requests #136 and #138. A switch belongs to the habit and syncs; whether this device can show it is a separate fact, said once at the top, never row by row.', [
    slice('01', 'The ask', rules([
      '<b>No screen before the browser’s prompt.</b> Turning on a reminder (here, in the habit editor, or the Sunday review), or “Reminders on this device”, asks the browser at once: the tap is the reason, and the row already says what it is for.',
      '<b>While the prompt is open</b> the switch shows on and nothing else changes. <b>Allow:</b> nothing more is shown; it works.',
    ]), ''),
    slice('02', 'Not answered', `${L.banner('bell', 'This device can’t show reminders until you allow notifications.', { action: 'Allow' })}`, 'The prompt was closed without an answer. The switches keep what was set (they work on other devices). Allow asks again.'),
    slice('03', 'Blocked', `${L.banner('bell', 'Notifications are blocked for GritHouse in this browser.', { action: 'How' })}`, 'Block now, or blocked earlier (the browser won’t ask again). How opens a sheet: “Allow notifications” with the steps for this browser (04). When the permission changes, the note goes by itself.'),
    slice('04', 'How: per browser', rules([
      '<b>Chrome, Edge (phone or computer):</b> “Tap the icon left of the address, then Permissions or Site settings › Notifications › Allow.”',
      '<b>Firefox:</b> “Tap the icon left of the address, then clear the block next to Notifications.”',
      '<b>Safari on a Mac:</b> “Safari › Settings › Websites › Notifications, then set GritHouse to Allow.”',
      '<b>iPhone, iPad (Home Screen app):</b> “Open Settings › Notifications › GritHouse and turn on Allow Notifications.”',
      '<b>Any other browser</b> (Samsung Internet, one that hides its name): “Open this site’s settings in your browser, often from the icon left of the address, and allow notifications.” Brave, Opera and other Chrome-based browsers get the Chrome steps; the Mac steps only for Safari on a Mac.',
      'Then “Come back here: reminders start by themselves.” Only the reader’s own browser is shown, never a note that it couldn’t tell.',
    ]), ''),
    slice('05', 'Couldn’t set up', `${L.banner('alert', 'Reminders couldn’t be set up on this device.', { action: 'Try again' })}`, 'Allowed, but subscribing failed (push service or our server refused or unreachable). Try again subscribes again. Also when the server dropped this device’s subscription and the quiet re-subscribe on opening failed.'),
    slice('06', 'Offline', `${L.banner('cloudOff', 'Reminders start on this device once it’s online.')}`, 'Setting up needs a connection once. Offline, switches still change and save; the note goes, and setup runs, when the device is back online.'),
    slice('07', 'Can’t show them here', `${L.banner('bell', 'This browser can’t show reminders. Your switches still work on your other devices.')}`, 'No service worker, Notification or push (an old browser, a private window). The screen and switches stay usable; “Reminders on this device” is hidden.'),
    slice('08', 'Off on this device', `${deviceToggle(false, 'Your switches still work on your other devices.')}`, 'The device switch off removes this device’s subscription; the habit switches are untouched, and turning a habit on later leaves the device off (it was turned off on purpose). Signing out does the same. Turning it on asks (01) if needed. A device that already has permission and has never asked turns itself on with the first switch turned on.'),
    slice('09', 'Dropped and renewed', rules([
      'When the push service drops a subscription (the server removes it after a 404 or 410), the next open of GritHouse re-subscribes quietly if the permission is still Allow. Nothing is shown unless that fails (05). No update banner.',
      'Order when several apply: can’t show (07), blocked (03), not answered (02), couldn’t set up (05), offline (06). One note at a time. Not answered and blocked show only once something is on (the device switch, a habit or the Sunday review), so a new account sees no note.',
    ]), ''),
  ]),
};

// ---------- #137 iPhone ----------
const iphoneBoard = {
  file: 'P2-ReminderIPhone.dc.html', title: 'Reminders on iPhone', w: 1200, h: 720, row: 11,
  body: board('iPhone and iPad', 'Request #137. Safari only delivers web reminders to a site added to the Home Screen. The banner says so where it matters, on this screen, and How shows the three taps.', [
    slice('01', 'The banner', `${L.banner('phone', 'On iPhone, reminders only work after you add GritHouse to your Home Screen.', { action: 'How' })}`, 'On iPhone and iPad in Safari (or any iOS browser) outside the Home Screen app, at the top of Reminders and under the editor’s reminder switch. Never on Android or a computer. Not dismissable: it is the reason they can’t come here. The switches stay usable (they work on other devices). It goes once GritHouse runs from the Home Screen. “Reminders on this device” is hidden here and on iOS before 16.4, as in a browser that can’t show them.'),
    slice('02', 'How (sheet)', `${h2('Add GritHouse to your Home Screen')}<ol style="margin: 0; padding-left: 20px; display: flex; flex-direction: column; gap: 10px; font-size: 15px; line-height: 1.45;"><li>Tap Share in Safari’s toolbar (the square with an arrow).</li><li>Scroll and tap <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open GritHouse from its new icon, and turn on a reminder there.</li></ol>${small('You stay signed in. Everything you’ve logged is there.')}`, 'A sheet (laptop never needs it). Text only, no screenshots: Safari’s toolbar moves between versions. Close returns to Reminders.'),
    slice('03', 'Too old', `${L.banner('phone', 'This iPhone needs iOS 16.4 or later for reminders.')}`, 'Older iOS can’t deliver web reminders at all, Home Screen or not: this note instead, no action.'),
    slice('04', 'Installed, not yet allowed', rules(['From the Home Screen app, the banner is gone and the next switch turned on asks for permission (P2-ReminderPermission 01–02).']), ''),
  ]),
};

// ---------- #139, #140, #143 notifications and rules ----------
const notif = (title, body, when = 'now') => `<div style="border: 1px solid ${c('rule')}; padding: 10px 12px; display: flex; gap: 10px; align-items: flex-start; background: ${c('surface')};"><span style="width: 32px; height: 32px; flex-shrink: 0; background: ${c('ink')}; color: ${c('inv')}; display: flex; align-items: center; justify-content: center;">${icon('home', 20, 2.5)}</span><div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px;"><div style="display: flex; justify-content: space-between; gap: 8px;"><span style="font-size: 12px; color: ${c('muted')};">GritHouse</span><span style="font-size: 12px; color: ${c('muted')};">${when}</span></div><span style="font-size: 14px; font-weight: 700;">${title}</span><span style="font-size: 14px; line-height: 1.35;">${body}</span></div></div>`;
const notifBoard = {
  file: 'P2-ReminderNotification.dc.html', title: 'The reminder itself, and when it comes', w: 1200, h: 780, row: 12,
  body: board('The reminder', 'Requests #139, #140 and #143. A reminder names the habit and the moment you chose for it. It never counts, compares or mentions a miss.', [
    slice('01', 'Habit', `${notif('Workout', 'After work, 6 pm.')}${notif('Stretch, 10 min', 'Due today.')}`, 'Title: the habit’s name. Body: its “when” cue with a full stop; no cue: “Due today.” Emoji as typed; long text is cut by the system. No action buttons.'),
    slice('02', 'Sunday review', `${notif('Your week is ready to review.', 'See how each habit did this week.')}`, 'Title and body as drawn. A tap opens Results on this week, which counts as the review.'),
    slice('03', 'Look', rules([
      '<b>Icon:</b> the app icon. <b>Badge</b> (Android status bar): the icon’s house mark (public/icon.svg: the outline house and its door) in white on transparent, 96×96, no background square.',
      '<b>Sound:</b> the system default, no vibration pattern of our own. On a locked screen the system’s own privacy setting decides what shows.',
      '<b>One at a time:</b> each habit’s reminder is tagged with the habit and the day, so a later one for it replaces the earlier rather than stacking.',
    ]), ''),
    slice('04', 'Tapping it', rules([
      'A habit reminder opens Today, scrolls its row into view and puts focus on its tick box (no other highlight). If GritHouse is already open, that tab comes forward and does the same.',
      'It shows even while a GritHouse tab is visible (owner, #156): one rule on every browser, and Safari requires every push to show.',
    ]), ''),
    slice('05', 'When it comes (owner, #143)', rules([
      'Once per habit per local day, at its time, only on a day it is due and not yet done. For “N times a week” habits: each day until the week’s target is met.',
      'A reminder more than 15 minutes late (a slow or missed sweep) is skipped for that day: never a burst after an outage.',
      'No second reminder, no snooze, no “later”. A tick after the reminder is just a tick.',
      'Time changed after it passed today: nothing today unless the new time is still ahead.',
    ]), ''),
    slice('06', 'Sunday review (#140)', rules([
      'Always Sunday, the device’s local Sunday: weeks run Monday to Sunday.',
      'The time is editable like a habit’s (the same time box), 19:00 by default. Off by default; no first-run prompt to turn it on.',
      'Skipped when that week was already reviewed (Results opened on it). The same device notes apply.',
      'It is the outside-the-app twin of Today’s Sunday banner: both stop once the week is reviewed.',
    ]), ''),
  ]),
};

// ---------- #141 editor ----------
const editorBoard = {
  file: 'P2-HabitEditorReminder.dc.html', title: 'Habit editor: reminder', w: 1200, h: 600, row: 12,
  body: board('Reminder in the habit editor', 'Request #141. The reminder sits right under “When will you do it?”, because that is the moment it belongs to. Both places edit the same two fields.', [
    slice('01', 'Off, on', `${L.toggle('Remind me', false, { desc: 'On its due days, at a time you pick.' })}${L.toggle('Remind me', true)}<div style="display: flex; flex-direction: column; gap: 6px;"><label style="font-size: 13px; font-weight: 600;">Time</label>${timeBtn('18:00', 'Workout').replace('aria-label="Reminder time for Workout"', '')}</div>`, 'A new habit starts with it off. On shows the Time field under it, 09:00 until changed. Saved with the habit on Save (unlike the Reminders screen, which saves at once). No error copy: a time is always set.'),
    slice('02', 'This device can’t show it', `${L.toggle('Remind me', true)}${small('This device can’t show reminders. Fix it in Reminders.')}`, 'Turning it on asks for permission as on Reminders. If this device can’t show them (any note from P2-ReminderPermission), this one line goes under the switch, with Reminders as a link; on iPhone outside the Home Screen app, the iPhone banner instead.'),
    slice('03', 'Archive, schedule', rules([
      'An archived habit’s editor shows the reminder as it was; it stays silent until unarchived.',
      'A schedule edit needs nothing here: the reminder follows the due days by itself, which the switch’s description already says.',
      'Laptop: the same fields in L1-HabitEditor’s form column, under the cue.',
    ]), ''),
  ]),
};

// ---------- #142 devices ----------
const devRow = (n, s, me = false, last = false) => `<div style="display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 8px 0; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`}">${icon(n.includes('Mac') ? 'laptop' : 'phone', 20, 2)}<div style="flex: 1; display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 15px; font-weight: 600;">${n}</span><span style="font-size: 12px; color: ${c('muted')};">${s}</span></div>${me ? '' : L.btnText('Remove')}</div>`;
const devBoard = {
  file: 'P2-ReminderDevices.dc.html', title: 'Reminders on several devices', w: 1200, h: 600, row: 12,
  body: board('Several devices', 'Request #142. Every device that allows notifications gets every reminder that is on. Each device has its own on/off; a list at the end shows which devices will ring.', [
    slice('01', 'Devices section', `${sectionHead('Devices that get reminders')}${devRow('iPhone · Safari', 'This device')}${devRow('Mac · Chrome', 'Last seen 2 days ago', false, true)}`, 'At the end of Reminders, listing the devices with a live subscription: the device label from M1, “This device” or “Last seen today”, “Last seen yesterday” or “Last seen N days ago”. Hidden when only this device is in it. When this device isn’t in it (off or blocked) the others are listed alone. A device with no label reads “A device”.'),
    slice('02', 'Remove', `${L.toast(`<span style="font-size: 14px; font-weight: 700;">Mac · Chrome won’t get reminders</span>`, { xp: null, undo: true })}`, 'Removes that device’s subscription at once, with Undo; that device shows the “Reminders on this device” switch off next time it opens. This device is turned off with its own switch instead.'),
    slice('03', 'Rules', rules([
      'Signing out on a device removes its subscription and its row.',
      'Two devices changing the same switch at once: the later change wins, as every setting.',
      'A device that drops off the push service leaves the list when the server removes its subscription.',
      'Sign-out stays instant and works offline (owner, #157): if the removal hasn’t synced, other devices list it a while longer, until it syncs or the server drops it on a failed push. No copy for it.',
    ]), ''),
  ]),
};

module.exports = [screen, moreM9, lapReminders, navBoard, rowStates, permBoard, iphoneBoard, notifBoard, editorBoard, devBoard];
