// Answers to design requests #31–#36 (M3). Row 10 of the Phase 1 page.
const L = require('./lib.js');
const { c, icon, LABEL, h1, p, small, sectionHead, SIDE_P1, lapHead, backLink } = L;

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
const toast2 = (title, line, undo = true) => L.toast(`<span style="font-size: 14px; font-weight: 700;">${title}</span><span class="num" style="font-size: 13px;">${line}</span>`, { xp: null, undo });
const rowsOf = (rows) => `<div style="display: flex; flex-direction: column;">${rows.map(([t, sub, right], i) => L.listRow(t, { sub, right, ic: 'sync', last: i === rows.length - 1 })).join('')}</div>`;

// ---------- #31, #32, #33 sync ----------
const syncEdge = {
  file: 'P1-SyncEdgeStates.dc.html', title: 'Sync: first sync, retrying, not sent, signed out', w: 1200, h: 1640, row: 10,
  body: `<div style="padding: 48px 56px; display: flex; flex-direction: column; gap: 32px;">
  ${wideHead('Sync edge states', 'Requests #31, #32, #33. Nothing here is lost, so nothing alarms: the pill keeps telling the truth in its quiet words, and the sheet explains. Ink only, no buttons except where the user can act.')}
  ${grid3([
    slice('01', 'First sync on a new device', L.syncPanel('sync', 'Syncing', 'Copying everything from your account to this device for the first time. You can use the app meanwhile.', [['Last synced', 'Not yet']]), 'Pill “Syncing”, straight after sign-in. A fact with nothing to say is left out: no “Sending 0 changes”. Never synced reads “Not yet”.'),
    slice('02', 'Server not answering, retrying', L.syncPanel('device', 'Saved on this phone', 'Everything is saved here. Your account isn’t answering right now, so GritHouse will try again on its own.', [['Waiting to sync', '3 changes'], ['Next try', 'In 2 min'], ['Last synced', 'Sat 5 Dec, 21:40']]), 'Pill stays “Saved on this phone”: true and calm. “Next try” follows the growing wait, relative (“In 30 s”, “In 2 min”).'),
    slice('03', 'Clock more than a day off', L.syncPanel('device', 'Saved on this phone', 'This phone’s clock is more than a day off, so your account can’t take its changes yet. Set the date and time to automatic in the phone’s settings. Everything is saved here meanwhile.', [['Waiting to sync', '3 changes'], ['Last synced', 'Sat 5 Dec, 21:40']]), 'Only once re-stamping has failed. Sync retries by itself after the clock is fixed.'),
    slice('04', 'Changes the server won’t take', L.syncPanel('cloud', 'Synced, except 2 changes', '2 changes couldn’t be sent to your account. They’re kept on this device and everything else is synced. This is almost always a fault on our side, and GritHouse tries them again after each update.', [['Not sent', '2 changes'], ['Last synced', 'Just now']]), 'Pill “Synced · 2 not sent”. No list and no retry: nothing the user does can fix it. When Feedback ships, add a Text link “Tell us” → P3-Feedback.'),
    slice('05', 'Offline, nothing waiting', L.syncPanel('cloudOff', 'Offline', 'This device is offline. Anything you log is saved here and syncs the next time it’s online.', [['Last synced', 'Sat 5 Dec, 21:40']]), 'Pill just “Offline” when nothing waits. Never synced and offline: “Last synced · Not yet”, body “Your account will copy here the next time this device is online.”'),
    slice('06', 'Signed out with changes waiting', `${L.banner('device', 'You were signed out. 3 changes are saved on this device and will sync after you sign in as <b>you@example.com</b>.')}${L.field('Email', 'you@example.com', { id: 'se-email', type: 'email' })}${L.btnPrimary('Email me a sign-in link', { ic: 'arrowR' })}`, 'On Sign in when the session ends with changes waiting. Information, not an error: role="status", device icon. The address is filled in.'),
    slice('07', 'Settings › Sync row', rowsOf([['Sync', 'Saved on this phone', '2 min ago'], ['Sync', 'Syncing', 'Not yet'], ['Sync', 'Synced · 2 not sent', 'Just now'], ['Sync', 'Offline · 3 waiting', 'Sat 5 Dec, 21:40']]), 'Sub-line = the pill’s words; right = Last synced. The row opens the sync sheet (laptop: the side panel). The app never names other devices.'),
    slice('', 'Rules', rules([
      'New pill wordings: “Syncing” (first sync too), “Synced · N not sent”, and “Offline” alone when nothing waits.',
      'No spinner, no blocking banner, no red, in every state.',
      'Every “phone” reads “device” off phones.',
      'Counts are changes. Times follow the Last synced rule.',
    ]), ''),
  ])}
</div>`,
};

