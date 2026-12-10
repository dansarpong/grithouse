// Answers to design requests #185–#190 (M14 names, week start, mood words, journal tags, Trends, final More). Rows 23–25 of the Phase 2 page.
const L = require('./lib.js');
const { c, icon, label, LABEL, h1, h2, p, small, sectionHead, phone, topBar } = L;
const { slice, rules, board, boardRows, toast2, frame, table, textField, lapPage, SIDE_P2 } = require('./answers.js');
const NAV = L.NAV_P2;

const resetBtn = (n) => `<button aria-label="Reset ${n}" style="min-height: 44px; padding: 0 4px; border: 0; background: transparent; color: ${c('ink')}; font-size: 13px; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; flex-shrink: 0;">Reset</button>`;
const nameRow = (lbl, value, def, id, { err = '', count = '' } = {}) => `<div style="display: flex; align-items: flex-end; gap: 8px; flex-wrap: wrap;"><div style="flex: 1 1 12em; min-width: 0;">${textField(lbl, value, { id, hint: err ? '' : `Default: ${def}`, err, count })}</div>${value !== def ? resetBtn(lbl) : ''}</div>`;

// ---------- #185 names ----------
const hubName = {
  file: 'P2-NamesHub.dc.html', title: 'Hub name', w: 390, h: 844, row: 23,
  body: phone(`
    ${topBar('Appearance and names', { back: 'P2-AppearanceM14.dc.html' })}
    ${h1('Hub name', 40)}
    ${textField('Hub name', 'Base camp', { id: 'hn', hint: 'Shown at the top of every screen. Up to 30 characters.', count: '' })}
    ${small('Empty brings back “GritHouse”.')}
    ${L.btnPrimary('Save', { ic: null })}
  `, { nav: 'More', navItems: NAV }),
};
const tabNames = {
  file: 'P2-NamesTabs.dc.html', title: 'Tab names', w: 390, h: 1000, row: 23,
  body: phone(`
    ${topBar('Appearance and names', { back: 'P2-AppearanceM14.dc.html' })}
    ${h1('Tab names', 40)}
    ${p('Used for the tab, the screen’s title and the browser tab. Up to 16 characters each; empty brings back the default.', 'font-size: 14px;')}
    ${nameRow('Today', 'Base', 'Today', 'tn1')}
    ${nameRow('Goals', 'Goals', 'Goals', 'tn2')}
    ${nameRow('Tasks', 'To do', 'Tasks', 'tn3')}
    ${nameRow('Journal', 'Journal', 'Journal', 'tn4')}
    ${nameRow('More', 'More', 'More', 'tn5')}
    ${L.btnPrimary('Save', { ic: null })}
    ${L.btnText('Reset all names')}
  `, { nav: 'More', navItems: NAV }),
};
const levelNames = {
  file: 'P2-NamesLevels.dc.html', title: 'Level names', w: 390, h: 1000, row: 23,
  body: phone(`
    ${topBar('Appearance and names', { back: 'P2-AppearanceM14.dc.html' })}
    ${h1('Level names', 40)}
    ${p('One name for each band of levels. Up to 20 characters each.', 'font-size: 14px;')}
    ${nameRow('Levels 1–2', 'Starter', 'Starter', 'ln1')}
    ${nameRow('Levels 3–4', 'Regular', 'Regular', 'ln2')}
    ${nameRow('Levels 5–6', 'Finding my feet', 'Steady', 'ln3')}
    ${nameRow('Levels 7–9', 'Consistent', 'Consistent', 'ln4')}
    ${nameRow('Level 10 and up', 'Seasoned', 'Seasoned', 'ln5')}
    ${L.btnPrimary('Save', { ic: null })}
  `, { nav: 'More', navItems: NAV }),
};
const namesBoard = {
  file: 'P2-NamesStates.dc.html', title: 'Names: every state', w: 1200, h: 740, row: 23,
  body: board('Names', 'Request #185. Phone P2-NamesHub, P2-NamesTabs, P2-NamesLevels; laptop: the same pages in the 720px Settings column. Each is a page with Save; Back with unsaved changes asks as every editor does.', [
    slice('a', 'Limits and text', `${nameRow('Today', 'My very own base', 'Today', 'nx1', { err: 'Up to 16 characters.' })}`, 'Hub 30 (the column allows 100), tabs 16, levels 20; the counter “N / max” shows from 85%, as Capture’s. Spaces at the ends are trimmed; empty = default. Emoji and any script are allowed and shown as typed; text direction follows the text (`dir="auto"`). A word too long for a line breaks only when wider than the screen (the 17vw cap of P1-GameLargeText).'),
    slice('b', 'Where the hub name shows', rules(['The top bar’s wordmark on every screen and the laptop sidebar head; a long name wraps at a space, never cut (#239). The document title: “Today · Base camp”. Not on signed-out screens, emails or the installed app’s name (they say GritHouse).']), ''),
    slice('c', 'Tab names', rules(['The five tabs. Each row has its default as the hint and a Reset when changed; “Reset all names” under Save (Undo toast). Help and every sentence keep the default words (“Back on Today” stays).']), ''),
    slice('d', 'Level names', rules(['Five bands (#180g). The Level-up screen’s name (28/800) wraps; the level card and line wrap it at a space too, never cut (#239).']), ''),
    slice('e', 'Saving, two devices', `${toast2('Names saved', '', { undo: true })}`, 'Save writes, the toast has Undo. Failed: “Couldn’t save. Try again.”, fields kept. The tab names are one key and the level names one key: the later save wins as a whole; no warning.'),
    slice('f', 'Help', rules(['<b>Can I rename Today?</b> Yes, in Appearance and names › Tab names. Help keeps the usual names.', '<b>What if I clear a name?</b> The default comes back.']), ''),
  ]),
};

