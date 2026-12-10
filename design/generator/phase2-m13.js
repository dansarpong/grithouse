// Answers to design requests #177–#179 (M13 Reading and Ideas). Row 20 of the Phase 2 page.
const L = require('./lib.js');
const { c, icon, label, LABEL, h1, h2, p, small, sectionHead, phone, topBar } = L;
const { slice, rules, board, toast2, frame, textField, area, lapPage, SIDE_P2 } = require('./answers.js');
const NAV = L.NAV_P2;

const SECT = { reading: ['Reading now', 'Next', 'Finished'], ideas: ['Working on', 'Later', 'Done'] };
const item = (t, { sub = '', ic = 'book', last = false, href = 'P2-ListItem.dc.html', st = '' } = {}) => `<a href="${href}" aria-label="${t}${st ? ', ' + st : ''}" style="display: flex; align-items: flex-start; gap: 12px; min-height: 52px; padding: 10px 0; text-decoration: none; color: ${c('ink')}; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`}">
  <span style="padding-top: 1px;">${icon(ic, 20, 2)}</span>
  <span style="flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 15px; font-weight: 600; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;">${t}</span>${sub ? `<span class="num" style="font-size: 13px; color: ${c('muted')}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${sub}</span>` : ''}</span>
  ${icon('chevR', 18, 2, 'margin-top: 2px; flex: none;')}
