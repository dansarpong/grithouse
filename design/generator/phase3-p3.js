// Answers to design requests #191–#198 (P3 rules, sign-up, email, onboarding, consent, privacy, deletion, inactivity, feedback). Rows 2–4 of the Phase 3 page.
const L = require('./lib.js');
const { HC } = require('./data.js');
const { c, icon, label, LABEL, h1, h2, p, small, sectionHead, phone, topBar } = L;
const { slice, rules, board, boardRows, toast2, errLine, frame, table, textField, area } = require('./answers.js');
const NAV = L.NAV_P2;

const brandBar = `<div style="display: flex; justify-content: space-between; align-items: center; min-height: 48px; border-bottom: 2px solid ${c('ink')};"><span style="font-size: 17px; font-weight: 800; letter-spacing: -0.02em;">GritHouse</span>${L.helpBtnSimple()}</div>`;
const check = (t, { err = '', on = false } = {}) => `<div style="display: flex; flex-direction: column; gap: 6px;"><label style="display: flex; gap: 12px; align-items: center; min-height: 44px;"><input type="checkbox" ${on ? 'checked' : ''} ${err ? 'aria-invalid="true"' : ''} style="width: 24px; height: 24px; margin: 0; accent-color: ${c('ink')};"><span style="font-size: 14px;">${t}</span></label>${err ? errLine(err) : ''}</div>`;

// ---------- #191 rules ----------
const p3Rules = {
  file: 'P3-Rules.dc.html', title: 'Phase 3 rules', w: 1200, h: 1100, row: 2,
  body: board('Phase 3 rules', 'Request #191. Owner answers (recommended options). The plan’s reading of Act 843 is confirmed with a lawyer or the Commission before P3; the promise texts are the owner’s to check (marked ⚑).', [
    slice('a', 'Mood consent', rules(['Asked just in time: the first mood tap opens the sheet (P3-Consent). Nothing is saved before “Yes”. “Not now” stores nothing: the tapped mood is dropped and the mood row becomes a quiet line (P3-ConsentStates). The row asks again only when the user taps “Turn on”.']), ''),
    slice('b', 'Withdrawing mood', rules(['Deletes every mood and energy check-in on every device and the server (needs a connection). Their XP is kept: one `mood_xp_kept` activity event records the total earned, counted by `computeXp` instead (migration: a new event kind). Mood lines in Results and Trends go.']), ''),
    slice('c', 'Withdrawing the journal', rules(['The same as Erase journal (#184c): every entry overwritten on every device, typed “delete”. Journal XP stays (activity events).']), ''),
    slice('d', 'The consent record', rules(['A new append-only table `consent_event` (user, kind: mood · journal · age · notice, action: given · withdrawn, text version, at) with RLS like every table. Removed with the account. Re-asked only when a kind’s promise text changes (its version goes up): the sheet shows again at the next use.']), ''),
    slice('e', 'Data from before P3', rules(['An account that already holds mood or journal data is asked once, on the first open after P3, with a full-screen version of each sheet: “Keep your mood history?” Primary “Yes, keep it” / Secondary “No, delete it” (then the withdraw confirm). Only the owner’s account exists today.']), ''),
    slice('f', 'Deleting an account', rules(['Online, typed DELETE. If the last sign-in is over 24 hours old, a sign-in email first (“Confirm it’s you”). Then at once: every synced table, push subscriptions, consent records, feedback rows that carry this account’s reply email, the auth user. Backups clear within 35 days. Nothing can restore it. A deletion log keeps only a random id and the date, 35 days.']), ''),
    slice('g', 'Other devices', rules(['A device that next syncs finds the account gone: “This account was deleted.” It offers “Export this device’s copy” (its local data, including unsynced changes) and “Done”, which wipes the device. Designer default: the owner can change it.']), ''),
    slice('h', 'Restoring', rules(['Not possible.']), ''),
    slice('i', 'Inactive accounts', rules(['Active = any device signed in and syncing (opening the app counts). After 24 months with no sync: warning emails 30 and 7 days before deletion (P3-InactiveStates). Signing in or opening the app keeps the account. A bounced email changes nothing: the dates stand.']), ''),
    slice('j', 'The XP experiment', rules(['Disclosed in the privacy notice (#195). New accounts: “control” starts with Game Off, “game” with Subtle. Both can change it in Settings like anyone. No string in the app mentions it.']), ''),
    slice('k', 'Age', rules(['“I’m 18 or older” must be ticked to create an account; stored as a `consent_event` (kind age). Unticked: “Confirm you’re 18 or older to create an account.” The existing account isn’t asked.']), ''),
    slice('l', 'Before sign-ups open', rules(['No sign-up link anywhere; Sign in is the only entry. An unknown address gets the same Check your email screen as a known one, and no mail is sent (as today).']), ''),
    slice('m', 'Passkeys', rules(['Not in P3. The Secondary “Use a passkey” is removed from P3-SignUp.']), ''),
    slice('⚑', 'Owner to verify', rules(['The three promises on each consent sheet, the deletion rows, and the notice text, against what is built and the law.']), ''),
  ]),
};