// ---------- #34, #35 recently deleted ----------
const delRow = (n, s, r, last) => `<div style="display: flex; align-items: center; gap: 12px; padding: 12px 0; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`}"><div style="flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px;"><span style="font-size: 15px; font-weight: 600;">${n}</span><span class="num" style="font-size: 12px; color: ${c('muted')};">${s} · ${r}</span></div>${L.btnSecondary('Restore', { full: false, ic: 'restore', extra: 'min-height: 44px;' })}</div>`;
const deletedStates = {
  file: 'P1-DeletedStates.dc.html', title: 'Recently deleted: empty, restore, failures', w: 1200, h: 1360, row: 10,
  body: `<div style="padding: 48px 56px; display: flex; flex-direction: column; gap: 32px;">
  ${wideHead('Recently deleted states', 'Requests #34, #35, #38–#40. Delete is two deliberate steps (archive, then delete) and always restorable for 30 days. If the control that failed is still on screen, it is the retry; if it’s gone, the toast links to where the retry lives.')}
  ${grid3([
    slice('01', 'Nothing deleted', `<div style="display: flex; flex-direction: column; gap: 4px; padding: 14px 0; border-bottom: 1px solid ${c('rule')};"><span style="font-size: 16px; font-weight: 600;">Nothing deleted.</span><span style="font-size: 14px; color: ${c('muted')}; line-height: 1.4;">Deleted items stay here for 30 days, on every device, then they’re gone for good.</span></div>`, 'Replaces the intro line and the list. Plain text between rules, not dashed. The list reads from the device: no loading state.'),
    slice('02', 'Days left', `<div style="display: flex; flex-direction: column;">${delRow('Meditate, 5 min', 'Habit · deleted Thu 3 Dec', '27 days left')}${delRow('Run 5k', 'Habit · deleted Sun 8 Nov', '1 day left')}${delRow('Cold shower', 'Habit · deleted Sat 7 Nov', 'Last day', true)}</div>`, 'Counted down to the purge, so the number runs out when the row goes: “N days left” from 48 hours; “1 day left” from 24 to 48; “Last day” in the final 24 and after, until the row leaves. The purge is 30 days after the delete reached your account, so a delete made offline reads “30 days left” until it syncs. “deleted Thu 3 Dec” stays the day it was deleted.'),
    slice('03', 'Restored', `${toast2('Meditate, 5 min restored', 'Back on Today', false)}${toast2('Run 5k restored', 'Back in All habits, archived', false)}`, 'The row leaves the list; focus moves to the next Restore, or the heading if none is left. The habit returns exactly as it was, check-ins and schedule included. No Undo: deleting again is two taps away.'),
    slice('04', 'Settings › Recently deleted row', `<div style="display: flex; flex-direction: column;">${L.listRow('Recently deleted', { sub: 'Kept for 30 days', ic: 'restore', right: '2' })}${L.listRow('Recently deleted', { sub: 'Kept for 30 days', ic: 'restore', right: 'None', last: true })}</div>`, 'Sub-line never changes; the right value is the count, or “None”. The row always opens the screen.'),
    slice('05', 'Delete failed', `${L.banner('alert', 'This habit couldn’t be deleted on this device. Tap Delete habit to try again.')}<div style="display: flex; justify-content: center;">${L.btnText('Delete habit')}</div>`, 'In the archived habit’s editor, above “Delete habit”. Storage full: “This habit wasn’t deleted: this device is out of storage. Free up some space, then try again.”'),
    slice('06', 'Undo on the delete toast failed', `${L.toastError('Meditate, 5 min is still deleted', 'This device is out of storage. Free up some space, then restore it.', { action: 'Recently deleted', href: 'P1-Deleted.dc.html' })}${L.toastError('Meditate, 5 min is still deleted', 'That change wasn’t saved on this device.', { action: 'Recently deleted', href: 'P1-Deleted.dc.html' })}`, 'The editor has closed, so the one action goes to Recently deleted, on its own line under the text, right-aligned. Stays until closed.'),
    slice('07', 'Restore failed', L.toastError('Meditate, 5 min is still deleted', 'That change wasn’t saved on this device. Tap Restore to try again.'), 'Restore is still on screen, so it is the retry and the toast has no action. Storage full: “This device is out of storage. Free up some space, then tap Restore again.”'),
    slice('08', 'Restore on a habit that’s already gone', L.toastError('Meditate, 5 min can’t be restored', 'Its 30 days ran out, so it’s gone for good.'), 'When Restore finds the habit already purged (its 30 days ended on another device or the server). The row leaves the list; focus moves as after a restore: the next Restore, else the heading, and “Nothing deleted.” if the list is now empty. No action: nothing can bring it back. Stays until closed. Rows that run out unseen just drop out at the next sync, with no toast.'),
    slice('', 'Rules', rules([
      '“Delete habit” appears only in an archived habit’s editor (All habits › Archived). An active habit is archived first.',
      'Delete toast: “&lt;Habit&gt; deleted” / “Restore it from Recently deleted within 30 days” + Undo.',
      'Deletions from other devices appear after sync, counting down to the same purge.',
      'Goals join this list when they ship (meta “Goal · deleted …”); until then it holds habits only. The footnote then reads “Restoring brings back its check-ins, schedule and goal links too.”',
    ]), ''),
  ])}
</div>`,
};