// ---------- #186 week start ----------
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const radio = (t, on, i) => `<label style="display: flex; align-items: center; gap: 12px; min-height: 52px; ${i < 6 ? `border-bottom: 1px solid ${c('rule')};` : ''} font-size: 15px; font-weight: ${on ? 700 : 500};"><span style="width: 22px; height: 22px; border: 2px solid ${c('ink')}; border-radius: 50%; display: flex; align-items: center; justify-content: center;">${on ? `<span style="width: 10px; height: 10px; border-radius: 50%; background: ${c('ink')};"></span>` : ''}</span>${t}</label>`;
const weekStart = {
  file: 'P2-WeekStart.dc.html', title: 'Week starts on', w: 390, h: 1000, row: 23,
  body: phone(`
    ${topBar('Appearance and names', { back: 'P2-AppearanceM14.dc.html' })}
    ${h1('Week starts on', 40)}
    ${p('Weeks, weekly targets, area scores and quests start on this day.', 'font-size: 14px;')}
    <div role="radiogroup" aria-label="Week starts on" style="display: flex; flex-direction: column;">${DAYS.map((d, i) => radio(d, i === 6, i)).join('')}</div>
    <div style="border: 2px solid ${c('ink')}; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px;"><span style="font-size: 14px; font-weight: 700;">From Sunday 13 December</span><span style="font-size: 14px; line-height: 1.45;">This week ends early, on Saturday, and counts as a short week. Past weeks don’t change.</span></div>
    ${L.btnPrimary('Start weeks on Sunday', { ic: null })}
  `, { nav: 'More', navItems: NAV }),
};
const weekBoard = {
  file: 'P2-WeekStartStates.dc.html', title: 'Week start: what follows it', w: 1200, h: 1300, row: 23,
  body: board('Week start', 'Requests #186, #221–#223. Owner: past weeks keep the start they had; a change applies from the next chosen day. Stored as a dated list in `prefs.week_starts` ([from, day]) beside `week_start`, read like a habit’s schedule versions.', [
    slice('a', 'The short week', rules(['Saved on Wed 9 Dec, Sunday chosen: the Monday week ends on Sat 12 Dec (6 days), and weeks run Sunday to Saturday from Sun 13 Dec. The short week is judged as a goal’s cut week: a times-a-week target is capped by the days in it; set days and daily count their due days. Its week bonus, perfect week and area scores follow that. Nothing before it changes; XP never drops.', 'Choosing the day the current week already started on changes nothing (the button stays disabled).']), ''),
    slice('b', 'What follows it', rules(['Weekly targets and “N times a week”, the +50 week bonus, Consistency goals’ weeks, area scores (“resets every Sunday”), perfect weeks and freezes, quests, Results’ weeks, Trends’ week bars, the Sunday review (now “the week’s last day”, at 19:00), and the week-review XP.', 'Unchanged: the 7-day logging window, the week strip (the 7 days ending on the day picked), reminders (per day).']), ''),
    slice('d', 'The picker', rules(['A page of seven radios (P2-WeekStart). Choosing another day shows the box “From &lt;day date&gt;” with the effect, and the Primary “Start weeks on &lt;day&gt;” (disabled while the current start is chosen). After saving: toast “Weeks now start on Sunday” (no Undo: choose again to change). Failed: “Couldn’t save. Try again.” Two devices: the later change wins; both are in the dated list, so each device judges every week the same way.']), ''),
    slice('e', 'Strings', table(['Was', 'Becomes'], [['“resets every Monday”', '“resets every &lt;first day&gt;”'], ['Results “This week” on Sunday', 'on the week’s last day'], ['Sunday review banner and nudge', '“Your week is ready to review” on the last day'], ['Quests “ends Sunday”', '“ends &lt;last day&gt;”'], ['“Week 49”', '“7–13 Dec” (no week numbers anywhere)']])),
    slice('221a', 'No short week inside this one', `<div style="border: 2px solid ${c('ink')}; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px;"><span style="font-size: 14px; font-weight: 700;">From Monday 14 December</span><span style="font-size: 14px; line-height: 1.45;">This week ends as usual, on Saturday. Sunday 13 December is a one-day week on its own. Past weeks don’t change.</span></div>`, 'Sunday weeks, Monday chosen on Wed 9 Dec. The new day’s first date stays the next one; the days left between the current week’s end and it are one short week, judged as in (a). Two days or more: “Sunday 13 to Monday 14 December is a short week on its own.”'),
    slice('221b', 'A change waiting to begin', `<div style="border: 2px solid ${c('ink')}; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px;"><span style="font-size: 14px; font-weight: 700;">Weeks keep starting on Monday</span><span style="font-size: 14px; line-height: 1.45;">The change to Sunday from 13 December is cancelled.</span></div>${L.btnPrimary('Keep weeks starting on Monday', { ic: null })}`, 'While a change is saved but not begun, the page opens on the pending day with its box and no button. Choosing the current start shows this box and button; saving removes the pending entry. Toast “Weeks still start on Monday” (no Undo). Choosing a third day replaces the pending one. Appearance’s row value: “Monday · Sunday from 13 Dec” (joins the subline below 15.5em).'),
    slice('222', 'Strings with no day in them', table(['Was', 'Becomes'], [['Help “Weeks run Monday to Sunday.”', '“A week starts on the day set in Week starts on (Monday unless you change it).”'], ['Help “4 ticks between Monday and Sunday”', '“4 ticks in one week”'], ['Help “When does a week end? Sunday night. The review is ready on Sunday.”', '“At midnight on its last day, the day before your week starts. The review is ready on that last day.”'], ['Area help “It starts again each Monday.”', '“It starts again each week.”'], ['Reminders Weekly “Sundays · …”', '“&lt;Last day&gt;s · “Your week is ready to review.”” (the start in force today)']])),
    slice('223', 'Run grid, short week', rules(['As built: the short week’s row keeps 7 columns; its missing days are blank squares at the end, the same as days outside the goal. Rows are always weeks, so after the change the columns follow the new start.', 'No visible marker or legend line. The grid’s label adds one sentence while a short week is among the 8: “The week of 7 Dec has 6 days: the week start changed.”']), ''),
    slice('f', 'Help', rules(['<b>Can my week start on Sunday?</b> Yes: Appearance and names › Week starts on. It applies from that day on; the week in progress ends early and past weeks stay as they were.']), ''),
  ]),
};

