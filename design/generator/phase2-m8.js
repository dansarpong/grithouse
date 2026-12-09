// Answers to design requests #118–#129 (M8 journal). Rows 8 to 10 of the Phase 2 page.
const L = require('./lib.js');
const { c, icon, label, LABEL, h1, h2, p, small, sectionHead, phone } = L;

const NAV_M8 = L.NAV_P2;
const SIDE_M8 = [['Today', 'home', 'L2-Today.dc.html'], ['Goals', 'flag', 'L1-Goals.dc.html'], ['Tasks', 'list', 'L2-Tasks.dc.html'], ['Journal', 'pen', 'L2-Journal.dc.html']];
const SIDE_M8_LOW = [['Results', 'chart', 'L1-Results.dc.html'], ['Settings', 'gear', 'L1-Settings.dc.html']];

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
const toast2 = (t, line, { xp = null, undo = true } = {}) => L.toast(`<span style="font-size: 14px; font-weight: 700;">${t}</span>${line ? `<span class="num" style="font-size: 13px;">${line}</span>` : ''}`, { xp, undo });
const errLine = (msg, id) => `<span ${id ? `id="${id}"` : ''} style="display: flex; gap: 6px; align-items: flex-start; font-size: 13px; font-weight: 600; line-height: 1.35;">${icon('alert', 16, 2, 'margin-top: 1px;')}${msg}</span>`;
const busy = (t) => `<button aria-busy="true" style="min-height: 52px; width: 100%; background: ${c('ink')}; color: ${c('inv')}; border: 2px solid ${c('ink')}; font-size: 15px; font-weight: 700;">${t}</button>`;
const lockLine = `<div style="display: flex; align-items: center; gap: 8px; font-size: 12px; color: ${c('muted')};">${icon('lock', 14, 2)}Encrypted on this device before it syncs</div>`;
const iconBtn = (ic, aria, filled = false) => `<button aria-label="${aria}" style="width: 44px; height: 44px; border: 2px solid ${c('ink')}; background: ${filled ? c('ink') : 'transparent'}; color: ${filled ? c('inv') : c('ink')}; display: flex; align-items: center; justify-content: center; padding: 0;">${icon(ic, 20, 2)}</button>`;
const journalHead = (size = 48) => `<div style="display: flex; justify-content: space-between; align-items: flex-end; gap: 12px;">${h1('Journal', size)}<div style="display: flex; gap: 8px;">${iconBtn('lock', 'Lock journal')}${iconBtn('pen', 'New entry')}</div></div>`;

// Passphrase field with its own Show button (aria-pressed), used by every passphrase form.
const pass = (lbl, { id, value = '', err = '', hint = '', shown = false, ro = false } = {}) => `<div style="display: flex; flex-direction: column; gap: 6px;">
  <label for="${id}" style="font-size: 13px; font-weight: 600;">${lbl}</label>
  <div style="display: flex; align-items: stretch; border: ${err ? 3 : 2}px solid ${c('ink')}; background: ${c('surface')}; min-height: 48px; box-sizing: border-box;">
    <input id="${id}" type="${shown ? 'text' : 'password'}" autocomplete="${id.includes('cur') || id.includes('un') ? 'current-password' : 'new-password'}" value="${value}" ${ro ? 'readonly' : ''} ${err ? `aria-invalid="true" aria-describedby="${id}-err"` : ''} style="flex: 1; min-width: 0; border: 0; background: transparent; color: ${c('ink')}; padding: 0 12px; font-size: 16px; border-radius: 0;">
    <button aria-pressed="${shown}" aria-label="Show passphrase" style="min-width: 64px; border: 0; border-left: 1px solid ${c('rule')}; background: transparent; color: ${c('ink')}; font-size: 14px; font-weight: 700;">${shown ? 'Hide' : 'Show'}</button>
  </div>
  ${err ? errLine(err, `${id}-err`) : hint ? `<span style="font-size: 12px; color: ${c('muted')}; line-height: 1.35;">${hint}</span>` : ''}
</div>`;
const warnBox = `<div style="border: 2px solid ${c('ink')}; padding: 12px 14px; display: flex; gap: 10px; align-items: flex-start;">${icon('lock', 18, 2, 'margin-top: 1px;')}<span style="font-size: 14px; line-height: 1.45;"><b>If you forget it, your journal is lost.</b> We can’t reset it. Your habits, goals and mood are not affected.</span></div>`;
const ack = (err = '') => `<div style="display: flex; flex-direction: column; gap: 4px;"><label style="display: flex; gap: 12px; align-items: center; min-height: 44px;"><input type="checkbox" ${err ? 'aria-invalid="true" aria-describedby="ack-err"' : ''} style="width: 24px; height: 24px; margin: 0; accent-color: ${c('ink')};"><span style="font-size: 14px;">I understand a lost passphrase means a lost journal</span></label>${err ? errLine(err, 'ack-err') : ''}</div>`;
const confirmField = (err = '', value = '') => `<div style="display: flex; flex-direction: column; gap: 6px;"><label for="del-c" style="font-size: 13px; font-weight: 600;">Type “delete” to confirm</label><input id="del-c" value="${value}" autocomplete="off" ${err ? 'aria-invalid="true" aria-describedby="del-c-err"' : ''} style="min-height: 48px; box-sizing: border-box; border: ${err ? 3 : 2}px solid ${c('ink')}; background: ${c('surface')}; color: ${c('ink')}; padding: 0 12px; font-size: 16px; border-radius: 0;">${err ? errLine(err, 'del-c-err') : ''}</div>`;

// ---------- #118 the unlock screen (phone) ----------
const unlockBody = (lead = 'Your journal is locked.', line = '12 entries are waiting. Enter your passphrase to read and write.', extra = '', field = pass('Passphrase', { id: 'un-p' }), btn = L.btnPrimary('Unlock', { ic: null })) => `
  <div style="display: flex; flex-direction: column; gap: 10px;">${h2(lead)}${p(line)}</div>
  ${extra}
  ${field}
  ${btn}
  <div>${L.btnText('Forgot your passphrase?', { href: 'P2-JournalUnlockStates.dc.html' })}</div>`;
const unlockScreen = {
  file: 'P2-JournalUnlock.dc.html', title: 'Journal · locked', w: 390, h: 844, row: 8,
  body: phone(`
    ${L.topBar('GritHouse')}
    ${h1('Journal', 48)}
    ${lockLine}
    ${unlockBody()}
  `, { nav: 'Journal', navItems: NAV_M8 }),
};