// ---------- #36 reflow at 200% text, laptop Settings and Recently deleted ----------
const grid2 = (cells) => `<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 40px; align-items: start;">${cells.join('')}</div>`;
const frame = (inner) => `<div style="display: flex; flex-direction: column; gap: 6px;"><span class="num" style="font-size: 12px; color: ${c('muted')};">320 px wide · 200% text</span><div style="width: 320px; box-sizing: border-box; border: 1px dashed ${c('muted')}; padding: 0 20px 16px; display: flex; flex-direction: column; gap: 16px;">${inner}</div></div>`;
const bigBar = (left, ic, pill, back = false) => `<div style="display: flex; flex-direction: column; border-bottom: 2px solid ${c('ink')};">
  <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 52px;"><div style="display: flex; align-items: center; gap: 2px; min-width: 0;">${back ? `<a href="#" aria-label="Back" style="width: 44px; height: 44px; margin-left: -12px; display: flex; align-items: center; justify-content: center; color: ${c('ink')};">${icon('chevL', 24, 2)}</a>` : ''}<span style="${LABEL} font-size: 22px;">${left}</span></div>${L.helpBtnSimple()}</div>
  <button class="num" style="min-height: 44px; display: flex; align-items: flex-start; gap: 8px; border: 0; background: transparent; padding: 6px 0 10px; color: ${c('muted')}; font-size: 24px; line-height: 1.25; text-align: left;">${icon(ic, 14, 2, 'margin-top: 8px;')}<span>${pill}</span></button>
</div>`;
const bigAction = (t, href) => href
  ? `<a href="${href}" style="min-height: 44px; display: flex; align-items: center; padding: 0 10px; font-size: 28px; font-weight: 700; color: ${c('inv')}; text-underline-offset: 3px;">${t}</a>`
  : `<button style="min-height: 44px; min-width: 56px; border: 0; background: transparent; color: ${c('inv')}; font-size: 28px; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; padding: 0 10px;">${t}</button>`;