// ---------- #187 mood words ----------
const MOOD = ['Rough', 'Low', 'Okay', 'Good', 'Great'];
const ENERGY = ['Drained', 'Low', 'Steady', 'Good', 'High'];
const moodWords = {
  file: 'P2-MoodWords.dc.html', title: 'Mood words', w: 390, h: 1620, row: 24,
  body: phone(`
    ${topBar('Appearance and names', { back: 'P2-AppearanceM14.dc.html' })}
    ${h1('Mood words', 40)}
    ${p('The scale stays 1 to 5. Up to 10 characters each. Past days show the new words.', 'font-size: 14px;')}
    ${L.moodRow(-1, { title: 'Preview' }).replace('Good', 'Fine')}
    ${sectionHead('Mood')}
    ${MOOD.map((w, i) => nameRow(String(i + 1), i === 3 ? 'Fine' : w, w, 'mw' + i)).join('')}
    ${sectionHead('Energy')}
    ${ENERGY.map((w, i) => nameRow(String(i + 1), w, w, 'ew' + i)).join('')}
    ${L.btnPrimary('Save', { ic: null })}
  `, { nav: 'More', navItems: NAV }),
};
const moodBoard = {
  file: 'P2-MoodWordsStates.dc.html', title: 'Mood words: every state', w: 1200, h: 780, row: 24,
  body: board('Mood words', 'Request #187. Owner: the words only; five points, mood and energy. One `prefs.mood_words` key: {mood: [5], energy: [5]}, null for a default.', [
    slice('b', 'Validation', `${nameRow('2', 'Low', 'Low', 'mx1', { err: 'Each word needs to be different.' })}`, 'Empty: the default comes back. 10 characters (five fit a 320px row at 100%); more is stopped at 10 with the counter. Duplicates within mood (or within energy): “Each word needs to be different.” on the later one.'),
    slice('c', 'Everywhere', rules(['The mood row, the Mood saved sheet (“Mood saved: Fine”), the energy sheet, Results’ mood line, Trends’ axis ends (“Rough” at 1, “Great” at 5), and accessible names (“4, Fine”). The export keeps numbers.']), ''),
    slice('d', 'Past days', rules(['Values are numbers, so past days show the new words. The page says so in its first line.']), ''),
    slice('e', '320px at 200%', rules(['The five buttons stack (P1-SegmentedReflow) with the number before the word on one line.']), ''),
    slice('f', 'Saving', `${toast2('Mood words saved', '', { undo: true })}`, 'Failed: “Couldn’t save. Try again.”, fields kept. “Reset” per row; no reset-all (Undo covers it).'),
    slice('g', 'No consent (P3)', rules(['With mood off by consent the row “Mood words” is left out of Appearance and names.']), ''),
    slice('h', 'Help', rules(['<b>Can I change the mood words?</b> Yes, in Appearance and names › Mood words. The scale stays 1 to 5.']), ''),
  ]),
};

// ---------- #188 journal tags ----------
const tagRow = (t, n, last) => `<div style="display: flex; align-items: center; gap: 12px; min-height: 52px; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`}"><span style="flex-grow: 1; font-size: 15px; font-weight: 600;">${t}</span><span class="num" style="font-size: 13px; color: ${c('muted')};">${n} ${n === 1 ? 'entry' : 'entries'}</span><button style="min-height: 44px; padding: 0 6px; border: 0; background: transparent; color: ${c('ink')}; font-size: 13px; font-weight: 600; text-decoration: underline; text-underline-offset: 3px;">Rename</button><button aria-label="Remove ${t} from every entry" style="width: 44px; height: 44px; border: 0; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center;">${icon('trash', 18, 2)}</button></div>`;
const tags = {
  file: 'P2-TagsM14.dc.html', title: 'Journal tags · M14', w: 390, h: 900, row: 24,
  body: phone(`
    ${topBar('Appearance and names', { back: 'P2-AppearanceM14.dc.html' })}
    ${h1('Journal tags', 40)}
    ${p('The tags your entries use, A to Z. Add a tag in an entry.', 'font-size: 14px;')}
    <div style="display: flex; flex-direction: column;">${[['family', 9], ['gratitude', 14], ['health', 6], ['ideas', 3], ['travel', 1], ['work', 22]].map(([t, n], i, a) => tagRow(t, n, i === a.length - 1)).join('')}</div>
  `, { nav: 'More', navItems: NAV }),
};
const tagsBoard = {
  file: 'P2-JournalTagsStates.dc.html', title: 'Journal tags: every state', w: 1200, h: 1260, row: 24,
  body: board('Journal tags', 'Requests #188, #220. Tags are inside each entry’s encryption (#123): no tag list is stored in the clear. So there is no separate list: this screen lists the tags the entries use, read after unlock, and changes them in the entries.', [
    slice('a', 'The list', rules(['Tags in use, A to Z, with their entry count. No add (a tag is made by typing it in an entry), no reorder, no default set. Limits stay: 30 characters, 10 per entry. Locked journal: the page shows the unlock screen first; Appearance’s row value reads “Locked” instead of the count.']), ''),
    slice('b', 'Picker and filter', rules(['The entry editor suggests these tags as the user types; the list’s filter offers them. Nothing else changes.']), ''),
    slice('c', 'Rename', `${textField('Rename “work”', 'job', { id: 'tg-r', hint: 'Updates 22 entries.' })}`, 'A sheet with the field and “Rename”. It re-encrypts each tagged entry (as a passphrase change does, in batches, with “Updating 22 entries…” and a bar). Interrupted: the next unlock finishes it. Renaming onto an existing tag merges them. Entries edited elsewhere meanwhile keep their text; a tag added elsewhere with the old name is renamed on the next pass.'),
    slice('c', 'Remove', `${toast2('Removed “travel” from 1 entry', '', { undo: true })}`, 'The trash button removes the tag from every entry after a confirm sheet: “Remove travel from 1 entry? The entries stay.” Primary “Remove tag”. Undo puts it back.'),
    slice('d', 'Large text, laptop', rules(['Rows wrap: the count goes under the tag below 15.5em. Laptop: the 720px column.']), ''),
    slice('e', 'Failure', rules(['A failed write stops and offers “Finish” (as the passphrase change); nothing half-renamed is shown as done.']), ''),
    slice('220a', 'No tags yet', `${p('No entry has a tag yet.', `font-size: 14px; color: ${c('muted')};`)}`, 'Under the intro line, which stays. No rows. Appearance’s row value reads “None” (unlocked); “Locked” while locked.'),
    slice('220b', 'Unfinished change', `${L.banner('alert', 'Your tag change didn’t finish: 14 of 22 entries updated.', { action: 'Finish' })}`, 'Same banner after an interruption or a failed write, for rename, removal and an Undo. While it runs, rename and removal both read “Updating 22 entries…” with the bar. Done: the toast of the change, without Undo.'),
    slice('220c', 'Rename sheet', `${h2('Rename tag')}${textField('Rename “work”', '', { id: 'tg-r2', hint: '', err: 'Type a new name.' })}${small('One entry: “Updates 1 entry.”')}`, 'Title “Rename tag”. Rename is never disabled: empty shows “Type a new name.” under the field; unchanged (ends’ spaces ignored) closes the sheet and writes nothing.'),
    slice('220d', 'Undo fails', `${L.toastError('Couldn’t put “travel” back', 'Finish it from the banner on this page.')}`, 'Error toast, stays until closed; the 220b banner then shows. Never silent.'),
    slice('f', 'Help', rules(['<b>How do I rename a tag?</b> Appearance and names › Journal tags. Every entry with it is updated on this device and synced, still encrypted.']), ''),
  ]),
};