// ---------- #192 sign-up and code ----------
const signUpErr = {
  file: 'P3-SignUpStates.dc.html', title: 'Create account: every state', w: 1200, h: 880, row: 2,
  body: board('Create account', 'Request #192. P3-SignUp without the passkey button. Shown only once sign-ups open (#191l). Every outcome after Send is the same Check your email, so an address’s existence is never told.', [
    slice('a', 'Age not ticked', `${L.field('Email', 'ama@example.com', { id: 'su1' })}${check('I’m 18 or older', { err: 'Confirm you’re 18 or older to create an account.' })}`, 'On Send: the error under the box, focus moves to the box. The Primary is never disabled.'),
    slice('a', 'Invalid email', `${L.fieldError('Email', 'ama@example', 'Enter an email address like name@example.com.', { id: 'su2', type: 'email' })}`, 'The Sign in wording and rule (`isValidEmail`).'),
    slice('a', 'Sending, offline, limits', rules(['Sending: “Sending…” on the Primary (`aria-busy`). Offline: the Sign in banner “You’re offline. Connect to get your link.” Too many: the countdown of Check your email’s resend (60 s), never a rate banner. Couldn’t send: “Couldn’t send the email. Try again.”', 'A known address: the same Check your email; its mail is the sign-in mail.']), ''),
    slice('a', 'Laptop, 320px', rules(['Laptop: the L1-SignIn layout (one centred 440px column, the H1 above). 320px at 200%: one column as drawn; the checkbox label wraps beside its box.']), ''),
    slice('b', 'Code and link together', rules(['With custom sending the code is 6 digits. Check your email (P3-CheckEmailCode): the code field first, then “Or open the link in the email.” One field, `inputmode="numeric"`, `autocomplete="one-time-code"`, maxlength 6. Paste: spaces and dashes are dropped; more than 6 digits: “The code is 6 digits. Check the email.” Submits itself at the 6th digit.']), ''),
    slice('c', 'After the code', rules(['A new account goes to onboarding step 1; a returning one to Today. No interstitial words.']), ''),
    slice('e', 'Expiry', rules(['Code and link share one email and one 15-minute clock. “Expired” follows the existing `otp_expired` rules; the words stay “This code has expired. Send a new email.”']), ''),
    slice('f', 'From line', rules(['“GritHouse &lt;signin@grithouse.dansarpong.com&gt;”. No reply address.']), ''),
    slice('g', 'Help', rules(['<b>Why a code and a link?</b> Use whichever is easier. The link signs in the browser that asked; the code works anywhere.']), ''),
  ]),
};
const checkEmailCode = {
  file: 'P3-CheckEmailCode.dc.html', title: 'Check your email · code and link', w: 390, h: 844, row: 2,
  body: phone(`
    ${brandBar}
    <div style="display: flex; flex-direction: column; gap: 12px; padding-top: 24px;">${h1('Check your email', 40)}${p('We sent a code and a link to <b>ama@example.com</b>. Both expire in 15 minutes.')}</div>
    ${L.codeField('', { id: 'cec', hint: 'Paste it or type it. It signs in by itself at the sixth digit.' })}
    ${p('Or open the link in the email, in this browser.', 'font-size: 14px;')}
    <div style="margin-top: auto; display: flex; flex-direction: column; gap: 8px;">${L.btnSecondary('Send it again')}${L.btnText('Use a different email')}</div>
  `, { pad: '0 20px 28px' }),
};
const emailBoard = {
  file: 'P3-Email.dc.html', title: 'The sign-in email', w: 1200, h: 520, row: 2,
  body: board('Sign-in email', 'Request #192d. One template for sign-up and sign-in (the same mail), replacing `supabase/templates/magic_link.html` once custom sending exists. No images, no tracking, a plain-text part.', [
    slice('', 'HTML (light)', mail(`<div style="font-size: 18px; font-weight: 800; letter-spacing: -0.02em; border-bottom: 2px solid #111111; padding-bottom: 10px;">GritHouse</div><div style="font-size: 22px; font-weight: 800;">Your sign-in code</div><div class="num" style="font-size: 34px; font-weight: 800; letter-spacing: 0.12em; border: 2px solid #111111; padding: 10px 14px; text-align: center;">482 913</div><div>Or sign in with the link, in the browser you asked from:</div><div style="background: #111111; color: #F4F2EE; padding: 12px 16px; font-weight: 700; text-align: center;">Sign in to GritHouse</div><div style="font-size: 13px; color: #5E5E5E;">The code and link expire in 15 minutes. If you didn’t ask for this, ignore it: nothing happens.</div><div style="font-size: 12px; color: #5E5E5E; border-top: 1px solid #C9C5BD; padding-top: 10px;">GritHouse · grithouse.dansarpong.com</div>`)),
    slice('', 'Plain text', `<pre style="margin: 0; white-space: pre-wrap; font: 13px/1.5 ui-monospace, Menlo, monospace;">Your GritHouse sign-in code: 482 913

Or sign in with this link, in the browser you asked from:
https://grithouse.dansarpong.com/auth/confirm?…

The code and link expire in 15 minutes. If you didn’t ask for this, ignore it: nothing happens.

GritHouse · grithouse.dansarpong.com</pre>`),
    slice('', 'Envelope and rules', rules(['Subject: “Sign in to GritHouse”. Preheader: “Your code is 482 913. It expires in 15 minutes.”', 'From: “GritHouse &lt;signin@grithouse.dansarpong.com&gt;”.', 'The code is shown as two groups of three with a thin space (read aloud as digits); copied, it pastes as 6 digits.', 'Width 100% up to 560px; 320px mail clients: the code block keeps one line (34px fits 7 glyphs at 320). Dark mail clients: colours are set inline with `color-scheme: light dark` and a dark `@media` that swaps paper and ink; the button stays ink on paper in light, paper on ink in dark.']), ''),
  ]),
};