</a>`;
const tabs = (sel, a = 6, b = 11) => `<nav aria-label="Lists" style="display: grid; grid-template-columns: 1fr 1fr;">${[['Reading', a, 'P2-ListsM13.dc.html'], ['Ideas', b, 'P2-IdeasM13.dc.html']].map(([t, n, h], i) => `<a href="${h}" ${i === sel ? 'aria-current="page"' : ''} style="min-height: 44px; display: flex; align-items: center; justify-content: center; border: 2px solid ${c('ink')}; ${i ? 'margin-left: -2px;' : ''} background: ${i === sel ? c('ink') : 'transparent'}; color: ${i === sel ? c('inv') : c('ink')}; font-size: 14px; font-weight: 600; text-decoration: none;"><span class="num">${t} · ${n}</span></a>`).join('')}</nav>`;
const secHead = (t, n, reorder = true) => sectionHead(t, `${n}${reorder ? ` · <a href="#" style="color: inherit; font-weight: 600;">Reorder</a>` : ''}`);
const finishedRow = (n) => `<button aria-expanded="false" style="display: flex; align-items: center; gap: 12px; width: 100%; min-height: 52px; padding: 8px 0; border: 0; background: transparent; color: ${c('ink')}; font: inherit; font-size: 15px; font-weight: 600; text-align: left;">${icon('chevD', 18, 2)}<span class="num">Show finished · ${n}</span></button>`;

const reading = {
  file: 'P2-ListsM13.dc.html', title: 'Reading · final', w: 390, h: 1000, row: 20,
  body: phone(`
    ${topBar('More', { back: 'P2-MoreFinal.dc.html' })}
    ${h1('Reading', 44)}
    ${tabs(0)}
    <section aria-labelledby="s-now" style="display: flex; flex-direction: column;">${secHead('Reading now', 2)}
      ${item('Atomic Habits', { sub: 'Chapter 4 next. The bit on environment design.', st: 'reading now' })}
      ${item('Designing Data-Intensive Applications', { sub: 'Recommended by Kofi', last: true, st: 'reading now' })}
    </section>
    <section style="display: flex; flex-direction: column;">${secHead('Next', 4)}
      ${item('Local-first software', { sub: 'The Ink & Switch essay', st: 'next' })}
      ${item('The Brain at Rest', { st: 'next' })}
      ${item('Four Thousand Weeks', { st: 'next' })}
      ${item('How Big Things Get Done', { last: true, st: 'next' })}
    </section>
    <section style="display: flex; flex-direction: column;">${sectionHead('Finished', '12')}${finishedRow(12)}</section>
    ${L.btnSecondary('Add book', { ic: 'plus' })}
  `, { nav: 'More', navItems: NAV }),
};
const ideas = {
  file: 'P2-IdeasM13.dc.html', title: 'Ideas', w: 390, h: 900, row: 20,
  body: phone(`
    ${topBar('More', { back: 'P2-MoreFinal.dc.html' })}
    ${h1('Ideas', 44)}
    ${tabs(1)}
    <section style="display: flex; flex-direction: column;">${secHead('Working on', 1)}
      ${item('A habit tracker that reads like a newspaper', { ic: 'bulb', sub: 'Big type, no rounded corners.', last: true, st: 'working on' })}
    </section>
    <section style="display: flex; flex-direction: column;">${secHead('Later', 10)}
      ${item('Walk to work on Fridays', { ic: 'bulb' })}
      ${item('Ask Ama about the reading group', { ic: 'bulb', sub: 'After the holidays' })}
      ${item('Learn to make jollof properly', { ic: 'bulb', last: true })}
    </section>
    <section style="display: flex; flex-direction: column;">${sectionHead('Done', '3')}${finishedRow(3)}</section>
    ${L.btnSecondary('Add idea', { ic: 'plus' })}
  `, { nav: 'More', navItems: NAV }),
};
const where = (sel, list = 'reading') => L.segmented(SECT[list], sel, { lbl: 'Where' });
const addSheet = {
  file: 'P2-ListAdd.dc.html', title: 'Add book · sheet', w: 390, h: 844, row: 20,
  body: L.sheetScreen('Add book', `
    ${textField('Title', 'Four Thousand Weeks', { id: 'la-t', count: '' })}
    ${area('Note (optional)', '', { id: 'la-n', rows: 3 })}
    ${where(1)}
    ${small('Enter in Title adds it and keeps this open for the next one.')}
    ${L.btnPrimary('Add book', { ic: null })}
  `, { behind: `${topBar('More')}${h1('Reading', 44)}` }),
};
const itemPage = {
  file: 'P2-ListItem.dc.html', title: 'A book · edit', w: 390, h: 1000, row: 20,
  body: phone(`
    ${topBar('Reading', { back: 'P2-ListsM13.dc.html' })}
    ${h1('Atomic Habits', 36)}
    ${textField('Title', 'Atomic Habits', { id: 'li-t' })}
    ${area('Note (optional)', 'Chapter 4 next. The bit on environment design.\nRecommended by Kofi.', { id: 'li-n', hint: 'Plain text. Line breaks are kept.' })}
    ${where(2)}
    ${textField('Finished on', '6 Dec 2026', { id: 'li-f', hint: 'Today or an earlier day.' })}
    ${L.btnPrimary('Save', { ic: null })}
    <div style="margin-top: 8px;">${L.btnSecondary('Delete book', { ic: 'trash' })}</div>
  `, { nav: 'More', navItems: NAV }),
};
const lapLists = {
  file: 'L2-Lists.dc.html', title: 'Reading · laptop, editing a book', w: 1280, h: 900, row: 20, expand: true,
  body: lapPage('Reading and Ideas', SIDE_P2, `
    ${L.lapHead('', 'Reading')}
    <div style="max-width: 360px;">${tabs(0)}</div>
    <section style="display: flex; flex-direction: column;">${secHead('Reading now', 2)}
      <div style="outline: 2px solid ${c('ink')}; outline-offset: -2px; padding: 0 12px;">${item('Atomic Habits', { sub: 'Chapter 4 next. The bit on environment design.', st: 'reading now' })}</div>
      ${item('Designing Data-Intensive Applications', { sub: 'Recommended by Kofi', last: true })}
    </section>
    <section style="display: flex; flex-direction: column;">${secHead('Next', 4)}${item('Local-first software', { sub: 'The Ink & Switch essay' })}${item('The Brain at Rest', { last: true })}</section>
    <div style="max-width: 240px;">${L.btnSecondary('Add book', { ic: 'plus' })}</div>
  `, { aside: `<div style="border-left: 2px solid ${c('ink')}; padding-left: 24px; display: flex; flex-direction: column; gap: 16px;"><div style="display: flex; justify-content: space-between; align-items: center;">${h2('Atomic Habits')}<button aria-label="Close" style="width: 44px; height: 44px; border: 0; background: transparent; color: ${c('ink')};">${icon('x', 22, 2)}</button></div>${textField('Title', 'Atomic Habits', { id: 'll-t' })}${area('Note (optional)', 'Chapter 4 next. The bit on environment design.', { id: 'll-n', rows: 3 })}${where(0)}${L.btnPrimary('Save', { ic: null })}${L.btnSecondary('Delete book', { ic: 'trash' })}</div>` }),
};

const listStates = {
  file: 'P2-ListStates.dc.html', title: 'Reading and Ideas: lists and items, every state', w: 1200, h: 1600, row: 20,
  body: board('Reading and Ideas', 'Requests #177 and #178. Owner: the schema as it is, so a row is the title and the note’s first line. No XP, goal or area for list items. Phone P2-ListsM13, P2-IdeasM13, P2-ListAdd, P2-ListItem; laptop L2-Lists.', [
    slice('a', 'Sections per list', rules(['Status now / next / finished reads: Reading “Reading now”, “Next”, “Finished”; Ideas “Working on”, “Later”, “Done”. Ideas use the book’s layout with the bulb icon; “Add idea”; empty “No ideas yet.”']), ''),
    slice('b', 'A row', `${item('Atomic Habits', { sub: 'Chapter 4 next. The bit on environment design.' })}${item('Persepolis', { sub: 'Finished 2 Nov', last: true })}`, 'Title (up to 3 lines, then an ellipsis), the note’s first line (one line, ellipsis); Finished rows: “Finished 2 Nov” instead. No right-hand text.'),
    slice('c', 'Empty, finished only, long', rules(['Empty: “No books yet.” and the Secondary “Add book” (Ideas: “No ideas yet.”, “Add idea”).', 'Only finished: “Nothing being read now.” under the tabs, then “Show finished · 4”.', '200% at 320px: rows wrap; the tabs keep two columns and their text wraps.']), ''),
    slice('d', 'Show finished', rules(['Expands in place to every finished item, most recently finished first (“Hide finished”). Reading now and Next keep the user’s own order (`sort_order`).']), ''),
    slice('f', 'Title block', rules(['Two routes, /lists/reading and /lists/ideas; the tabs are links (`aria-current`), so H1, document title (“Reading · GritHouse”) and focus (the H1) change. Back “More”. The counts are live items not finished.']), ''),
    slice('g', 'Laptop', rules(['A sidebar item, “Reading and Ideas”, in the lower group (P2-M12Answers 207). Rows in the 720px column; a row opens the item in the right panel (L2-Lists: the selected row outlined, as L2-Journal), Save and Delete there; “Add book” opens the same panel empty.']), ''),
    slice('h', 'Loading, error, offline', rules(['Loading: title row only; a fresh device before its first pull: “Getting your lists…” (the First sync wording). Error: DataError. Works offline like everything else.']), ''),
    slice('i', 'Screen readers', rules(['`main` › H1 › a `section` per status with its H2. Row name “Atomic Habits, reading now”.']), ''),
    slice('add', 'Add', rules(['A sheet (as Capture): Title (required, 300 max: counter from 255, “Up to 300 characters.” past it), Note (5,000 max, counter from 4,250), Where (segmented, Next chosen; stacks at large text). Primary “Add book” / “Add idea” adds and closes; Enter in Title adds, clears the fields and stays open with a status line “Added Four Thousand Weeks.”', 'Empty title: “Give it a title.” Closing with text typed: the unsaved-input warning of P1-Capture.']), ''),
    slice('edit', 'Edit', rules(['A page on phone (Back “Reading”), the panel on laptop. Same fields, Save. “Delete book” (Secondary, explicit words): toast “Book deleted” with Undo; Recently deleted keeps it 30 days.']), ''),
    slice('move', 'Moving and finishing', `${toast2('Moved to Finished', '', { undo: true })}`, 'Change Where in the edit form; it saves with Save. Finished shows “Finished on” (today, any earlier day, never later); moving out of Finished clears it. Toast “Moved to &lt;section&gt;” with Undo. No swipe.'),
    slice('order', 'Reordering', rules(['“Reorder” in a section’s head turns its rows into reorder rows (grip, name, up and down 44px buttons disabled at the ends, as P2-Customize) with a “Done” button. Moves stay inside the section. Announced: “Atomic Habits moved to position 2 of 4 in Reading now.” Drag works too (2.5.7: the buttons).']), ''),
    slice('e', 'No search', rules(['Simple lists: no search, filter or sort.']), ''),
    slice('fail', 'Not saved, storage', rules(['`ui.showError`: “Couldn’t save. Try again.” The form keeps its text. Out of storage: the existing storage banner.']), ''),
    slice('two', 'Two devices', rules(['Fields merge one by one (title on one, status on the other: both stay). An item deleted elsewhere while open: banner “This book was deleted on another device.” with Restore; Save restores it (as tasks, P2-AreaRings 12).']), ''),
    slice('note', 'Notes', rules(['Plain text, line breaks kept, links shown as text (not tappable).']), ''),
    slice('cap', 'Capture', rules(['The “+” capture stays tasks only.']), ''),
    slice('j', 'Help', rules(['<b>What are Reading and Ideas?</b> Two simple lists: books to read and ideas to keep.', '<b>Can I reorder?</b> Yes, with Reorder in each section.', '<b>What does Finished do?</b> Moves it out of the way and keeps the date.', '<b>Is it private?</b> As private as your habits: only your account can read it.']), ''),
  ]),
};

const listModule = {
  file: 'P2-ListsModule.dc.html', title: 'Reading and Ideas: on, off and elsewhere', w: 1200, h: 800, row: 20,
  body: board('Off by default', 'Request #179. One switch for both lists, in Appearance and names › Modules. The setting is the account’s (owner #180a).', [
    slice('a', 'The switch', `${L.toggle('Reading and Ideas', true, { desc: 'Two simple lists in More: books to read and ideas to keep.' })}`, 'Same words on and off.'),
    slice('b', 'More', rules(['Off: the “Lists” section and its two rows are left out. On: Reading “6”, Ideas “11” (live, not finished).']), ''),
    slice('c', 'Turning it on and off', `${toast2('Reading and Ideas turned off', 'Your lists are kept.', { undo: true })}`, 'No confirmation. On for the first time: the lists are empty (“No books yet.”). Off: the toast with Undo; nothing is deleted.'),
    slice('d', 'A link while off', rules(['/lists/* shows the page title and “Reading and Ideas is off.” with a text link “Turn it on in Appearance and names”. Never Not found.']), ''),
    slice('e', 'Today’s Reading section', `${sectionHead('Reading', '<a href="#" style="color: inherit;">All reading</a>')}${item('Atomic Habits', { last: true })}`, 'Hidden by default; turned on in Today’s sections. Shows up to 3 items in Reading now; empty: “Nothing being read now.” On laptop it stacks in the aside like any section. Ideas has no Today section.'),
    slice('f', 'Recently deleted', rules(['Row: “Atomic Habits · Reading · 29 days left”, Restore. Restoring while the module is off works; the toast reads “Atomic Habits restored” / “Reading and Ideas is off.” (P2-ListAnswers2 f).']), ''),
    slice('g', 'Export', rules(['No change: list items are already in JSON and CSV, deleted ones included.']), ''),
    slice('h', 'Another device', rules(['The switch syncs. A device that pulls “off” while a list page is open keeps it until the user leaves it; then the rows go.']), ''),
    slice('i', 'Help', rules(['<b>How do I turn on Reading and Ideas?</b> Appearance and names › Modules. Turning it off hides the lists and keeps them.']), ''),
  ]),
};


const appearanceM13 = {
  file: 'P2-AppearanceM13.dc.html', title: 'Appearance and names at M13', w: 390, h: 844, row: 20,
  body: phone(`
    ${topBar('More', { back: 'P2-MoreFinal.dc.html' })}
    ${h1('Appearance and names', 36)}
    <div style="display: flex; flex-direction: column;">${sectionHead('Modules')}${L.toggle('Reading and Ideas', false, { desc: 'Two simple lists in More: books to read and ideas to keep.' })}</div>
  `, { nav: 'More', navItems: NAV }),
};
const listAnswers = {
  file: 'P2-ListAnswers.dc.html', title: 'Reading and Ideas: gaps met building', w: 1200, h: 1000, row: 20,
  body: board('Lists: answers', 'Requests #199 and #200. The page grows: at M13 Appearance and names holds only Modules (P2-AppearanceM13); M14 adds the rest (P2-AppearanceM14).', [
    slice('199a', 'Turning them on at M13', rules(['Ship “Appearance and names” at M13 with only the Modules section and its one switch (P2-AppearanceM13). Its row sits in More › Settings, above “Game, data and account”, as on P2-MoreFinal. Rows appear as features ship.']), ''),
    slice('199b', 'The off page’s link', rules(['“Turn it on in Appearance and names” goes to that page from M13 on.']), ''),
    slice('199c', 'Today’s Reading section', rules(['Ships with M14’s Today’s sections. Before that Today has no Reading section.']), ''),
    slice('200a', 'Item addresses', rules(['/lists/reading/&lt;id&gt; and /lists/ideas/&lt;id&gt; as built; document title “&lt;Title&gt; · GritHouse”. Deleted: the P1-NotFoundStates 04 pattern: “This book was deleted.” (“This idea was deleted.”) / ““&lt;Title&gt;” is in Recently deleted for N more days. Restore it to bring it back.” → “Open Recently deleted” (focuses its row); title “&lt;Title&gt; · GritHouse”. Purged or unknown: the generic Not found, title as for an unknown address.']), ''),
    slice('200b', 'Add as Finished', rules(['When Where is Finished, the sheet shows the “Finished on” field of P2-ListItem under Where, filled with today, same hint and rules. Other choices hide it.']), ''),
    slice('200c', 'Another year', rules(['“Finished 2 Nov” this year; “Finished 2 Nov 2025” in any other year.']), ''),
    slice('200d', 'New device, offline', rules(['Under “Getting your lists…”: “Your lists will appear when this device is online.” (the Today counterpart).']), ''),
    slice('200e', 'Reorder', rules(['No Reorder on Finished (most recent first). Hidden on a section with fewer than 2 items. In reorder mode “Done” takes the place of “Reorder” in the section head, same text-button style, and returns focus to the first row.']), ''),
    slice('200f', 'Toast lines', `${toast2('Book deleted', 'Find it in Recently deleted', { undo: true })}${toast2('Moved to Finished', '', { undo: true })}`, 'Delete has the second line “Find it in Recently deleted” (as areas and tasks). Moves have none.'),
    slice('200g', 'Recently deleted count', rules(['The Settings row’s count includes deleted list items, with everything else.']), ''),
  ]),
};

const listAnswers2 = {
  file: 'P2-ListAnswers2.dc.html', title: 'Reading and Ideas: gaps after #200', w: 1200, h: 1100, row: 20,
  body: board('Lists: more answers', 'Request #201. What was built stands where this board says “as built”.', [
    slice('a', 'Leaving with typed text', `${h2('Leave without saving?')}${p('This book won’t be added.', 'font-size: 14px;')}${L.btnPrimary('Keep editing', { ic: null })}${L.btnSecondary('Leave')}`, 'The task editor’s guard (P2-TaskEditorStates 05), reused. Asked when Title or Note differs from what the form opened with (spaces at the ends ignored); Where or Finished on alone never asks. Add sheet: “This book won’t be added.” / “This idea won’t be added.”; edit form: “Your changes to this book will be lost.” (idea). Close, Back, Escape and a scrim tap all ask.'),
    slice('b', 'Out of storage', rules(['As built: the error toast with “This device is out of storage. Free up some space, then try again.” The form keeps its text.']), ''),
    slice('c', 'Ideas with only Done', rules(['“Nothing being worked on now.” (Reading: “Nothing being read now.”)']), ''),
    slice('d', '“7 more below.”', rules(['A shortened picture, not a rule: every row shows. Remove the line.']), ''),
    slice('e', 'Finished on errors', `${textField('Finished on', '', { id: 'fe1', err: 'Give the day it was finished.' })}`, 'Empty: “Give the day it was finished.” Later than today: “It can’t be later than today.” A half-typed date: “Use a full date, like 2 Nov 2026.” Save is refused, focus goes to the field (as the goal editor’s dates).'),
    slice('f', 'Restored', `${toast2('Atomic Habits restored', 'Back in Reading', { undo: false })}`, 'The areas pattern: “&lt;Title&gt; restored” / “Back in Reading” (“Back in Ideas”). With the module off the second line is “Reading and Ideas is off.” (this replaces P2-ListsModule f’s single line).'),
    slice('g', 'Laptop, turning on', rules(['Laptop has no More (P2-M12Answers 207): Appearance and names is a row at the top of the laptop Settings page under “Customize”, opening a page in the 720px column, Back “Settings”, Help at the title row’s end. Phone: as built, under More. Turning on shows no toast: the Lists rows appearing in More is the feedback.']), ''),
    slice('h', '320px at 200%', rules(['Confirmed as built: tabs keep two columns and wrap; rows wrap; reorder rows wrap as P2-SectionsStates (i).']), ''),
  ]),
};

module.exports = [appearanceM13, listAnswers, listAnswers2, reading, ideas, addSheet, itemPage, lapLists, listStates, listModule];