// ---------- #118, #119 unlock states ----------
const unlockStates = {
  file: 'P2-JournalUnlockStates.dc.html', title: 'Journal: unlock, lock, new device, forgot', w: 1200, h: 2280, row: 8,
  body: board('Unlocking the journal', 'Requests #118–#119. The key lives only in memory, so the journal opens locked. Unlock takes one field and one tap; nothing about an entry, not even its date, shows until it is unlocked.', [
    slice('01', 'Locked (P2-JournalUnlock)', unlockBody(), 'In place of the list, on the Journal tab: H1, the lock line, then this. The count is the only thing shown (“1 entry is waiting”; none: “Enter your passphrase to write in it.”). Focus goes to the field; a password manager can fill it (autocomplete current-password). Enter submits.'),
    slice('02', 'Unlocking', unlockBody(undefined, undefined, '', pass('Passphrase', { id: 'un-b', value: '••••••••••••', ro: true }), busy('Unlocking…')), 'The key takes about a second to derive. “Unlocking…” with aria-busy from the tap (no 300 ms wait: the tap asked for it); the field goes read-only and a second tap does nothing. The button stays busy until the newest 20 entries are readable, then the list shows at once.'),
    slice('03', 'Wrong passphrase', unlockBody(undefined, undefined, '', pass('Passphrase', { id: 'un-w', value: '••••••••', err: 'That isn’t the passphrase. Check it and try again.' })), 'The field keeps what was typed, selected, with focus back on it, so a typo is one fix away. No lockout and no growing delay: the slow key derivation already limits guessing, and a wait would only punish the owner.'),
    slice('04', 'How long it stays unlocked', rules([
      '<b>Until GritHouse closes or reloads,</b> or it has been hidden for 15 minutes (tab in the background, phone locked). Then the key is dropped and the next visit shows 01.',
      '<b>Lock now:</b> the lock button beside New entry in the Journal header (aria-label “Lock journal”). No confirmation: nothing is lost. It saves an open entry first, then shows 01. No toast; the screen change says it.',
      '<b>Locking with an entry open</b> (any of the above): the entry saves first, then the unlock screen shows in its place; unlocking returns to the entry.',
    ]), ''),
    slice('05', 'A link to an entry while locked', unlockBody('This entry is locked.', 'Enter your passphrase to read it.'), 'An entry, its conflict review or a reload of either opens this under the top bar “Journal” (with Back), never a not-found screen. Unlocking goes on to the page that was asked for. Page title “Journal · GritHouse”: an entry’s title never reaches the tab or history.'),
    slice('06', 'A new device (#119)', unlockBody('Unlock your journal on this device', 'It’s encrypted with your passphrase. Enter it once here to read and write.'), 'The account has a key check and this device has never unlocked it. The same screen with this heading and line, plus the count when entries have arrived (“12 entries are here.”). The account has a key and no entries: the line alone.'),
    slice('07', 'Before it has arrived (#119)', `${h2('Getting your journal from your account…')}${p('This is the first sync on this device. It takes a moment.')}${sub('Offline, nothing arrived yet')}${h2('Your journal will appear when this device is online.')}`, 'The key check comes with settings, the entries after it. Until the key check is stored: as Today on a first sync (P1-LoadingStates 04). Once it is stored, 06 shows and unlocking works offline; entries that arrive later are read as they land.'),
    slice('08', 'Passphrase changed elsewhere (#119)', `${L.banner('key', 'Your passphrase was changed on another device. Enter the new one.')}${unlockBody('Your journal is locked.', '12 entries are waiting. Enter your passphrase to read and write.', '', pass('Passphrase', { id: 'un-c' }))}`, 'When a pull brings a new key check, the journal locks at once (an open entry saves first, with the key it was opened with) and 01 shows with this banner above it. After unlocking, anything this device saved with the old key is re-encrypted with the new one before it syncs. The old passphrase now gets 03.'),
    slice('09', 'Forgot your passphrase?', `${h2('Start the journal again?')}${p('Nobody can open your journal without the passphrase, including us. Starting again deletes all 12 entries on every device, then asks for a new passphrase.')}${p('Your habits, goals, tasks and mood stay as they are.', 'font-size: 14px;')}${confirmField()}${L.btnPrimary('Delete 12 entries', { ic: null })}${L.btnSecondary('Cancel')}`, 'From “Forgot your passphrase?” (a screen, top bar “Journal” with Back). Delete stays tappable; anything but “delete” (any case, spaces trimmed) gives “Type delete to confirm.” under the field. The entries go for good: they are not listed in Recently deleted, since nobody could read them there. Then P2-JournalLock. With no entries: “Nobody can open your journal without the passphrase, including us. You have no entries, so nothing is lost: set a new passphrase.”, no field, Primary “Set a new passphrase” (straight to P2-JournalLock), Cancel.'),
    slice('10', 'Starting again: busy, failed', `${busy('Deleting…')}${L.banner('alert', 'Your journal wasn’t deleted: this device is out of storage. Free up some space, then tap Delete again.')}${L.banner('alert', 'Your journal couldn’t be deleted on this device. Tap Delete to try again.')}`, 'Busy as 02. A failure leaves everything as it was, with the banner above the Primary (role="alert"). Offline it works (the deletes sync later); a device that still holds the old key locks with 08’s banner once the new key check reaches it.'),
  ]),
};