// ---------- #193 onboarding ----------
const PRESETS = [
  ['Minimal', 'Just Today and goals. Tasks, journal and lists stay off.', 'Move more', 'Consistency · 12 weeks', [['Walk 20 minutes', '3 times a week · after lunch', HC.teal], ['Stretch', 'Daily · after I wake up', HC.moss]], 'Tasks off, Journal off, Reading and Ideas off'],
  ['Builder', 'For a side project next to a full-time job.', 'Ship a side project', 'Consistency · 12 weeks', [['Code for an hour', '4 times a week · after dinner', HC.indigo], ['Plan tomorrow', 'Daily · before I close the laptop', HC.slate], ['Workout', '3 times a week · after work, 6 pm', HC.clay]], 'Tasks on, Journal on, Reading and Ideas off'],
  ['Student', 'For a term of study.', 'Pass my exams', 'Consistency · 12 weeks', [['Study 45 minutes', 'Mon–Fri · after classes', HC.indigo], ['Sleep before 11', 'Daily · phone out of the room at 10:30', HC.slate]], 'Tasks on, Journal off, Reading and Ideas on'],
  ['Start empty', 'No goal or habits. You’ll add your own on Today.', '', '', [], 'Tasks on, Journal on, Reading and Ideas off'],
];
const onboardStates = {
  file: 'P3-OnboardStates.dc.html', title: 'Onboarding: presets and every state', w: 1200, h: 1460, row: 3,
  body: boardRows('Onboarding', 'Request #193. The four steps (P3-Onboard-*) with these contents and rules. No new data: habits, one goal, links, settings rows. Areas: none. Game: from the account’s experiment group (#191j), never asked.', [
    [1, [slice('a', 'The presets', table(['Preset', 'Line', 'Goal', 'Habits (name · schedule · cue)', 'Modules'], PRESETS.map(([n, d, g, t, hs, m]) => [n, d, g ? `${g}<br>${t}, ends 12 weeks from today` : 'None', hs.length ? hs.map(([a, b]) => `${a} · ${b}`).join('<br>') : 'None', m])), 'Each habit is linked to the goal, from today. Icons and colours as P3-Onboard-Habits. Consistency: each week every habit hits its target counts 1, target 12. The fourth radio “Start empty” skips step 3.')]],
    [3, [
      slice('b', 'Step 1 · Name', rules(['Prefilled “GritHouse”; the chips GritHouse, Base, The Plan, HQ fill the field (the chosen one pressed). 30 characters (#185); empty on Next uses “GritHouse” without an error.']), ''),
      slice('b', 'Step 2 · Preset', rules(['One radiogroup; Builder is chosen by default, so Next is always active. At 200% each card stacks its lines; the radio stays top-left.']), ''),
      slice('b', 'Step 3 · Habits', rules(['Goal name field, the habit rows with Edit and Remove (44px). Removing all three: “Add at least one habit, or go back and pick Start empty.” on Next. “+ Add a habit” and Edit open the habit editor as a page; its Back and Save return here with everything kept (3.3.7: nothing asked twice). The goal’s type and dates aren’t edited here (“Edit the goal later on its page.”).']), ''),
      slice('b', 'Step 4 · Look', rules(['One radiogroup of three: Light and Dark cards and “Match my phone” (chosen by default) under them. Chosen: 2px ink border and a tick.']), ''),
      slice('c', 'Moving through', rules(['“Next” on 1–3, “Go to Today” on 4; Back is the top-left arrow (Back to the previous step; on step 1 it signs out after “Leave setup? You can sign in again any time.”). The step bar’s text: “Step 2 of 4”. No Skip: every step has a default. A reload returns to the same step with the drafts (localStorage). An account that already has a habit (another device) skips onboarding entirely.']), ''),
      slice('d', 'Saving', rules(['“Go to Today” writes everything in one transaction on the device (sync later; offline is fine). Busy: “Setting up…”. Failed: “Couldn’t save. Try again.” on step 4, drafts kept.']), ''),
      slice('e', 'First Today', rules(['The normal Today with the habits and goal; nothing extra. Empty strip days and empty rings as for any new week. No hint, no Welcome back.']), ''),
      slice('f', 'Laptop, 320px', rules(['Laptop: one centred 560px column, step bar at its top, Help top-right as everywhere. 320px at 200%: one column; chips wrap.']), ''),
      slice('g', 'No timer', rules(['Nothing counts the two minutes.']), ''),
      slice('h', 'Not asked here', rules(['Mood and journal consent stay just in time (#194). Nothing mentions the game or the experiment.']), ''),
      slice('i', 'Help', rules(['Step 1 <b>What is a hub?</b> The name at the top of your screens. Step 2 <b>Can I change this later?</b> Everything it fills in can be edited or deleted. Step 3 <b>Why link habits to a goal?</b> So each tick moves it. Step 4 <b>Can I change the look later?</b> Yes, in Appearance and names.']), ''),
    ]],
  ]),
};