const bigToast = ({ title, line, action, alert = false }) => `<div role="${alert ? 'alert' : 'status'}" style="margin: 0 -8px; background: ${c('ink')}; color: ${c('inv')}; padding: 10px 4px 4px 14px; display: flex; flex-direction: column; gap: 4px;">
  <div style="display: flex; align-items: flex-start; gap: 10px;">${alert ? icon('alert', 18, 2, 'margin-top: 9px;') : ''}<span style="flex-grow: 1; min-width: 0; font-size: 28px; font-weight: 700; line-height: 1.2; ${alert ? '' : 'padding-right: 10px;'}">${title}</span>${alert ? `<button aria-label="Close" style="width: 44px; height: 44px; border: 0; background: transparent; color: ${c('inv')}; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">${icon('x', 18, 2)}</button>` : ''}</div>
  <span class="num" style="font-size: 26px; line-height: 1.3; padding-right: 10px;">${line}</span>
  <div style="display: flex; justify-content: flex-end; align-items: center; gap: 12px;">${action}</div>
</div>`;
const bigDelRow = (n, meta, last) => `<div style="display: flex; flex-direction: column; align-items: flex-start; gap: 10px; padding: 14px 0; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`}"><div style="display: flex; flex-direction: column; gap: 4px;"><span style="font-size: 30px; font-weight: 600; line-height: 1.2;">${n}</span><span class="num" style="font-size: 24px; color: ${c('muted')}; line-height: 1.3;">${meta}</span></div><button style="min-height: 48px; box-sizing: border-box; background: transparent; color: ${c('ink')}; border: 2px solid ${c('ink')}; display: flex; align-items: center; gap: 8px; padding: 4px 16px; font-size: 30px; font-weight: 600;">${icon('restore', 18, 2)}Restore</button></div>`;

const bigListRow = (ic, t, sub, last) => `<a href="#" style="display: flex; align-items: center; gap: 12px; min-height: 52px; padding: 12px 0; text-decoration: none; color: ${c('ink')}; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`}">${icon(ic, 20, 2, 'flex: none; align-self: flex-start; margin-top: 9px;')}<span style="flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px;"><span style="font-size: 30px; font-weight: 600; line-height: 1.2;">${t}</span><span class="num" style="font-size: 26px; color: ${c('muted')}; line-height: 1.3;">${sub}</span></span>${icon('chevR', 18, 2, 'flex: none;')}</a>`;
const reflow = {
  file: 'P1-ReflowStates.dc.html', title: 'Reflow at 200% text: top bar, toasts, rows', w: 1200, h: 1780, row: 10,
  body: `<div style="padding: 48px 56px; display: flex; flex-direction: column; gap: 32px;">
  ${wideHead('Reflow at 200% text', 'Requests #36–#38, #77. One rule for every line that pairs text with a control: while it has room, one line; when it doesn’t, the control moves under the text. Never clipped, never an ellipsis, never a word split.')}
  ${grid2([
    slice('01', 'Top bar', `${frame(bigBar('GritHouse', 'cloud', 'Synced · 2 not sent'))}${frame(bigBar('Settings', 'cloudOff', 'Offline · 2 waiting', true))}`, 'Back, label and Help keep the first line. The pill takes a line of its own underneath, left-aligned and 44px tall, and the 2px rule moves under it: the bar grows. A pill too long even for its own line wraps between words, icon on the first line.'),
    slice('02', 'Toasts', `${frame(`${bigToast({ title: 'Meditate, 5 min deleted', line: 'Restore it from Recently deleted within 30 days', action: bigAction('Undo') })}${bigToast({ title: 'Meditate, 5 min is still deleted', line: 'That change wasn’t saved on this device.', action: bigAction('Recently deleted', 'P1-Deleted.dc.html'), alert: true })}`)}`, 'The text takes the full width; Undo or the action link drops to a line under it, right-aligned. The close button stays top-right beside the title, and the line under the title takes the full width. When the game ships, the XP chip sits before Undo on that line. The toast grows upwards from its position above the nav.'),
    slice('03', 'Recently deleted rows', frame(`<div style="display: flex; flex-direction: column;">${bigDelRow('Meditate, 5 min', 'Habit · deleted Thu 3 Dec · 27 days left')}${bigDelRow('Run 5k', 'Habit · deleted Sun 8 Nov · Last day', true)}</div>`), 'Name and meta take the full width; Restore sits under them, left-aligned, at its content width. The meta line wraps at its spaces. The same stacking applies to any row with a button.'),
    slice('04', 'Settings rows with a value', frame(`<div style="display: flex; flex-direction: column;">${bigListRow('sync', 'Sync', 'Synced · 2 min ago')}${bigListRow('restore', 'Recently deleted', 'Kept for 30 days · None', true)}</div>`), 'Request #77. The trailing value leaves the right and joins the end of the subline after “ · ” (with no subline it becomes the subline). The title gets the whole width and wraps only between words. The chevron stays at the right, centred, 18px. Below 15.5em, like every row with a button.'),
    slice('', 'Rules', rules([
      '<b>The reflow rule.</b> A line of text plus a trailing control moves the control under the text when its content box gets too narrow: the top bar below 18em, toasts, banners with an action, rows with a button and list rows with a trailing value below 15.5em. A not-saved toast’s action link is always on its own line; only Undo sits beside text.',
      'Use an em-based container query on the line itself, like the day toggles (21em), so it follows text size, not the screen.',
      'At 100% text on a 390px phone, and on every laptop, all of these stay on one line. At 320px with 100% text the top bar takes two lines; toasts, banners and rows stay on one.',
      'Only text grows. Icons, borders and the 44px targets keep their px size.',
      'Nothing is clipped, truncated or shortened: “Undo” stays “Undo”, “Meditate” stays whole. Words never break inside (no <code>word-break</code>, no hyphenation).',
    ]), ''),
  ])}
</div>`,
};