// ---------- #120 set a passphrase ----------
const lockStates = {
  file: 'P2-JournalLockStates.dc.html', title: 'Set a journal passphrase: every state', w: 1200, h: 1200, row: 8,
  body: board('Setting the passphrase', 'Request #120. One form, checked on Turn on journal, never while typing. Errors sit under their field; the first one gets focus. The passphrase and the key never leave the device; only the key check syncs.', [
    slice('01', 'Too short', `${pass('Passphrase', { id: 'jp-s', value: 'reading', err: 'Use at least 8 characters. Four or more words is easiest to remember.' })}${pass('Type it again', { id: 'jp-s2', value: 'reading' })}`, 'At least 8 characters (code points), no other rule: no forced digits or symbols. Up to 256. Checked on submit, then again as it changes once an error shows.'),
    slice('02', 'Not the same', `${pass('Passphrase', { id: 'jp-m', value: 'rain on the tin roof' })}${pass('Type it again', { id: 'jp-m2', value: 'rain on a tin roof', err: 'The two don’t match. Type it again.' })}`, 'On submit only, on the second field; both keep what was typed. When the first is too short, only its error shows.'),
    slice('03', 'Show', `${pass('Passphrase', { id: 'jp-v', value: 'rain on the tin roof', shown: true })}`, 'Every passphrase field has its own Show / Hide (aria-pressed, label “Show passphrase”). It resets to hidden after a submit. The same field is used on unlock and on change passphrase.'),
    slice('04', 'Not ticked', `${warnBox}${ack('Tick this to turn on the journal.')}${L.btnPrimary('Turn on journal', { ic: null })}`, 'Turn on journal is never disabled: with the box unticked it shows this under the box and moves focus to it.'),
    slice('05', 'Turning on', `${busy('Turning on…')}`, 'aria-busy from the tap; fields read-only; a second tap does nothing. About a second (the key is derived and the key check written).'),
    slice('06', 'Needs a connection once', `${L.banner('cloudOff', 'Turning on the journal needs a connection once, to check it isn’t already on for your account. Your passphrase isn’t sent.')}${L.btnPrimary('Turn on journal', { ic: null })}`, 'Offline, the form can be filled in; Turn on journal shows this above the Primary (role="status"), and it works when tapped again online. Once on, everything works offline. If the account already has a key, this form never shows: P2-JournalUnlockStates 06 does.'),
    slice('07', 'Failed', `${L.banner('alert', 'The journal wasn’t turned on: this device is out of storage. Free up some space, then tap Turn on journal again.')}${L.banner('alert', 'The journal couldn’t be turned on on this device. Tap Turn on journal to try again.')}`, 'Above the Primary, role="alert"; every field keeps its text. A browser that can’t encrypt never reaches this form (P2-JournalFailures 02).'),
    slice('08', 'Turned on', `${toast2('Journal is on', 'Only you can read it', { undo: false })}${h2('Nothing written yet.')}`, 'Lands on the empty journal (P2-JournalListStates 01), focus on its H1, with this toast. No Undo: turning it off is in Settings (P2-JournalSettings).'),
    slice('09', 'Laptop, large text', rules([
      '<b>Laptop:</b> the sidebar with Journal current; the form in the main column, left-aligned, at most 480px wide, the Primary at the end of the form (not pinned). L2-JournalStates 01.',
      '<b>Large text and 320px:</b> one column; the warning box and the checkbox label wrap; Show stays inside the field and keeps 44px; the Primary follows the form and scrolls with it.',
    ]), ''),
  ]),
};

// ---------- #125 settings: change, turn off, export ----------
const settingsScreen = {
  file: 'P2-JournalSettings.dc.html', title: 'Settings › Journal', w: 390, h: 844, row: 8,
  body: phone(`
    ${L.topBar('Settings', { back: 'P1-Settings.dc.html' })}
    ${h1('Journal', 44)}
    ${lockLine}
    <div style="display: flex; flex-direction: column;">
      ${L.listRow('Change passphrase', { ic: 'key', href: 'P2-JournalSettingsStates.dc.html' })}
      ${L.listRow('Turn off journal', { ic: 'trash', href: 'P2-JournalSettingsStates.dc.html', last: true })}
    </div>
    ${small('It locks when GritHouse closes, or after 15 minutes in the background.')}
  `, { nav: 'More', navItems: NAV_M8 }),
};
const settingsStates = {
  file: 'P2-JournalSettingsStates.dc.html', title: 'Change passphrase, turn off, export', w: 1200, h: 1640, row: 8,
  body: board('Journal settings', 'Request #125. Journal settings live in Settings (More › Settings › Journal), where account-wide things already are. The Journal screen keeps only Lock.', [
    slice('01', 'Change passphrase', `${pass('Current passphrase', { id: 'cp-cur' })}${pass('New passphrase', { id: 'cp-n', hint: 'At least 8 characters.' })}${pass('Type it again', { id: 'cp-n2' })}${warnBox}${L.btnPrimary('Change passphrase', { ic: null })}`, 'A screen (top bar “Journal” with Back). Errors as P2-JournalLockStates 01–02; a wrong current one: “That isn’t the passphrase. Check it and try again.” No checkbox: it was ticked when the journal was turned on. Offline: P2-JournalLockStates 06 with “Changing the passphrase needs a connection.”'),
    slice('02', 'Re-encrypting', `${busy('Re-encrypting 124 of 380…')}${small('Keep GritHouse open. Your entries stay readable while this runs.')}`, 'Every entry is encrypted again on this device. The count moves as they are written (text, not a bar). Back and the nav stay usable; the screen keeps the count if revisited. Under 50 entries it reads “Changing…”.'),
    slice('03', 'Interrupted', `${L.banner('key', 'Finishing your passphrase change: 124 of 380 done.', { action: 'Finish' })}`, 'If GritHouse closes midway, each entry knows which key it was written with, so both keep working. The next unlock (with either passphrase) shows this on the Journal list; Finish carries on (02). Other devices lock and ask for the new passphrase (P2-JournalUnlockStates 08) only once it is finished.'),
    slice('04', 'Changed', `${toast2('Passphrase changed', 'Your other devices will ask for the new one', { undo: false })}${L.banner('alert', 'The passphrase wasn’t changed: this device is out of storage. Free up some space, then tap Change passphrase again.')}${L.banner('alert', 'The passphrase couldn’t be changed on this device. Tap Change passphrase to try again.')}`, 'Then back to Settings › Journal with the toast. A failure before any entry was re-encrypted leaves the old passphrase in force with the banner (out of storage, or the second for any other refusal); after that, 03.'),
    slice('05', 'Turn off journal', `${h2('Turn off the journal?')}${p('This deletes all 12 entries on every device, and the passphrase with them. They can’t be brought back.')}${p('Export your data first if you want a copy you can read.', 'font-size: 14px;')}${confirmField()}${L.btnPrimary('Delete 12 entries', { ic: null })}${L.btnSecondary('Cancel')}`, 'A screen, as P2-JournalUnlockStates 09 and with its errors, busy and failures. Needs the journal unlocked (the locked screen first) so the export can include it. Then Journal shows P2-JournalLock again, with the toast “Journal is off” / “Its entries are deleted”. With no entries: “This deletes the passphrase.” and Primary “Turn off journal”.'),
    slice('06', 'Export (M6)', `${sub('Unlocked')}${small('Includes your journal as plain text. Keep the file somewhere safe.')}${sub('Locked')}${small('Your journal is locked, so it’s left out. Unlock it to include it.')}`, 'Under the Export buttons in Settings (P1-Export). Unlocked: entries as readable text (date, title, body, tags) in journal_entry; never ciphertext, which no one could use. Locked: left out, with the line. No journal: no line.'),
    slice('07', 'Settings rows', `${L.listRow('Journal', { ic: 'pen', right: 'On', href: 'P2-JournalSettings.dc.html', last: true })}`, 'In Settings, a “Journal” section after Your data, with this row (value “On” or “Off”). Off opens P2-JournalLock. Locked opens the unlock screen first. Below 15.5em the value joins the subline, as every row.'),
    slice('08', 'Laptop', rules(['Each of these screens is a form in the main column (480px), the sidebar showing Settings current; the toasts follow L1-Toasts.']), ''),
  ]),
};