// ---------- #194 consent ----------
const promise = (rows) => `<div style="display: flex; flex-direction: column;">${rows.map(([ic, t], i) => `<div style="display: flex; gap: 12px; align-items: center; padding: 10px 0; ${i < rows.length - 1 ? `border-bottom: 1px solid ${c('rule')};` : ''}">${icon(ic, 18, 2)}<span style="font-size: 14px; line-height: 1.4;">${t}</span></div>`).join('')}</div>`;
const journalConsent = {
  file: 'P3-JournalConsent.dc.html', title: 'Journal consent', w: 390, h: 844, row: 3,
  body: phone(`
    ${topBar('GritHouse')}
    ${h1('Before you start a journal', 36)}
    ${p('Journal entries can hold health information. We only keep them if you say yes, and you can change your mind any time in Privacy.', 'font-size: 14px;')}
    ${promise([['lock', 'Encrypted on this device with your passphrase before it syncs: we can’t read it'], ['eye', 'Never used for analytics, ads or anything else'], ['trash', 'Withdraw and your entries are erased everywhere']])}
    ${L.btnPrimary('Yes, start my journal', { ic: null })}
    ${L.btnSecondary('Not now')}
    ${small('Next: choose a passphrase. If you forget it, the journal can’t be opened.')}
  `, { nav: 'Journal', navItems: NAV }),
};
const consentStates = {
  file: 'P3-ConsentStates.dc.html', title: 'Consent: every state', w: 1200, h: 1180, row: 3,
  body: board('Consent', 'Request #194. Mood: the sheet P3-Consent on the first mood tap. Journal: a full page on the Journal tab before the passphrase setup (P3-JournalConsent). Both record a `consent_event`.', [
    slice('a', 'Journal order', rules(['Consent first, then set-passphrase. “Not now” returns to the previous tab; the Journal tab keeps showing this page until “Yes”.']), ''),
    slice('b', 'The tapped mood', rules(['The picked mood stays pressed behind the sheet. “Yes”: consent saved (local first; works offline) and the mood saved, “Mood saved” as usual. “Not now”: nothing saved, the button unpressed. Busy: “Saving…”. Focus starts on the sheet title; closing returns it to the mood button tapped.']), ''),
    slice('c', 'Mood row after “Not now”', `<div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; padding: 8px 0; border-bottom: 1px solid ${c('rule')};"><span style="font-size: 14px; color: ${c('muted')};">Mood is off.</span>${L.btnText('Turn on')}</div>`, 'One quiet line in place of the scale; “Turn on” opens the sheet. Results’ mood line and Trends’ mood chart are left out; no mood XP. The row can be hidden in Today’s sections.'),
    slice('d', 'Laptop, large text', rules(['Laptop: the mood sheet is a centred 480px dialog; the journal page sits in the main column. 320px at 200%: the promises wrap beside their icons; buttons full width.']), ''),
    slice('e', 'The promises ⚑', rules(['Mood: “Stored in your account only, encrypted at rest” · “Never used for analytics, ads or anything else” · “Withdraw and we delete your mood history”. Journal: as drawn. The owner checks each is true.']), ''),
    slice('f', 'Withdraw mood', `${sectionHead('Turn off mood?')}${p('This deletes 214 days of mood and energy from every device. It can’t be undone or restored. The XP they earned stays.', 'font-size: 14px;')}${L.btnPrimary('Delete my mood history', { ic: 'trash' })}${L.btnText('Keep it')}`, 'A sheet from Privacy’s switch; no typing (as easy as giving it). Busy: “Deleting…”. Done: toast “Mood history deleted” (no Undo). Offline: the switch shows “Turning this off needs a connection.” and stays on. Other devices drop it at their next sync.'),
    slice('f', 'Withdraw journal', rules(['Privacy’s journal switch opens the Erase journal flow (typed “delete”, P2-JournalSettings). Its done toast: “Journal erased”.']), ''),
    slice('g', 'Giving it again', rules(['The same sheet or page; deleted history stays deleted.']), ''),
    slice('h', 'Dates', rules(['Privacy: “Given 7 Jan 2027” (day, short month, year; no weekday).']), ''),
    slice('i', 'Help', rules(['<b>Why am I asked?</b> Mood and journal entries count as health information, so we keep them only with your yes.', '<b>What does “Not now” do?</b> Nothing is saved. Turn it on later from Today or Privacy.', '<b>What happens if I turn it off?</b> That history is deleted everywhere. Your XP stays.']), ''),
  ]),
};