// ---------- #189 trends ----------
const bars = (vals, max, { cur = true, gaps = [] } = {}) => `<div aria-hidden="true" style="height: 88px; display: grid; grid-template-columns: repeat(${vals.length}, minmax(0, 1fr)); gap: ${vals.length > 20 ? 2 : 3}px; align-items: end; border-bottom: 2px solid ${c('ink')};">${vals.map((v, i) => gaps.includes(i) ? `<div style="height: 0; border-top: 2px dotted ${c('muted')};"></div>` : (cur && i === vals.length - 1 ? `<div style="height: ${Math.round(v / max * 88)}px; box-sizing: border-box; border: 2px solid ${c('signal')}; border-bottom: 0; background: ${c('track')};"></div>` : `<div style="height: ${Math.round(v / max * 88)}px; background: ${c('ink')};"></div>`)).join('')}</div>`;
const chart = (title, unit, vals, max, ends, opts = {}) => `<figure style="margin: 0; display: flex; flex-direction: column; gap: 8px;">
  ${sectionHead(title, unit)}
  <div role="img" aria-label="${opts.alt || title}">${bars(vals, max, opts)}</div>
  <div class="num" style="display: flex; justify-content: space-between; font-size: 11px; color: ${c('muted')};"><span>${ends[0]}</span><span>${ends[1]}</span></div>
  <button aria-expanded="false" style="align-self: flex-start; min-height: 44px; padding: 0; border: 0; background: transparent; color: ${c('ink')}; font-size: 13px; font-weight: 600; text-decoration: underline; text-underline-offset: 3px;">Show as table</button>
</figure>`;
const W12 = [2, 3, 3, 1, 4, 3, 4, 2, 3, 4, 4, 3];
const C12 = [18, 22, 25, 12, 27, 24, 28, 15, 23, 29, 30, 26];
const trends = {
  file: 'P2-TrendsM14.dc.html', title: 'Trends · final', w: 390, h: 1080, row: 24,
  body: phone(`
    ${topBar('More', { back: 'P2-MoreFinal.dc.html' })}
    ${h1('Trends', 44)}
    ${L.segmented(['12 weeks', '6 months', 'Year'], 0, { compact: true })}
    ${chart('Weekly targets hit', 'of 5 habits', W12, 5, ['21 Sep', 'This week, so far'], { alt: 'Weekly targets hit, last 12 weeks: between 1 and 4 of 5; this week 3 so far.' })}
    ${chart('Check-ins per week', 'ticks', C12, 35, ['21 Sep', 'This week, so far'], { alt: 'Check-ins per week, last 12 weeks: between 12 and 30; this week 26 so far.' })}
    ${chart('Mood, weekly average', 'Rough 1 – Great 5', [3.2, 3.5, 3.6, 2.8, 3.9, 3.7, 4.0, 3.0, 3.6, 4.1, 4.2, 4.0], 5, ['21 Sep', 'This week, so far'], { alt: 'Mood weekly average, last 12 weeks: between 2.8 and 4.2; this week 4.0 so far.' })}
  `, { nav: 'More', navItems: NAV }),
};
const lapTrends = {
  file: 'L2-Trends.dc.html', title: 'Trends · laptop, 6 months', w: 1280, h: 900, row: 24, expand: true,
  body: lapPage('Trends', SIDE_P2, `
    ${L.lapHead('', 'Trends', `<div style="width: 320px;">${L.segmented(['12 weeks', '6 months', 'Year'], 1, { compact: true })}</div>`)}
    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(20em, 1fr)); gap: 32px;">
      ${chart('Weekly targets hit', 'of 5 habits', [3, 2, 4, 3, 3, 4, 2, 3, 1, 4, 4, 3, 2, 3, 3, 1, 4, 3, 4, 2, 3, 4, 4, 3, 4, 3], 5, ['15 Jun', 'This week, so far'], { gaps: [8] })}
      ${chart('Check-ins per week', 'ticks', [20, 18, 26, 22, 21, 27, 14, 22, 0, 25, 28, 24, 18, 22, 25, 12, 27, 24, 28, 15, 23, 29, 30, 26, 27, 26], 35, ['15 Jun', 'This week, so far'], { gaps: [8] })}
    </div>
    ${small('On laptop a bar shows its value on hover and on focus inside the table view; the table is the full record.')}
  `),
};
const trendsBoard = {
  file: 'P2-TrendsStates.dc.html', title: 'Trends: ranges, values, states', w: 1200, h: 1560, row: 25,
  body: board('Trends', 'Requests #189, #219. Three charts, the whole scope (no per-habit or per-area charts). Derived from the log, never stored. Signal is only the current period’s outline.', [
    slice('a', 'Ranges', rules(['12 weeks: 12 week bars. 6 months: 26 week bars (2px gaps; fits 320px at 9px a bar). Year: 12 month bars: targets hit as a share of targets due that month (0–100%), check-ins per month, mood monthly average. Axis ends: first period’s date, “This week, so far” / “This month, so far”.']), ''),
    slice('b', 'Laptop', rules(['L2-Trends: a sidebar item (lower group), charts two across (20em min), the range control in the title row before Help.']), ''),
    slice('c', 'Values', table(['Week', 'Targets hit'], [['Week of 21 Sep', '2 of 5'], ['Week of 28 Sep', '3 of 5'], ['Week of 5 Oct', 'Nothing due'], ['This week, so far', '3 of 5']]), '“Show as table” under each chart opens this table in place (“Hide table”); it is the accessible record. The chart is one `role="img"` with a summary (min, max, the current period). A tap on a bar shows its row as a line above the chart (pointer only; bars aren’t tab stops).'),
    slice('d', 'Empty and partial', rules(['Under one full week: “Trends start after your first full week.” and no charts. Partial history: bars only from the first week with a habit; earlier columns are absent (the chart starts there). A week with nothing due: a dotted base, “Nothing due” in the table, never a zero bar. Loading: TitleOnly; error: DataError.']), ''),
    slice('e', 'No insight line', rules(['“Higher in weeks with 3 workouts.” is dropped: no rule makes it trustworthy at this sample size.']), ''),
    slice('f', 'Mood chart', rules(['Left out with mood off by consent (P3) or fewer than 2 weeks with mood. The unit line uses the custom words: “Rough 1 – Great 5”.']), ''),
    slice('g', 'Weeks, current bar', rules(['Weeks follow the week start (#186). The current period is drawn as a track-filled bar with a 2px signal outline, and labelled “so far”: not final.']), ''),
    slice('h', 'Game Off', rules(['Nothing changes.']), ''),
    slice('i', 'Accents and dark', rules(['Bars are ink; the current outline is the accent in force (all four pass 3:1 against paper and track in both themes, P2-AppearanceStates).']), ''),
    slice('j', '320px at 200%', rules(['Charts keep full width; the unit line wraps under the title; axis labels shrink to the two ends only. The range control stacks.']), ''),
    slice('219a', 'Year', rules(['Titles “Monthly targets hit” (unit “% of targets due”), “Check-ins per month” (“ticks”), “Mood, monthly average” (the words, as weekly). Alt: “Monthly targets hit, last 12 months: between 40% and 85%; this month 70% so far.”']), ''),
    slice('219b', 'Axis start', rules(['12 weeks and 6 months: the first week’s date, “15 Jun”. Year: the first month and year, “Jan 2026”. End: “This week, so far” / “This month, so far”.']), ''),
    slice('219c', 'Every chart has a table', table(['Month', 'Targets hit'], [['September 2026', '70% · 14 of 20'], ['October 2026', 'Nothing due'], ['This month, so far', '65% · 13 of 20']]), 'Every chart, every range. Weeks: “Week of 21 Sep”; months: “September 2026”; current: “… so far”. Columns: Week|Month with “Targets hit” (“2 of 5”), “Check-ins” (“18”), “Average mood” (“3.5”). No due habit: “Nothing due”; no mood that period: “No mood logged”.'),
    slice('219d', 'Tapped bar', rules(['The row’s label and value with its unit: “Week of 21 Sep · 2 of 5”, “Week of 21 Sep · 18 check-ins”, “Week of 21 Sep · mood 3.5”, “September 2026 · 70%”.']), ''),
    slice('219e', 'Range control', rules(['Accessible name “Range” (the segmented group’s label, not shown).']), ''),
    slice('l', 'Help', rules(['<b>What do the bars mean?</b> Each bar is a week (a month in Year): how many weekly targets you hit, how many ticks, your average mood.', '<b>Why is this week’s bar outlined?</b> The week isn’t over yet.']), ''),
  ]),
};