// ---------- #121 list ----------
const row = (d, t, b, m, { conflict = false, bad = false, last = false } = {}) => `<a href="P2-JournalEntry.dc.html" style="display: flex; flex-direction: column; gap: 6px; padding: 14px 0; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`} text-decoration: none; color: ${c('ink')};"><span class="num" style="${LABEL} color: ${c('muted')};">${d}</span><span dir="auto" style="font-size: 17px; font-weight: 700; ${bad ? `color: ${c('muted')};` : ''} display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">${t}</span>${b ? `<span dir="auto" style="font-size: 14px; line-height: 1.45; color: ${c('ink2')}; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">${b}</span>` : ''}${conflict ? `<span style="display: flex; gap: 6px; align-items: center; font-size: 12px; font-weight: 700;">${icon('repeat', 14, 2)}Edited on two devices</span>` : ''}${m ? `<span style="font-size: 12px; color: ${c('muted')};">${m}</span>` : ''}</a>`;
const tagChip = (t, on = false) => `<button aria-pressed="${on}" style="min-height: 36px; padding: 0 12px; border: 1px solid ${c('ink')}; background: ${on ? c('ink') : 'transparent'}; color: ${on ? c('inv') : c('ink')}; font-size: 13px; font-weight: 600;">${t}</button>`;
const listStates = {
  file: 'P2-JournalListStates.dc.html', title: 'Journal list: every state', w: 1200, h: 1500, row: 9,
  body: board('The journal list', 'Request #121. Newest first, grouped by month. A row shows only what was decrypted on this device; nothing waits row by row.', [
    slice('01', 'Empty', `${journalHead(40)}${lockLine}${h2('Nothing written yet.')}${p('Write about today, the week, or nothing in particular. Only you can read it.')}${L.btnPrimary('Write the first entry', { ic: 'pen' })}`, 'After turning it on, and whenever every entry is deleted. The Primary and the header’s New entry both open a new entry. No tag filters.'),
    slice('02', 'Order and months', `${sectionHead('December 2026')}${row('Sun 6 Dec', 'Sunday notes', 'Good week for code. Reading slipped midweek…', 'work · Mood 4')}${row('Sun 6 Dec', 'Called Ama', 'Long call, mostly about the move.', 'people · Mood 4', { last: true })}${sectionHead('November 2026')}${row('Mon 30 Nov', 'New week', 'Three things: the sync tests, two workouts…', 'Mood 3', { last: true })}`, 'By the entry’s date, newest first; two on one day by when each was started, newest first. A month heading starts each month (“December 2026”, the year always). Mood is the day’s, so two entries of one day both show it: each row reads on its own, and a tag filter may part them.'),
    slice('03', 'Untitled, long, short, RTL', `${row('Tue 8 Dec', 'Slept badly again.', 'Third night. Coffee after four is the likely cause; trying none tomorrow.', '')}${row('Mon 7 Dec', 'A title that goes on for quite a while because it was really the first sentence of the entry and never got shortened', 'Ok.', '')}${row('Sat 5 Dec', 'يوم طويل في العمل', 'لكنه كان جيدا 🙂', '', { last: true })}`, 'No title: the body’s first line becomes the row’s title and the next lines its excerpt. No body: the title alone. Titles clamp at 2 lines, excerpts at 2; a short excerpt is just short. Each text sets its own direction (dir="auto"); emoji as typed.'),
    slice('04', 'Tag filters', `<div style="display: flex; flex-wrap: wrap; gap: 6px;">${['All', 'work', 'health', 'ideas', 'people', 'family', 'sleep', 'money'].map((t, i) => tagChip(t, i === 0)).join('')}${tagChip('More tags · 4')}</div>`, 'They wrap, never scroll sideways. “All” then the 7 most used tags, then “More tags · N”, which opens a sheet (laptop: panel) listing every tag A–Z; picking one filters and shows it as the selected chip. One tag at a time. Tags of deleted entries don’t count. At 200% and 320px the chips wrap to more rows.'),
    slice('05', 'A filter with nothing left', `<div style="display: flex; flex-wrap: wrap; gap: 6px;">${tagChip('All')}${tagChip('work', true)}</div>${p('No entries tagged “work”.')}${L.btnText('Show all entries')}`, 'Only when the last entry with that tag goes while the filter is on (deleted, or the tag removed). Show all clears the filter. The tag leaves the filter row when the filter is cleared.'),
    slice('06', 'Can’t be read', `${row('Wed 2 Dec', 'This entry can’t be read', 'It was saved with a different passphrase, or it’s damaged.', '', { bad: true, last: true })}`, 'In its place by date; the title muted. Tapping opens the entry page with the same two lines and only Delete (with its Undo toast). Usually a device that wrote it with an old key hasn’t finished re-encrypting (P2-JournalSettingsStates 03); that row reads normally once it has.'),
    slice('07', 'Edited on two devices', `${row('Sun 6 Dec', 'Sunday notes', 'Good week for code. Reading slipped midweek…', 'work · Mood 4', { conflict: true, last: true })}`, 'The marker line sits under the excerpt (icon and words, bold), and the row opens the entry, which carries the banner to review it (P2-JournalConflictStates 01). No count on the tab.'),
    slice('08', 'Loading and long lists', rules([
      '<b>First open after unlocking:</b> the Unlock button waits until the newest 20 entries are readable, so the list shows whole. Later visits are instant (the text stays in memory until it locks).',
      '<b>50 at a time:</b> the list ends with “Show 50 older” (a Secondary), which reads and adds the next 50 in place; focus stays on the first new row. A tag filter looks through every entry, and may take a moment: the old list stays until the result is ready.',
      '<b>Can’t open the journal store</b> (IndexedDB fails): the app-wide DataError screen, as every screen.',
    ]), ''),
    slice('09', 'Laptop', rules(['The list is the left column of L2-Journal; the same states fill it. Empty: 01 in the main column, no right side.']), ''),
  ]),
};