// ---------- #195 privacy ----------
const notice = {
  file: 'P3-PrivacyNotice.dc.html', title: 'Privacy notice', w: 390, h: 1100, row: 3,
  body: phone(`
    ${topBar('Privacy', { back: 'P3-Privacy.dc.html', sync: null })}
    <div style="display: flex; flex-direction: column; gap: 6px;">${label('Version 1 · last updated 7 Jan 2027', `color: ${c('muted')};`)}${h1('Privacy notice', 40)}</div>
    ${['What we store', 'Why', 'Who can see it', 'How long we keep it', 'A study on the game', 'Your rights', 'Complaints', 'Contact'].map((t) => `<div style="display: flex; flex-direction: column; gap: 6px;">${h2(t)}${p(t === 'A study on the game' ? 'New accounts start with the game on or off at random, so we can check it helps. You can switch it in Settings any time.' : 'The owner’s text goes here, in short paragraphs.', 'font-size: 15px; line-height: 1.55;')}</div>`).join('')}
  `, { nav: 'More', navItems: NAV }),
};
const privacyStates = {
  file: 'P3-PrivacyStates.dc.html', title: 'Privacy and the notice: every state', w: 1200, h: 900, row: 3,
  body: board('Privacy', 'Request #195. P3-Privacy and P3-PrivacyNotice. The notice text is the owner’s and the lawyer’s; the layout and its strings are here.', [
    slice('a', 'The notice', rules(['Headings: What we store · Why · Who can see it · How long we keep it · A study on the game · Your rights · Complaints (with the Commission’s site, opening in a new tab) · Contact. A 640px reading column, 15/1.55 text, no images. Kicker “Version 1 · last updated 7 Jan 2027”. Document title “Privacy notice · GritHouse”. Reachable signed out (Sign in and Create account footers). Prints as plain text (no special print styles).']), ''),
    slice('b', 'Consent switches', `${L.toggle('Keep my mood', true, { desc: 'Given 7 Jan 2027. Turning this off deletes your mood history.' })}${L.toggle('Keep my journal', false, { desc: 'Not given. Asked the first time you open the journal.' })}`, 'On: “Given &lt;date&gt;. Turning this off deletes your … history.” Off: “Not given.” + how it’s asked. Mood off→on: the consent sheet. On→off: the confirm of #194f. Busy: the switch shows its new state with “Saving…” as its description; failed: it goes back with “Couldn’t save. Try again.”'),
    slice('c', 'Layout', rules(['Sections: Consent, Your data, then the inactivity line. Laptop: the 720px Settings column, Help at the title row’s end. 320px at 200%: switches drop under their text below 15.5em.']), ''),
    slice('d', 'Export', rules(['“Export everything” opens Settings › Export (P1-ExportStates), Back “Privacy”.']), ''),
    slice('e', 'Inactivity line', rules(['“Accounts unused for 24 months are deleted, after warning emails 30 and 7 days before. Last active: today.” Inside a warning window: “This account is due to be deleted on 3 Mar 2027. Opening the app keeps it: it now stays.” (#197).']), ''),
    slice('f', 'Signed out', rules(['Only the notice; no Privacy page.']), ''),
    slice('g', 'No data summary', rules(['None: Export is the full answer.']), ''),
    slice('h', 'Ways in', rules(['Settings › Your data › Privacy (Back “Settings”); About and support › Privacy (Back “About and support”); the notice from Sign in’s footer (Back “Sign in”). One page each.']), ''),
    slice('i', 'Help', rules(['<b>What is stored?</b> Only what you enter, and your email. See the privacy notice.', '<b>Who can read my journal?</b> No one but you: it’s encrypted with your passphrase before it leaves this device.']), ''),
  ]),
};