// ---------- #190 More and Settings ----------
const moreFinal = {
  file: 'P2-MoreFinal.dc.html', title: 'More · final', w: 390, h: 1180, row: 25,
  body: phone(`
    ${topBar('GritHouse')}
    ${h1('More', 48)}
    <div style="display: flex; flex-direction: column;">${sectionHead('Progress')}
      ${L.listRow('Weekly results', { ic: 'chart', href: 'P1-Results.dc.html', right: 'Last week' })}
      ${L.listRow('Trends', { ic: 'chart', href: 'P2-TrendsM14.dc.html' })}
      ${L.listRow('Quests', { ic: 'target', href: 'P2-QuestsM12.dc.html', right: '1 of 3' })}
      ${L.listRow('Achievements', { ic: 'trophy', href: 'P2-AchievementsM12.dc.html', right: '5 of 18', last: true })}
    </div>
    <div style="display: flex; flex-direction: column;">${sectionHead('Lists')}
      ${L.listRow('Reading', { ic: 'book', href: 'P2-ListsM13.dc.html', right: '6' })}
      ${L.listRow('Ideas', { ic: 'bulb', href: 'P2-IdeasM13.dc.html', right: '11', last: true })}
    </div>
    <div style="display: flex; flex-direction: column;">${sectionHead('Settings')}
      ${L.listRow('Reminders', { ic: 'bell', href: 'P2-Reminders.dc.html', right: '3 on' })}
      ${L.listRow('Today’s sections', { ic: 'list', href: 'P2-CustomizeM14.dc.html' })}
      ${L.listRow('Appearance and names', { ic: 'palette', href: 'P2-AppearanceM14.dc.html' })}
      ${L.listRow('Game, data and account', { ic: 'gear', href: 'P2-SettingsGame.dc.html', last: true })}
    </div>
    <div style="display: flex; flex-direction: column;">${sectionHead('Help and feedback')}
      ${L.listRow('Send feedback', { ic: 'message', href: 'P3-Feedback.dc.html' })}
      ${L.listRow('About and support', { ic: 'coffee', href: 'P3-Support.dc.html', last: true })}
    </div>
  `, { nav: 'More', navItems: NAV }),
};
const R = (row, sect, route, right, when) => [row, sect, route, right, when];
const moreBoard = {
  file: 'P2-MoreStates.dc.html', title: 'More and Settings: the final structure', w: 1200, h: 1100, row: 25,
  body: boardRows('More and Settings', 'Request #190. Rows appear as features ship and are left out when their module or the game is off, never greyed. Phone P2-MoreFinal.', [
    [1, [slice('a', 'Every row', table(['Row', 'Where', 'Route · title', 'Right text', 'Shown'], [
      R('Weekly results', 'More › Progress', '/results · “Results”', '“This week” / “Last week”', 'Always'),
      R('Trends', 'More › Progress', '/trends · “Trends”', '', 'Always'),
      R('Quests', 'More › Progress', '/quests · “Quests”', '“1 of 3”', 'Game Subtle or Full'),
      R('Achievements', 'More › Progress', '/achievements · “Achievements”', '“5 of 18”', 'Game Subtle or Full'),
      R('Reading, Ideas', 'More › Lists', '/lists/reading, /lists/ideas', 'live, not finished', 'Reading and Ideas on'),
      R('Reminders', 'More › Settings', '/reminders', '“3 on” / “Off”', 'Always'),
      R('Today’s sections', 'More › Settings', '/today/sections', '', 'Always'),
      R('Appearance and names', 'More › Settings', '/appearance', '', 'Always'),
      R('Game, data and account', 'More › Settings', '/settings · “Settings”', '', 'Always'),
      R('Send feedback', 'More › Help and feedback', '/feedback', '', 'P3'),
      R('About and support', 'More › Help and feedback', '/support', '', 'P3'),
      R('Settings page', 'Game · Areas · Your data (Export, Recently deleted, Privacy) · Account (email, Sign out)', '', '', 'Delete account lives on Privacy (P3-Privacy)'),
    ]))]],
    [3, [
      slice('b', 'Right text at 320px', rules(['Below 15.5em a row’s right text becomes its subline (“5 of 18” under “Achievements”).']), ''),
      slice('c', 'Laptop', rules(['Sidebar: Today, Goals, Tasks, Journal; a rule; Results, Trends, Quests, Achievements, Reading and Ideas, Reminders, Settings (each left out when its module or the game is off; no More item, P2-M12Answers 207). Today’s sections and Appearance and names are rows at the top of the laptop Settings page, under “Customize”.']), ''),
      slice('d', 'Phase 3 rows', rules(['Privacy is in Settings › Your data (signed in only). Send feedback and About and support are in More’s last section; signed out, Sign in’s footer links to Privacy notice and Send feedback (P3-SignUpStates).']), ''),
      slice('f', 'Titles and Back', rules(['Document title: “&lt;Page&gt; · &lt;Hub name&gt;”. Back labels: the page they came from (“More”, “Settings”, “Today” for Today’s sections from Today, “Appearance and names” for its sub-pages).']), ''),
      slice('g', 'Help', rules(['<b>What’s in More?</b> Your progress pages, lists, and settings. Pages for parts you’ve turned off aren’t listed.']), ''),
    ]],
  ]),
};