// ---------- #122, #127 entry ----------
const statusL = (t, ic = 'lock') => `<span style="font-size: 12px; color: ${c('muted')}; display: flex; align-items: center; gap: 6px;">${ic ? icon(ic, 12, 2) : ''}${t}</span>`;
const dateBtn = (d) => `<button aria-label="Date: ${d}. Change" style="min-height: 44px; border: 0; background: transparent; padding: 0; color: ${c('muted')}; display: inline-flex; align-items: center; gap: 6px; ${LABEL}">${d}${icon('chevD', 14, 2)}</button>`;
const entryStates = {
  file: 'P2-JournalEntryStates.dc.html', title: 'Journal entry: every state', w: 1200, h: 1440, row: 9,
  body: board('Writing an entry', 'Requests #122 and #127. It saves on every pause, so there is no Save button and no guard. The status line is the only place that talks about saving.', [
    slice('01', 'New', `<div style="display: flex; justify-content: space-between; align-items: center;">${dateBtn('Wednesday 9 December')}${statusL('', null)}</div><div style="border-bottom: 2px solid ${c('ink')}; padding: 4px 0 8px; font-size: 28px; font-weight: 800; color: ${c('muted')};">Title</div><div style="min-height: 120px; font-size: 16px; line-height: 1.6; color: ${c('muted')};">Write here</div><div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid ${c('rule')}; padding-top: 10px;">${small('+5 XP for writing today')}</div>`, 'Placeholders “Title” and “Write here”; focus in the body (the keyboard opens there). The status is empty until the first save. Nothing is stored until the title or body has text, so a new entry left empty disappears without a word. No Delete until it is saved.'),
    slice('02', 'Status line', `${statusL('Saving…', null)}${statusL('Saved, encrypted')}${statusL('Not saved: this device is out of storage. It tries again at your next pause.', 'alert')}`, 'A pause is 1 s without typing, and leaving the field or the screen. “Saving…” only if it takes over 300 ms. Saved means saved on this device; syncing is the sync pill’s job, so offline reads the same. Not saved keeps the text on screen and tries again at each pause; the line is role="status".'),
    slice('03', 'Title only, body only', rules([
      'Either is enough to keep it. A body with no title lists by its first line (P2-JournalListStates 03); a title with no body lists alone.',
      'The title is one line that wraps (Enter moves to the body), up to 200 characters.',
    ]), ''),
    slice('04', 'Long entries', `${statusL('Saved, encrypted')}${small('<span class="num">282,000 / 300,000</span> characters')}${small('This entry is full. Start a new one to keep writing.')}`, 'Up to 300,000 characters (title and body), which keeps the encrypted text under the database’s limit. The count shows above the tags from 270,000; at the limit typing stops and the second line replaces it.'),
    slice('05', 'Date', `${dateBtn('Sunday 6 December')}${L.field('Date', '2026-12-06', { id: 'je-d', type: 'date' })}`, 'The date is the day it is about: today for a new entry, and it can be moved to an earlier day (backdating a missed evening). The date button shows a native date input below it, focus moved to it; no day after today, none before 2000. Changing it saves like typing. The label is always the entry’s date, never the edit day.'),
    slice('06', 'Delete', `${toast2('Sunday notes deleted', 'Find it in Recently deleted')}${L.listRow('Sunday notes', { sub: 'Journal · 29 days left', ic: 'pen', right: 'Restore', chevron: false, last: true })}${toast2('Sunday notes restored', 'Back in Journal', { undo: false })}`, 'Delete (text button at the end) acts at once and goes back to the list with the Undo toast, as tasks. No title: “Entry deleted”. In Recently deleted the row shows its title when unlocked, “Journal entry · Sun 6 Dec” when locked. Restore works locked too (it needs no key) and stays on Recently deleted with the toast; locked, the toast reads “Journal entry restored” / “Back in Journal”. Restored: no Undo.'),
    slice('07', 'Not found, deleted elsewhere', `${L.banner('alert', 'This entry was deleted on another device. Writing brings it back.')}${h2('This entry was deleted.')}${p('“Sunday notes” is in Recently deleted for 23 more days. Restore it to bring it back.')}`, 'Open while deleted elsewhere: the banner above the title; the next save restores it. Opened by a link: P1-NotFoundStates (“This entry was deleted.” → Open Recently deleted; unknown: “This entry isn’t here.” → “Go to Journal”). Locked first: the unlock screen.'),
    slice('08', 'XP (#127)', `${sub('Before, and after it is earned')}${small('+5 XP for writing today')}${small('+5 XP earned today')}`, '+5 once a day: the first save with text (title or body) on a day earns it, whatever date the entry carries, so a backdated entry earns for today, not for its day. The entry that earned it reads “+5 XP earned today” for the rest of the day; until something is earned every entry reads “+5 XP for writing today”; after, other entries that day show no line. No toast or chip while writing. Game layer off: no line. A level it crosses waits for Today (level_pending), as the Sunday review.'),
    slice('09', 'Back, locking, laptop', rules([
      '<b>Back</b> saves first (it waits for that save), never asks. An empty new entry is dropped.',
      '<b>Locking</b> with the entry open: it saves, then P2-JournalUnlockStates 04.',
      '<b>Laptop:</b> the entry is the writing column of L2-Journal, beside the list, at most 680px of text. <b>Large text and 320px:</b> one column; the date button and status line stack; tag chips wrap.',
    ]), ''),
  ]),
};