// ---------- #196 delete ----------
const deleteStates = {
  file: 'P3-DeleteStates.dc.html', title: 'Delete account: every state', w: 1200, h: 1100, row: 4,
  body: board('Delete account', 'Request #196. P3-DeleteAccount with these states. Focus starts on the H1. Destructive: Primary style, explicit words, never red; “Keep my account” is the text link.', [
    slice('a', 'The field', `${textField('Type DELETE to confirm', 'delete', { id: 'dl1' })}`, 'Case doesn’t matter (“delete” works); spaces at the ends are trimmed. Until it matches, the Primary is `aria-disabled` and a tap says “Type DELETE first.” under the field.'),
    slice('b', 'Busy and failed', rules(['Busy: “Deleting…”, `aria-busy`, Back and the link inactive. Couldn’t reach the server: “Nothing was deleted. Try again.” with the Primary back. Offline: a banner above the field from the start, “Deleting needs a connection.”, Primary disabled. Partial failure (account gone, a later step failed): treated as deleted; the server finishes it.']), ''),
    slice('c', 'Confirm it’s you', rules(['Last sign-in over 24 hours ago: the Primary reads “Email me a link to confirm”, then a Check your email screen titled “Confirm it’s you”. The link returns to this page signed in afresh with DELETE kept, and the Primary reads “Delete my account”.']), ''),
    slice('d', 'Export first', rules(['Opens Export (Back “Delete account”); coming back keeps the typed word and shows toast “Export saved”.']), ''),
    slice('e', 'Done', `${h2('Your account is deleted.')}${p('Everything is gone from every device and our database. Backups clear within 35 days.', 'font-size: 14px;')}${L.btnPrimary('Back to sign in', { ic: null })}`, 'Shown at once, no sign-in flash; tab title “Account deleted”. This device: local database, caches and service worker cleared, push unsubscribed, the stored email forgotten (said in “from every device”).'),
    slice('f', 'Another device', `${h2('This account was deleted.')}${p('This device still has a copy, which may include changes that never synced. Export it before it’s cleared?', 'font-size: 14px;')}${L.btnSecondary('Export this device’s copy', { ic: 'download' })}${L.btnPrimary('Done', { ic: null })}`, 'At its next sync. Done wipes this device and shows Sign in.'),
    slice('g', 'What goes when', table(['When', 'What'], [['Right away', 'Habits, goals, check-ins, mood, journal, tasks, lists, settings, reminders, consent records and any feedback with your reply email, from every device and our database.'], ['Within 35 days', 'Copies in encrypted backups.'], ['Not affected', 'Nothing. There is no one else’s data in your account.']])),
    slice('h', 'Laptop, large text', rules(['Laptop: a 640px column. 320px at 200%: the label column (110px) drops above its text below 15.5em.']), ''),
    slice('i', 'Help', rules(['<b>Can I get it back?</b> No. Export first if you might want your data.', '<b>What about backups?</b> They clear within 35 days and can’t be restored from.']), ''),
  ]),
};