const m14Answers = {
  file: 'P2-M14Answers.dc.html', title: 'M14: gaps met building', w: 1200, h: 1460, row: 23,
  body: board('M14 answers', 'Requests #212–#218, #224. Where it says “as built”, what was built stands.', [
    slice('212a', 'Leaving with changes', `${h2('Leave without saving?')}${p('Your changes on this page will be lost.', 'font-size: 14px;')}${L.btnPrimary('Keep editing', { ic: null })}${L.btnSecondary('Leave')}`, 'Hub name, Tab names, Level names and Mood words: asked when any field differs from what the page opened with (spaces at the ends ignored).'),
    slice('212b', 'Counter', rules(['“N / max” from 85%, as Capture (“14 / 16”). Typing stops at the limit; the counter then reads “16 / 16” and nothing else is said.']), ''),
    slice('212c', 'After Save', rules(['As built: the page stays. Toasts “Hub name saved”, “Names saved” (tabs and levels), “Mood words saved”, each with Undo.']), ''),
    slice('212d', 'Reset all names', `${toast2('Names reset', '', { undo: true })}`, 'Saves at once.'),
    slice('212e', 'Mood words', rules(['The Preview shows the words in force with no button pressed (it isn’t a mood pick; P2-MoodWords now draws it so). After Save it shows the saved words. Typing stops at 10 with “10 / 10”.']), ''),
    slice('213', 'Tab names value', `${L.listRow('Tab names', { right: 'Custom' })}`, '“Default” while every tab has its default name, “Custom” once any differs. Below 15.5em it joins the subline, as every row value.'),
    slice('214', 'Journal switched off', `${toast2('Journal turned off', 'Your entries are kept, locked.', { undo: true })}`, 'With Undo. The words never say “erase” or “delete”.'),
    slice('215', 'Tasks or Journal off elsewhere', rules(['<b>Mixed goal editor:</b> as built, “+ Add a project” is left out while Tasks is off; existing project items stay, read “Tasks are off · still counts” and can be removed.', '<b>Quests:</b> while Tasks is off “Finish 5 tasks” isn’t picked; while Journal is off the journal pair isn’t. A quest already picked this week whose module goes off is left out of the page, the Today card and the count, and still finishes quietly (as with Game Off).', '<b>Reminders:</b> no reminder names tasks or the journal; nothing changes.', '<b>Results and Today:</b> task and journal lines are left out (P2-ModulesM14 e); Tasks due and capture go.']), ''),
    slice('216', 'Journal row in Settings', `${L.listRow('Journal', { right: 'On', last: true })}`, 'Kept, in its own “Journal” section after Areas, phone and laptop. Right text “On” once a passphrase is set, “Off” before. On opens Journal settings (change passphrase, Erase journal; Back “Settings”); Off opens the Journal’s set-passphrase screen. It stays while the Journal module is hidden, so those settings stay reachable.'),
    slice('217', 'Full: “+N today” and the row note', rules(['<b>+N today:</b> every XP whose day is today’s local date: ticks, week bonuses, mood, journal, tasks, quests, the Sunday review. At 0 the part is left out (“1,240 / 1,500 XP”). The card is always about today, whatever day the strip shows.', '<b>Row note:</b> “+15 XP”; with a bonus “+15 XP · target hit +50”; a tick that earns only the bonus “Target hit +50”; nothing when the tap earned nothing. An amount habit shows it on the entry that reached the target only.', '<b>Clears</b> on the next tap anywhere on Today, when the day changes, when leaving Today and when the intensity changes.']), ''),
    slice('218', 'Game not saved', `${L.toastError('Game is still Subtle', 'That change wasn’t saved on this device. Pick it again to try again.')}`, 'Names the level still in force (Off, Subtle or Full). role="alert", close button, no Undo; stays until closed, the control is used again, or another save succeeds (as P1-GameOffStates 05). The control shows that level again, with its line.'),
    slice('224', 'Level line with a name', `${['Level 6 · Steady', 'Level 6 · Slow and steady'].map((n, i) => `<div class="num" style="display: flex; flex-direction: column; gap: 5px; ${i ? 'width: 200px;' : ''}"><div style="display: flex; ${i ? 'flex-direction: column; gap: 2px;' : 'justify-content: space-between; gap: 12px;'} font-size: 12px;"><span style="font-weight: 600; min-width: 0;">${n}</span><span style="color: ${c('muted')}; flex: none;">1,240 / 1,500 XP</span></div><div style="height: 3px; background: ${c('track')};"><div style="width: 83%; height: 3px; background: ${c('signal')};"></div></div></div>`).join(`<div style="height: 16px;"></div>`)}`, '“Level 6 · Steady”, on the left; the XP keeps its place on the right and never shrinks. The name takes the rest of the row and wraps at a space, never cut (#239); the whole line is the link’s accessible name (“Level 6 · Steady, 1,240 of 1,500 XP”). Below 15.5em (320px at 200%) the XP drops under the name, left-aligned, as every row value. A default name shows the same way.'),
  ]),
};