// ---------- #123 tags ----------
const echip = (t) => `<span style="min-height: 32px; display: inline-flex; align-items: center; gap: 6px; padding: 0 0 0 10px; border: 1px solid ${c('ink')}; font-size: 13px; font-weight: 600;">${t}<button aria-label="Remove tag ${t}" style="width: 32px; height: 32px; border: 0; background: transparent; color: ${c('ink')}; padding: 0; display: flex; align-items: center; justify-content: center;">${icon('x', 12, 2.5)}</button></span>`;
const tagInput = (v, err = '') => `<div style="display: flex; flex-direction: column; gap: 6px;"><label for="tg" style="font-size: 13px; font-weight: 600;">Tag</label><input id="tg" value="${v}" role="combobox" aria-expanded="${!err}" aria-autocomplete="list" ${err ? 'aria-invalid="true" aria-describedby="tg-err"' : ''} style="min-height: 44px; box-sizing: border-box; border: ${err ? 3 : 2}px solid ${c('ink')}; background: ${c('surface')}; color: ${c('ink')}; padding: 0 12px; font-size: 16px; border-radius: 0;">${err ? errLine(err, 'tg-err') : ''}</div>`;
const sugg = (items) => `<div role="listbox" style="display: flex; flex-direction: column; border: 2px solid ${c('ink')}; border-top: 0; margin-top: -14px;">${items.map((t, i) => `<div role="option" style="min-height: 44px; display: flex; align-items: center; padding: 0 12px; font-size: 15px; ${i ? `border-top: 1px solid ${c('rule')};` : ''}">${t}</div>`).join('')}</div>`;
const tagsBoard = {
  file: 'P2-JournalTags.dc.html', title: 'Journal tags', w: 1200, h: 900, row: 9,
  body: board('Tags', 'Request #123. A tag is typed where it goes, with the ones already used offered as you type. Tags are inside the encrypted entry: they are as private as the text.', [
    slice('01', 'Adding', `<div style="display: flex; flex-wrap: wrap; gap: 6px;">${echip('work')}</div>${tagInput('he')}${sugg(['health', 'help desk', '“he” as a new tag'])}`, '“+ Tag” turns into this field in the chip row, focused. Suggestions: tags already used that contain what is typed, most used first, at most 5, then the typed text as a new tag. Enter, a comma or picking adds it and keeps the field open for the next; Escape or leaving an empty field closes it. Saves like typing.'),
    slice('02', 'Rules and limits', `${tagInput('a tag that is far too long to be any use', 'Tags are up to 30 characters.')}${tagInput('', 'An entry has up to 10 tags.')}`, 'Up to 30 characters, 10 per entry. Matched ignoring case: typing “Work” when “work” exists adds “work” (the first spelling wins). Spaces inside are kept (runs of them become one), ends trimmed; any character but a comma. Already on the entry: nothing is added, the field just clears.'),
    slice('03', 'Removing, where they show', rules([
      '<b>Remove:</b> the × on the chip (32px target, the chip 44px tall below 15.5em). Saves like typing; no Undo needed (typing it again brings it back).',
      '<b>Where:</b> the entry’s chips, the list row’s subline (“work · health · Mood 4”) and the filter row. A tag no live entry uses disappears from all of them.',
      '<b>Rename, merge or delete everywhere</b> come with M14 (Appearance and names); M8 has none.',
    ]), ''),
    slice('04', 'Large text, 320px', `<div style="width: 220px; display: flex; flex-wrap: wrap; gap: 6px;">${echip('work')}${echip('a longer tag name here')}${echip('health')}</div>`, 'Chips wrap to new rows; a long tag wraps inside its chip, the × staying at its end.'),
    slice('05', 'Private (owner’s call)', rules([
      'Tags are stored inside the encrypted entry, with the title and body. The list, the filter and suggestions are all built on the device after unlocking, so nothing needs them readable on the server.',
      'So the lock line stays “Encrypted on this device before it syncs”, with nothing to qualify.',
      'If the owner decides to keep tags readable instead, the lock line becomes “Entries are encrypted on this device before they sync. Tags are not.”',
    ]), ''),
  ]),
};

// ---------- #124 conflicts ----------
const vcard = (lbl, time, text, { current = false, bad = false, actions = '' } = {}) => `<div style="border: ${current ? `2px solid ${c('ink')}` : `1px dashed ${c('muted')}`}; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px;"><div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">${label(lbl, current ? '' : `color: ${c('muted')};`)}<span class="num" style="font-size: 12px; color: ${c('muted')};">${time}</span></div><span style="font-size: 14px; line-height: 1.5; ${current ? '' : `color: ${c('ink2')};`}">${text}</span>${bad ? '' : `<div>${L.btnText('Show all')}</div>`}${actions}</div>`;
const conflictStates = {
  file: 'P2-JournalConflictStates.dc.html', title: 'Edited on two devices: finding, outcomes', w: 1200, h: 1460, row: 10,
  body: board('Edited on two devices', 'Request #124. The later edit is current and the other is kept until the user decides. Leaving it is a fine decision: nothing nags.', [
    slice('01', 'Finding it', `${L.banner('repeat', 'Edited on two devices. Both versions are kept.', { action: 'Review' })}`, 'On the entry page, above the title; on the list, the row’s marker line (P2-JournalListStates 07). Review opens the review screen (P2-JournalConflict). No count on the Journal tab, no toast.'),
    slice('02', 'Labels', `${vcard('Current · this device', 'Sun 6 Dec, 21:42', 'Good week for code. Four sessions, and the sync tests are finally sketched out…', { current: true })}${vcard('Other version · another device', 'Sun 6 Dec, 21:15', 'Good week for code. Reading slipped. Try reading on the bus…')}`, 'A device has no name, so a version says whose it is relative to the one in your hand: “this device” or “another device”, and when it was last edited (“Sun 6 Dec, 21:42”; today: “Today, 21:42”). The other Secondary reads “Use the other version”.'),
    slice('03', 'Reading all of it', rules(['Each card shows its first 6 lines and “Show all”, which opens the whole version in place (“Show less” to fold). Nothing here is editable: deciding first keeps one current text.']), ''),
    slice('04', 'Outcomes', `${toast2('Kept the current version', 'The other one is deleted')}${toast2('Using the other version', 'The one it replaced is deleted')}${toast2('Kept both', 'The other is now its own entry')}`, 'Keep current: the other version is deleted. Use the other version: it becomes current and the replaced text is deleted. Keep both: the other version becomes a new entry with the same date and tags, titled “&lt;Title&gt; (other version)”. Each returns to the entry with its toast and Undo; nothing goes to Recently deleted, Undo is the way back.'),
    slice('05', 'Three or more', `${vcard('Current · this device', 'Today, 08:10', 'Up early, wrote the plan for the week…', { current: true })}${vcard('Other version · another device', 'Today, 07:55', 'Up early. Plan: tests, reading, call Ama…', { actions: `<div style="display: flex; gap: 12px; flex-wrap: wrap;">${L.btnText('Use this version')}${L.btnText('Keep as its own entry')}</div>` })}`, 'Every other version gets its own card, newest first, with its own two actions; Primary “Keep current” deletes all the others at once (“Deleted 2 other versions”).'),
    slice('06', 'A version that can’t be read', `${vcard('Other version · another device', 'Sun 6 Dec, 21:15', 'This version can’t be read: it was saved with a different passphrase.', { bad: true })}`, 'Only Keep current applies to it (it is deleted with the others). If the current version itself can’t be read, the entry shows P2-JournalListStates 06 and the readable version is offered as “Use the other version”.'),
    slice('07', 'While it is open (#132)', `${L.banner('repeat', 'Edited on two devices. Both versions are kept.', { action: 'Review' })}${small('Sunday notes', 'font-size: 28px; font-weight: 800; color: inherit;')}`, 'When another device’s edit arrives while this entry is open and has unsaved typing, the banner appears above the title (role="status", focus stays in the text). What is on screen is never replaced: the typing stays and saves as the current version; the arrived text is the other version. Review saves first, then opens the review.'),
    slice('08', 'Locked, laptop, large text', rules([
      '<b>Locked:</b> the unlock screen first, then the review (P2-JournalUnlockStates 05).',
      '<b>Laptop:</b> the review fills the writing column of L2-Journal, cards side by side (current left), actions in a row under them: L2-JournalStates 02.',
      '<b>Large text, 320px:</b> cards stack, current first; the buttons are full width in the order Keep current, Use the other version, Keep both.',
    ]), ''),
  ]),
};