// ---------- #197 inactive ----------
const inactive = {
  file: 'P3-InactiveStates.dc.html', title: 'Inactive accounts: mails and notices', w: 1200, h: 1040, row: 4,
  body: board('Inactive accounts', 'Request #197. Active = any device signed in and syncing (owner). Two mails, 30 and 7 days before; signing in or opening the app keeps the account.', [
    slice('a', 'Warning mail (30 days)', mail(`<div style="font-size: 18px; font-weight: 800; border-bottom: 2px solid #111111; padding-bottom: 10px;">GritHouse</div><div style="font-size: 20px; font-weight: 800;">Your account will be deleted on 3 March 2027</div><div>It hasn’t been used for nearly two years. To keep it, sign in once before then. To keep a copy of your data, sign in and use Settings › Export.</div><div style="background: #111111; color: #F4F2EE; padding: 12px 16px; font-weight: 700; text-align: center;">Keep my account</div><div style="font-size: 13px; color: #5E5E5E;">If you do nothing, everything is deleted on 3 March 2027.</div>`, 330), 'Subject: “Your GritHouse account will be deleted on 3 March 2027”. The 7-day mail: subject “…in 7 days”, same body. Plain-text part, no images, no tracking.'),
    slice('a', 'Keep my account', rules(['The button is a sign-in link (the normal sign-in mail flow, from this mail): it opens “Your account stays.” with “Go to Today”. If the browser isn’t the one that asked, it’s the normal sign-in.']), ''),
    slice('b', 'Opening without the mail', `${L.banner('check', 'Your account was due to be deleted on 3 March. It stays now.')}`, 'Once, on Today, after a sync inside a warning window. Plain banner, dismissable.'),
    slice('c', 'An idle device', rules(['None: a device that syncs is active, so it can’t reach the window.']), ''),
    slice('d', 'Too late', rules(['After deletion the address is unknown: Sign in behaves as for any unknown address (#191l). No “deleted for inactivity” message (it would tell that the address had an account).']), ''),
    slice('e', 'Privacy line', rules(['As #195e.']), ''),
    slice('f', 'Help', rules(['<b>Why would my account be deleted?</b> After 24 months with no use, with emails 30 and 7 days before.', '<b>What counts as using it?</b> Opening the app on any signed-in device.']), ''),
  ]),
};