// ---------- #225–#239 gaps met building ----------
const gaps = {
  file: 'P2-GapsM14.dc.html', title: 'Gaps met building (#225–#239)', w: 1200, h: 2940, row: 26,
  body: board('Gaps met building', 'Requests #225–#247. Where it says “as built”, what was built stands.', [
    slice('225a', 'Quests: one', rules(['Counts take the singular at 1: “Log mood on 1 day”, “Finish 1 task”, “Read 20 pages on 1 day”, parts “1 of 1 day”. Every quest and part string follows the count, never a fixed plural.']), ''),
    slice('225b', 'Two earlier weeks open', `${L.sectionHead('Last week')}${L.listRow('Log mood on 7 days', { right: '5 of 7 days', chevron: false })}${L.sectionHead('23–29 Nov')}${L.listRow('Finish 5 tasks', { right: '4 of 5 tasks', chevron: false, last: true })}`, 'Quests lists every earlier week still open, newest first, each under its own head: “Last week”, then its dates (“23–29 Nov”). Today’s card stays as built: the latest past week only.'),
    slice('226', 'Sync engine won’t load', `${L.banner('cloudOff', 'Changes aren’t syncing. They’re saved on this device.', { action: 'Try again' })}${L.syncPill('saved')}`, 'After its retry and reload are spent: this banner on Today (plain .banner with an action) until it loads; Try again re-imports the engine in place (as SheetFailed), and a second failure leaves the banner. The sync pill reads “Saved on this phone” / “Saved on this device”, as local-only.'),
    slice('227', 'Sign out refused', `${L.toastError('Couldn’t sign you out', 'This browser kept your sign-in. Try Sign out again.')}`, 'Error toast, stays until closed or a tap on Sign out; Sign out itself is the retry. Nothing else on Settings changes.'),
    slice('228', 'One add per screen', rules(['Laptop Goals: the title row’s “New goal” Primary is the only add while the list has items; the list head’s plus goes. Journal: the title row’s New entry icon button (#243). Empty: the empty state’s button only (“Create a goal”, “Write the first entry”), no title-row add. Phone: unchanged.']), ''),
    slice('229', 'Achievements with modules off', rules(['Heading counts the shown tiles: “5 of 14”. Tiles hidden with a module come back with it, earned or not; earned stays earned. The grid’s last row may be short: tiles keep their width, the gap stays empty (no stretch, no centring).']), ''),
    slice('230', 'Run goal, no days yet', `${L.sectionHead('Last 8 weeks', 'a square a day')}${p('Each day shows here once it’s over. A day counts when every linked habit due that day is done.', `font-size: 14px; color: ${c('muted')};`)}`, 'Until the first day inside the goal is over: this line, no grid, no legend. From then: the grid as drawn.'),
    slice('231', 'Today goal line', rules(['One rule at every width: it wraps at a space, never cut (the “truncates” in components is withdrawn). From 17em the count sits right on the first line; below 17em the count drops under the name. The bar stays under both.']), ''),
    slice('232', 'Amount read-back', rules(['For every unit: “Adds up the &lt;unit&gt; logged by Water, from today to 31 December 2027.” (“Adds up the glasses logged…”, “Adds up the min logged…”), as the goal page. The unit is never made singular or plural.']), ''),
    slice('233', 'Mixed, not started', `${L.statusTag('Not started')}${L.listRow('Sync engine', { sub: 'Project · 0 of 8 tasks · weight 50', right: '0%', chevron: false })}${L.listRow('Code for an hour', { sub: 'Habit · no due day yet · weight 50', right: '0%', chevron: false, last: true })}`, 'Figure “0%” / “of the way”, empty bar, stats as drawn. An item reads its count from zero; a habit with no due day yet: “no due day yet”; a project with no tasks: “no tasks yet”. What moved it: “Nothing has moved it yet.”'),
    slice('234', 'Journal tags before a passphrase', rules(['The Journal tags row is left out until a passphrase is set (there can be no tags).']), ''),
    slice('235', 'Appearance icon', `<div style="display: flex; gap: 24px; align-items: center;">${icon('gear', 20, 2)}<span style="font-size: 13px;">Settings</span>${icon('palette', 20, 2)}<span style="font-size: 13px;">Appearance and names</span></div>`, 'Appearance and names takes the palette (`palette` in the icon set); sun stays an area icon only.'),
    slice('236', 'A gap of two days or more', rules(['As #221 drew: “Sunday 13 to Monday 14 December is a short week on its own.” One day: “Sunday 13 December is a one-day week on its own.” The box’s other sentences stay.']), ''),
    slice('237', 'Open period labels', rules(['Confirmed: “This week, so far” and “This month, so far”.']), ''),
    slice('238', 'Reminder after a re-registered subscription', rules(['Once per habit per device per local day: a fresh subscription on the same device (same device id) counts as already reminded for that day. Two devices still get one each.']), ''),
    slice('239', 'Long tab names', rules(['Never cut. Title rows: the name wraps at a space; a single word wider than the space its text has is the only break inside a word (#244). Bottom nav: when a label’s longest word can’t fit its cell with 8px each side, even in two rows, the nav takes one tab per row. Same for the hub and level names.']), ''),
    slice('240', 'Sync can’t start on a new device', `${h2('Getting your habits from your account…')}${p('Syncing couldn’t start on this device.', 'font-size: 14px;')}${L.btnSecondary('Try again', { full: false })}`, 'Nothing stored yet and the engine won’t load: the H2 stays, this line replaces the first-sync one, and the block carries Try again (re-imports in place, as #226). The #226 banner is left out here: one message. Once anything is stored, it is #226.'),
    slice('241', 'Device limit reached', `${L.banner('bell', '10 devices already get reminders. Remove one under Devices that get reminders to add this one.')}`, 'At the top, like the other device notes, no action (the list is on the same page). The switch keeps what was set. This device isn’t in the list. Once a device is removed (here or elsewhere), this one is added by itself at the next open or sync and the note goes.'),
    slice('242', 'Quests kicker, one-day week', `${label('13 Dec · ends today', `color: ${c('muted')};`)}`, 'A one-day week shows the date once and “ends today” (it is only ever current on that day). Any week whose range ends in another month keeps “30 Nov – 6 Dec”.'),
    slice('243', 'Journal laptop title row', `<div style="width: 312px; display: flex; justify-content: space-between; align-items: flex-end; gap: 8px; flex-wrap: wrap; border: 1px dashed ${c('rule')};">${h1('Journal', 40)}<div style="display: flex; gap: 4px;">${['lock', 'pen', 'plus'].map((ic) => `<span style="width: 44px; height: 44px; display: flex; align-items: center; justify-content: center;">${icon(ic, 20, 2)}</span>`).join('')}</div></div>`, 'Corrects #228 for Journal: in the 312px list column the adds stay 44px icon buttons, on the H1’s line: Lock journal, New entry (pen), then the capture + (“Capture a task”; capture sits on the list, #126). H1 40px here. When they can’t fit (large text), the three move together under the H1, left-aligned. Goals keeps its “New goal” Primary.'),
    slice('244', 'A word wider than its column', rules(['As built: the word breaks at the column’s edge, no hyphen, nothing scrolls sideways. The controls keep their space (the circle and count stay tappable where they always are).', '#239’s rule, read precisely: a word breaks only when it is wider than the space its text has (the name column here, the screen for a title). Every other word wraps whole at a space.']), ''),
    slice('245', 'Settings before the journal is known', `${L.listRow('Journal', { last: true })}`, 'The Journal section is drawn from the first frame: it always exists (#216: “On” or “Off”, and it stays while the module is hidden), so nothing waits for its presence. Until the store settles the row has no right text; the value fades in (no motion with reduced motion) and the row keeps its height. A tap before then opens the right screen once it is known. Same for the Sync row: its height is fixed and only its value changes. Nothing on Settings moves after the first frame.'),
    slice('246a', 'Settings, foot of the page', `<div style="display: flex; flex-direction: column; gap: 6px;">${small('Version 0.6 · AGPL-3.0')}<a href="https://github.com/dansarpong/grithouse" target="_blank" rel="noopener" style="align-self: flex-start; min-height: 44px; display: inline-flex; align-items: center; font-size: 13px; font-weight: 600; color: ${c('ink')}; text-decoration: underline; text-underline-offset: 3px;">Source code on GitHub<span style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%);"> (opens in a new tab)</span></a></div>`, 'The version line gains the license: “Version 0.6 · AGPL-3.0”. Under it a plain text link, 44px tall, no icon. Opens in a new tab (the installed app hands it to the browser); its accessible name adds “(opens in a new tab)”. Phone and laptop alike, at the foot of Settings.'),
    slice('246b', 'Signed out', `<a href="https://github.com/dansarpong/grithouse" target="_blank" rel="noopener" style="min-height: 44px; display: inline-flex; align-items: center; font-size: 13px; font-weight: 600; color: ${c('ink')}; text-decoration: underline; text-underline-offset: 3px;">Source code on GitHub</a>`, 'Sign in’s foot carries the same link, the last thing on the page, same style. From P3 it shares the line with the privacy notice: “Privacy notice · Source code on GitHub” (wraps at the dot below 18em). Check your email has none (it’s a step, not a page to leave).'),
    slice('246c', 'Help', rules(['<b>Is GritHouse open source?</b> Yes, under the AGPL-3.0 license. The code is on GitHub: github.com/dansarpong/grithouse.']), ''),
    slice('247a', 'Settings foot, together', `<div style="display: flex; gap: 10px; align-items: flex-start;">${icon('shield', 16, 2, 'margin-top: 2px; flex: none;')}<div style="display: flex; flex-direction: column; gap: 12px;">${small('No ads, no trackers, data never sold.')}<div style="display: flex; flex-direction: column; gap: 6px;">${small('Version 0.6 · AGPL-3.0')}<a href="#" style="align-self: flex-start; min-height: 44px; display: inline-flex; align-items: center; font-size: 13px; font-weight: 600; color: ${c('ink')}; text-decoration: underline; text-underline-offset: 3px;">Source code on GitHub</a></div></div></div>`, 'The shield row stays and drops “GritHouse 0.6” (the version moves to the 246a line). The 246a block follows 12px below, on the shield text’s indent, so the foot reads as one piece. Laptop Settings: the same, at the foot of the 720px column.'),
    slice('247b', 'Sign in foot', rules(['The same block as 247a under the existing privacy line (shield + “No ads, no trackers…”): 12px gap, on the shield text’s indent, left-aligned like everything on Sign in. Laptop: in the same column as the privacy line, under it. The link markup is identical to Settings, “(opens in a new tab)” included. From P3 that line reads “Privacy notice · Source code on GitHub”.']), ''),
    slice('247c', 'Help entry', rules(['Only on Settings’ and Sign in’s Help (the screens with the link), as the last answer. It doesn’t count toward the two-answer rule: “Any other screen” still follows the same rule as before, judged without it.']), ''),
  ]),
};

module.exports = [gaps, m14Answers, hubName, tabNames, levelNames, namesBoard, weekStart, weekBoard, moodWords, moodBoard, tags, tagsBoard, trends, lapTrends, trendsBoard, moreFinal, moreBoard];