// ---------- #126 nav at M8 ----------
const navM8 = (active, { rows = false } = {}) => {
  const cell = ([t, ic], i) => `<a href="#" ${t === active ? 'aria-current="page"' : ''} style="${rows ? `grid-column: span ${i < 3 ? 2 : 3};` : ''} display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; min-height: 60px; font-size: ${rows ? 22 : 11}px; font-weight: ${t === active ? 700 : 500}; text-decoration: none; color: ${t === active ? c('ink') : c('muted')}; ${t === active ? `box-shadow: inset 0 3px 0 ${c('ink')};` : ''} ${rows && i >= 3 ? `border-top: 1px solid ${c('rule')};` : ''}">${icon(ic, rows ? 28 : 20, 2)}${t}</a>`;
  return `<nav aria-label="Main" style="display: grid; grid-template-columns: repeat(${rows ? 6 : 5}, minmax(0, 1fr)); border-top: 2px solid ${c('ink')}; background: ${c('paper')};">${NAV_M8.map(cell).join('')}</nav>`;
};
const moreM8 = {
  file: 'P2-MoreM8.dc.html', title: 'More at M8', w: 390, h: 844, row: 10,
  body: phone(`
    ${L.topBar('GritHouse')}
    ${h1('More', 48)}
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Progress')}
      ${L.listRow('Weekly results', { ic: 'chart', href: 'P1-Results.dc.html', right: 'Week 49', last: true })}
    </div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Settings')}
      ${L.listRow('Game, data and account', { ic: 'gear', href: 'P1-Settings.dc.html', last: true })}
    </div>
  `, { nav: 'More', navItems: NAV_M8 }),
};
const navBoard = {
  file: 'P2-NavM8.dc.html', title: 'Navigation at M8', w: 1200, h: 900, row: 10,
  body: board('Navigation at M8', 'Request #126. Journal takes a tab; Results and Settings fold into More on the phone. More shows only what exists: it grows to P2-More by M14.', [
    slice('01', 'Phone', `<div style="width: 320px;">${navM8('Journal')}</div>`, 'Today · Goals · Tasks · Journal · More. The Journal tab never shows a lock, badge or count: the screen says whether it is locked.'),
    slice('02', 'Large text', `<div style="width: 320px;">${navM8('Journal', { rows: true })}</div>`, 'As M7 (P2-NavM7 02): three over two below 20em of nav width, each cell at least 44px tall; the two-row reserve as before.'),
    slice('03', 'More at M8 (P2-MoreM8)', rules([
      'H1 “More”. Progress: “Weekly results” (right: the week shown, “Week 49”). Settings: “Game, data and account”, which opens the Phase 1 Settings screen unchanged, plus its new Journal section (P2-JournalSettingsStates 07). Rows arrive here with their milestones (P2-More).',
      'Today’s Sunday banner and the Results links keep opening Weekly results; Back from it returns to More.',
    ]), ''),
    slice('04', 'Laptop sidebar', `<div style="display: flex; flex-direction: column; gap: 4px; width: 220px;">${SIDE_M8.map(([t, ic]) => `<span style="display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 0 12px; font-size: 14px; font-weight: ${t === 'Journal' ? 700 : 500}; background: ${t === 'Journal' ? c('ink') : 'transparent'}; color: ${t === 'Journal' ? c('inv') : c('ink')};">${icon(ic, 18, 2)}${t}</span>`).join('')}<span style="height: 1px; background: ${c('rule')}; margin: 8px 0;"></span>${SIDE_M8_LOW.map(([t, ic]) => `<span style="display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 0 12px; font-size: 14px; font-weight: 500;">${icon(ic, 18, 2)}${t}</span>`).join('')}</div>`, 'Today, Goals, Tasks, Journal; a rule; Results, Settings. No More item until More has something the sidebar doesn’t (M9 onwards).'),
    slice('05', 'Titles and capture', rules([
      '<b>Page titles:</b> “Journal · GritHouse” for the list, the locked screen and every entry and review (an entry’s title never reaches the tab or history); “Set a passphrase · GritHouse”, “More · GritHouse”, “Journal settings · GritHouse”.',
      '<b>Capture +:</b> on the Journal list as on every tab screen; not on the entry, the unlock and passphrase screens, or the review, which are writing or one-job screens (top bar without it, as the editors).',
    ]), ''),
    slice('06', 'Help', rules([
      'Journal’s Help sheet has its own questions (help.md › Journal): who can read it, a forgotten passphrase, why it locks, XP, tags, edited on two devices.',
    ]), ''),
  ]),
};

// ---------- #128 failures ----------
const failBoard = {
  file: 'P2-JournalFailures.dc.html', title: 'Journal: loading, failures, unsupported', w: 1200, h: 880, row: 10,
  body: board('When the journal can’t open', 'Request #128. Each case says what happened and the one thing that helps. None of them touch the entries.', [
    slice('01', 'Loading the screen', rules(['The Journal route and its screens are lazy, so #94 and #65 apply unchanged: the title row after 300 ms, then a full-screen reload or LoadFailed; the More tags sheet uses SheetFailed.']), ''),
    slice('02', 'Can’t encrypt here', `${h2('This browser can’t encrypt your journal.')}${p('The journal needs a browser that can encrypt on the device. Open GritHouse in an up-to-date Chrome, Safari, Firefox or Edge.')}`, 'In place of the list or the passphrase form, under the H1 and with no lock line. No button: nothing here can fix it. The rest of the app works as usual.'),
    slice('03', 'Set up by a newer version', `${h2('This journal needs a newer GritHouse.')}${p('It was set up on a device with a newer version. Update to open it here.')}${L.btnPrimary('Update', { ic: null })}`, 'The key check names a scheme this build doesn’t know. Update reloads (the new version is usually already waiting; if not, the reload fetches it). Offline: the same screen, Update reloads when online.'),
    slice('04', 'Key check damaged', `${h2('Your journal can’t be opened.')}${p('Its key check is damaged. If another device still opens your journal, change the passphrase there to repair it. Otherwise you can start again.')}${L.btnText('Start again')}`, 'Unreadable key check (not a wrong passphrase). Start again is P2-JournalUnlockStates 09.'),
    slice('05', 'One entry, storage', rules([
      '<b>One entry can’t be read:</b> P2-JournalListStates 06.',
      '<b>Storage full or a failing write:</b> the entry’s status line (P2-JournalEntryStates 02); the list and other entries are unaffected.',
    ]), ''),
    slice('06', 'Signed out, not found', rules([
      '<b>Signed out:</b> there is no signed-out app (every address goes through Sign in), so the journal is never on without an account.',
      '<b>Not found:</b> P1-NotFoundStates with journal words: “This entry was deleted.” → “Open Recently deleted”; “This entry isn’t here.” / “It may have been deleted for good, or it belongs to another account.” → “Go to Journal”. Judged only after unlocking.',
    ]), ''),
  ]),
};