const lapPage = (active, head, inner) => `<div style="display: flex; flex-wrap: wrap; flex-grow: 1; align-items: stretch;">
  ${L.sidebar(active, SIDE_P1)}
  <main style="flex: 999 1 560px; min-width: 0; padding: 32px 40px; display: flex; flex-direction: column; gap: 24px;">
    ${head}
    <div style="max-width: 720px; display: flex; flex-direction: column; gap: 28px;">${inner}</div>
  </main>
</div>`;

const lapSettings = {
  file: 'L1-Settings.dc.html', title: 'Settings · laptop', w: 1280, h: 900, row: 10, expand: true,
  body: lapPage('Settings', lapHead('', 'Settings'), `
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Game')}
      ${L.toggle('Game layer', true, { desc: 'XP and levels as feedback on progress. Goal progress shows either way.' })}
      ${L.toggle('Celebrations', true, { desc: 'Tick and level-up animations. Off automatically when your device asks for reduced motion.' })}
    </div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Your data')}
      ${L.listRow('Sync', { sub: 'Synced', right: '2 min ago', ic: 'sync', href: 'P1-SyncStates.dc.html' })}
      <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 12px 0; border-bottom: 1px solid ${c('rule')};"><span style="flex-grow: 1; display: flex; align-items: center; gap: 12px; font-size: 15px; font-weight: 600;">${icon('download', 20, 2)}Export everything</span><div style="display: flex; gap: 8px;">${L.btnSecondary('JSON', { full: false, extra: 'min-height: 44px;' })}${L.btnSecondary('CSV', { full: false, extra: 'min-height: 44px;' })}</div></div>
      ${L.listRow('Recently deleted', { sub: 'Kept for 30 days', ic: 'restore', right: '2', href: 'L1-Deleted.dc.html' })}
      ${L.listRow('Week starts on', { ic: 'calendar', right: 'Monday', last: true })}
    </div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Account')}
      ${L.listRow('you@example.com', { sub: 'Signed in with email link', ic: 'mail', chevron: false })}
      ${L.listRow('Sign out', { ic: 'arrowR', chevron: false, last: true })}
    </div>
    <div style="display: flex; gap: 10px; align-items: flex-start;">${icon('shield', 16, 2, 'margin-top: 2px;')}${small('No ads, no trackers, data never sold. GritHouse 0.6 · Phase 1')}</div>
  `),
};

const lapDeleted = {
  file: 'L1-Deleted.dc.html', title: 'Recently deleted · laptop', w: 1280, h: 800, row: 10, expand: true,
  body: lapPage('Settings', lapHead(backLink('Settings', 'L1-Settings.dc.html'), 'Recently deleted'), `
    ${p('Deleted items stay here for 30 days, on every device, then they’re gone for good.', 'font-size: 14px;')}
    <div style="display: flex; flex-direction: column;">${delRow('Meditate, 5 min', 'Habit · deleted Thu 3 Dec', '27 days left')}${delRow('Run 5k', 'Habit · deleted Sun 8 Nov', '1 day left', true)}</div>
    ${small('Restoring brings back its check-ins and schedule too.')}
  `),
};

module.exports = [syncEdge, deletedStates, reflow, lapSettings, lapDeleted];