// ---------- #198 feedback ----------
const feedbackStates = {
  file: 'P3-FeedbackStates.dc.html', title: 'Feedback and support: every state', w: 1200, h: 940, row: 4,
  body: board('Feedback and support', 'Request #198. P3-Feedback and P3-Support. Stored: the message, the app version and the optional reply email. No account id (the plan’s list).', [
    slice('a', 'Empty and limit', `${errLine('Write a message first.')}${small('2,000 characters; the counter shows from 1,700: “1,740 of 2,000”.')}`, 'On Send with nothing typed: the error under the field, focus to it.'),
    slice('a', 'Sending and sent', `${h2('Thanks. We read every message.')}${L.btnPrimary('Back to More', { ic: null })}`, 'Sending: “Sending…”. Sent: the form is replaced by this, the draft cleared.'),
    slice('a', 'Failed, offline, limit', rules(['Offline: “You’re offline. Your message is kept here; send it when you’re back.” (the draft stays in this browser). Server failed: “Couldn’t send. Try again.” Rate limit (5 an hour): “That’s a few in a row. Try again in an hour.”', 'Reply email invalid: the Sign in wording. Leaving with text typed: the unsaved-input warning; the draft is also kept for next time.']), ''),
    slice('b', 'Signed out', rules(['Works signed out: Sign in’s footer has “Send feedback”. Same form.']), ''),
    slice('c', 'One box', rules(['No category.']), ''),
    slice('d', 'Laptop, 320px', rules(['A 640px column, Help at the title row’s end. 320px at 200%: as drawn, one column.']), ''),
    slice('e', 'Support', rules(['“Buy me a coffee” opens buymeacoffee.com in a new tab (`rel="noopener"`), with “Opens Buy Me a Coffee in a new tab.” Offline: the button stays and the line reads “You’re offline: it opens when you’re back online.” The version comes from the build (`__APP_VERSION__`); a “Copy” button beside it copies “GritHouse 1.0.0” with toast “Copied”. No CSP change (a link, not a fetch).']), ''),
    slice('f', 'Entry points', rules(['More › Help and feedback › Send feedback and About and support; Support links to both feedback and Privacy.']), ''),
    slice('g', 'No nags', rules(['The coffee box on Support is the only money anywhere. Nothing prompts for it.']), ''),
    slice('h', 'Help', rules(['<b>Who reads feedback?</b> The person who builds GritHouse.', '<b>Do I need an email?</b> No. Add one only if you want a reply.']), ''),
  ]),
};

module.exports = [p3Rules, signUpErr, checkEmailCode, emailBoard, onboardStates, journalConsent, consentStates, notice, privacyStates, deleteStates, inactive, feedbackStates];

function mail(inner, w = 360) {
  return `<div style="width: ${w}px; max-width: 100%; border: 1px solid ${c('rule')}; background: #FFFFFF; color: #111111; padding: 24px; box-sizing: border-box; display: flex; flex-direction: column; gap: 16px; font-size: 15px; line-height: 1.5;">${inner}</div>`;
}