// ---------- #129 laptop ----------
const lapJournal = {
  file: 'L2-Journal.dc.html', title: 'Journal · laptop', w: 1280, h: 900, row: 10, expand: true,
  body: `<div style="display: flex; flex-wrap: wrap; flex-grow: 1; align-items: stretch;">
  ${L.sidebar('Journal', SIDE_M8.concat(SIDE_M8_LOW)).replace('<a href="L1-Results.dc.html"', `<span aria-hidden="true" style="height: 1px; background: ${c('rule')}; margin: 8px 12px;"></span><a href="L1-Results.dc.html"`)}
  <main style="flex: 999 1 720px; min-width: 0; display: flex; align-items: stretch;">
    <section aria-label="Entries" style="flex: 0 0 360px; box-sizing: border-box; border-right: 1px solid ${c('rule')}; padding: 32px 24px; display: flex; flex-direction: column; gap: 16px;">
      ${journalHead(44)}
      ${lockLine}
      <div style="display: flex; flex-wrap: wrap; gap: 6px;">${['All', 'work', 'health', 'people'].map((t, i) => tagChip(t, i === 0)).join('')}</div>
      <div style="display: flex; flex-direction: column;">
        ${sectionHead('December 2026')}
        <div style="outline: 2px solid ${c('ink')}; outline-offset: -2px; padding: 0 8px; margin: 0 -8px; background: ${c('surface')};">${row('Sun 6 Dec', 'Sunday notes', 'Good week for code. Reading slipped midweek…', 'work · Mood 4')}</div>
        ${row('Thu 3 Dec', 'Calls ran late', 'Skipped the read, logged it Friday morning.', 'Mood 2', { last: true })}
      </div>
    </section>
    <section aria-label="Entry" style="flex: 1; min-width: 0; padding: 32px 40px; display: flex; flex-direction: column; gap: 16px; max-width: 760px;">
      <div style="display: flex; justify-content: space-between; align-items: center;">${dateBtn('Sunday 6 December')}<div style="display: flex; gap: 16px; align-items: center;">${statusL('Saved, encrypted')}${L.helpBtnSimple()}</div></div>
      <div dir="auto" style="border-bottom: 2px solid ${c('ink')}; padding: 4px 0 8px; font-size: 36px; font-weight: 800; letter-spacing: -0.02em;">Sunday notes</div>
      <div dir="auto" style="flex-grow: 1; font-size: 17px; line-height: 1.65; max-width: 680px;">Good week for code. Four sessions, and the sync tests are finally sketched out.<br><br>Reading slipped midweek because of the late calls. Moving it before dinner might work better than in bed.<br><br>Next week: two workouts before Wednesday.</div>
      <div style="display: flex; flex-wrap: wrap; gap: 6px; align-items: center;">${echip('work')}<button style="min-height: 32px; padding: 0 10px; border: 1px dashed ${c('muted')}; background: transparent; color: ${c('ink')}; font-size: 13px;">+ Tag</button></div>
      <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid ${c('rule')}; padding-top: 10px;">${small('+5 XP earned today')}${L.btnText('Delete')}</div>
    </section>
  </main>
</div>`,
};
const lapStates = {
  file: 'L2-JournalStates.dc.html', title: 'Journal on laptop: forms, review, focus', w: 1200, h: 920, row: 10,
  body: board('Journal on laptop', 'Request #129. Two columns: the list on the left (360px), the entry in a writing column on the right, so reading the list and writing never trade places. Forms take the main column alone.', [
    slice('01', 'Locked, passphrase, settings', rules([
      'With Journal current in the sidebar, the main column holds the H1, the lock line and the form, left-aligned, at most 480px (no list column, no right side): the unlock screen, Set a passphrase, Start again, Change passphrase and Turn off.',
      'The Primary ends the form; nothing is pinned to the bottom.',
    ]), ''),
    slice('02', 'Review', `<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">${vcard('Current · this device', 'Sun 21:42', 'Good week for code. Four sessions…', { current: true })}${vcard('Other version · another device', 'Sun 21:15', 'Good week for code. Reading slipped…')}</div><div style="display: flex; gap: 12px; flex-wrap: wrap;">${L.btnPrimary('Keep current', { ic: null, full: false })}${L.btnSecondary('Use the other version', { full: false })}${L.btnText('Keep both as separate entries')}</div>`, 'In the writing column, replacing the entry; the list stays. Below 640px of column the cards stack (current first).'),
    slice('03', 'New, empty, delete', rules([
      '<b>New entry</b> (header pen, or N with no field focused): the writing column becomes the new entry (P2-JournalEntryStates 01); it joins the list at its first save, selected.',
      '<b>Nothing selected</b> (first visit): the newest entry is open. Empty journal: P2-JournalListStates 01 fills the main column.',
      '<b>Delete:</b> the next entry down opens (or the one above, at the end), with the Undo toast in L1-Toasts’ corner under the list column.',
    ]), ''),
    slice('04', 'Focus order', rules([
      'Sidebar, then the list column (lock, New entry, filters, rows), then the writing column (date, title, body, tags, Delete).',
      'Picking a row moves focus to the entry’s title; Escape in the body returns focus to that row. The selected row is aria-current="true".',
      'Deleting puts focus on the entry that opens.',
    ]), ''),
    slice('05', 'Widths', rules([
      'Below 1000px of window the list column goes: the list and an entry become separate screens, as on phone, with the sidebar kept. The top bar of an entry gets Back to the list.',
      'The writing text is at most 680px wide however wide the window.',
    ]), ''),
  ]),
};

module.exports = [unlockScreen, unlockStates, lockStates, settingsScreen, settingsStates, listStates, entryStates, tagsBoard, conflictStates, navBoard, moreM8, failBoard, lapJournal, lapStates];
