// Answers to design requests #180–#184 (M14 rules, Today's sections, Appearance, Game intensity, modules). Rows 21–23 of the Phase 2 page.
const L = require('./lib.js');
const { HABITS, weekLabel } = require('./data.js');
const { c, icon, label, LABEL, h1, h2, p, small, sectionHead, phone, topBar, bar } = L;
const { slice, rules, board, boardRows, toast2, frame, table, lapPage, SIDE_P2 } = require('./answers.js');
const NAV = L.NAV_P2;
const rowOf = (h, over = {}) => Object.assign({ name: h.name, color: h.color, cue: h.cue, week: weekLabel(h), done: h.done, goal: h.goal, unlinked: h.unlinked }, over);

// ---------- #180 rules ----------
const m14Rules = {
  file: 'P2-M14Rules.dc.html', title: 'M14 rules: customization', w: 1200, h: 940, row: 21,
  body: board('M14 rules', 'Request #180. Owner: every preference belongs to the account; the modules that can be turned off are Tasks, Journal, Reading and Ideas; past weeks keep their start; the mood scale’s words only.', [
    slice('a', 'Shared, cached', rules(['Theme, accent, spacing, sections, names, modules, week start, mood words: all synced with the account (`user_settings` and `prefs`, one key each). There is no “This device only”.', 'Each device keeps the last values it saw in localStorage and sets `data-theme`, `data-accent` and `data-spacing` from them before first paint.']), ''),
    slice('b', 'First paint, new device', rules(['Nothing cached: Match phone, Red, Comfy. When the first pull brings other values the page repaints once, with no transition. Signed out: always the cached values, else those defaults.']), ''),
    slice('c', 'Reset', rules(['Per group, never global: “Reset to default order” on Today’s sections, a Reset per name row and “Reset all names”, Reset on the mood words. Appearance has none (three visible controls). Each reset has an Undo toast.']), ''),
    slice('d', 'Modules', `${table(['Module', 'Default', 'Off leaves'], [['Tasks and projects', 'On', 'Tasks tab, “+” capture, Tasks due, task lines in Results; Mixed goals still count tasks'], ['Journal', 'On', 'Journal tab, journal lines; entries kept and locked'], ['Reading and Ideas', 'Off', 'Lists section in More, Reading section']])}`, 'XP already earned from an off module still counts (never lost). Details: P2-ModulesM14.'),
    slice('e', 'Sections', rules(['Sections: Area scores, Mood, Habits, Tasks due, Freezes, Reading. Habits can’t be hidden. The level line and quest card belong to the Game setting, not to sections: they sit at the top whatever the order (Level is removed from the sections list). The week strip, banners and the laptop’s “Goals this week” are fixed.']), ''),
    slice('f', 'Section names', rules(['Nameable: the five tabs (Today, Goals, Tasks, Journal, More). A name is used for the tab, the screen’s H1 and the document title. Help, toasts and other sentences keep the default words. 16 characters, trimmed; empty means the default.']), ''),
    slice('g', 'Level names', rules(['Five bands, as built: Starter (1–2), Regular (3–4), Steady (5–6), Consistent (7–9), Seasoned (10 and up). 20 characters each; empty means the default. Levels are open-ended; the last band covers every level above.']), ''),
    slice('l', 'Accent', rules(['Four: Red (default), Blue, Green, Ink. No custom colours.']), ''),
    slice('m', 'Compact', rules(['Compact changes padding and gaps only: row padding 8px, gaps 12px. Every target stays 44×44 (segmented controls keep their 40px compact height, as today). The bottom nav and top bar don’t change.']), ''),
  ]),
};

// ---------- #181 Today's sections ----------
const SECTIONS = [['Area scores', true], ['Mood', true], ['Habits', true, true], ['Tasks due', true], ['Freezes', true], ['Reading', false]];
const arrowBtn = (n, dir, dis, extra = '') => `<button aria-label="Move ${n} ${dir}" ${dis ? 'disabled' : ''} style="width: 44px; height: 44px; border: 1px solid ${c('ink')}; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center; ${dis ? 'opacity: 0.35;' : ''} ${extra}">${icon(dir, 18, 2)}</button>`;
const sw = (n, on, locked) => locked ? `<span style="width: 52px; flex-shrink: 0; font-size: 12px; color: ${c('muted')}; text-align: right;">Always</span>` : `<button role="switch" aria-checked="${on}" aria-label="Show ${n}" style="width: 52px; height: 32px; flex-shrink: 0; border: 2px solid ${c('ink')}; background: ${on ? c('ink') : 'transparent'}; padding: 2px; display: flex; justify-content: ${on ? 'flex-end' : 'flex-start'}; box-sizing: border-box;"><span style="width: 24px; height: 24px; background: ${on ? c('inv') : c('ink')};"></span></button>`;
const secRow = (n, on, i, last, { locked = false, state = '' } = {}) => `<div style="display: flex; flex-wrap: wrap; align-items: center; column-gap: 8px; row-gap: 4px; min-height: 56px; padding: 4px ${state === 'lift' ? '8px' : '0'}; ${state === 'lift' ? `border: 2px solid ${c('ink')}; background: ${c('surface')};` : (last ? '' : `border-bottom: 1px solid ${c('rule')};`)} ${on ? '' : `color: ${c('muted')};`}">
  <span aria-hidden="true" style="width: 32px; height: 44px; display: flex; align-items: center; justify-content: center; color: ${c('muted')}; cursor: grab;">${icon('grip', 20, 3)}</span>
  <span style="flex: 1 1 6em; min-width: 0; font-size: 15px; font-weight: 600;">${n}</span>
  <span style="display: flex; align-items: center; gap: 0; flex: 0 0 auto; margin-left: auto;">${arrowBtn(n, 'up', i === 0)}${arrowBtn(n, 'down', last, 'margin-left: -1px;')}<span style="width: 10px;"></span>${sw(n, on, locked)}</span>
</div>`;
const sectionsList = (rows = SECTIONS, opts = {}) => rows.map(([n, on, locked], i, a) => secRow(n, on, i, i === a.length - 1, { locked, state: opts.lift === i ? 'lift' : '' })).join('');
const customize = {
  file: 'P2-CustomizeM14.dc.html', title: 'Today’s sections · final', w: 390, h: 900, row: 21,
  body: phone(`
    ${topBar('Today', { back: 'P2-Today.dc.html' })}
    ${h1('Today’s sections', 40)}
    ${p('Drag the handle, or use the arrows. Hidden sections keep their data.', 'font-size: 14px;')}
    <div role="list" style="display: flex; flex-direction: column;">${sectionsList()}</div>
    ${small('Habits can move but can’t be hidden: it’s what Today is for. The level line and the quest card follow Game in Settings.')}
    ${L.btnText('Reset to default order')}
    <div role="status" class="sr-only" style="position: absolute; width: 1px; height: 1px; overflow: hidden;">Mood moved to position 2 of 6.</div>
  `, { nav: 'Today', navItems: NAV }),
};
const sectionStates = {
  file: 'P2-SectionsStates.dc.html', title: 'Today’s sections: drag, keyboard, reflow, laptop', w: 1200, h: 1300, row: 21,
  body: board('Today’s sections', 'Request #181. Phone P2-CustomizeM14. Order and visibility are one `prefs.sections` key (a list of [name, shown]); the later save wins whole.', [
    slice('a', 'Drag', `<div style="display: flex; flex-direction: column;">${secRow('Area scores', true, 0, false)}<div style="height: 3px; background: ${c('ink')};"></div>${secRow('Mood', true, 1, false, { state: 'lift' })}${secRow('Habits', true, 2, true, { locked: true })}</div>`, 'Hover (laptop): the grip turns ink, cursor grab. Picked up: the row gets a 2px ink border and the surface fill (no shadow; the system has none) and follows the pointer; a 3px ink line marks where it will land. Drop: it takes the place. Escape or a pointer cancel returns it. Touch: dragging the grip starts at once (the grip alone has `touch-action: none`, so the page still scrolls anywhere else); within 48px of the screen’s top or bottom the page scrolls. Reduced motion: the rows jump, no slide.'),
    slice('b', 'Keyboard and screen readers', rules(['The arrow buttons are the 2.5.7 alternative and the keyboard route. After a move a live region says “Mood moved to position 2 of 6.” Focus stays on the button pressed; if that button is now disabled (the row reached an end), focus moves to the row’s other arrow. Switch users use the same buttons.']), ''),
    slice('c', 'The list', rules(['Area scores, Mood, Habits, Tasks due, Freezes, Reading (hidden): the order Today has now. Fixed (not in the list): the title row, the week strip, the level line and quest card (Game), every banner (welcome back, freeze, Sunday review, update), and the laptop’s Goals this week.']), ''),
    slice('d', 'Modules and Game', rules(['A section whose module is off (Tasks due with Tasks off, Reading with Reading and Ideas off) is left out of the list. Freezes is listed whatever the Game; with Game Off it shows nothing on Today (its own rule), so its row has the subline “Shows when the game is on”. A renamed tab doesn’t rename a section.']), ''),
    slice('e', 'Helper, reset', `${toast2('Order reset', '', { undo: true })}`, '“Reset to default order” is a text button under the list: no confirmation, the toast with Undo. It resets order and visibility.'),
    slice('f', 'Saving', rules(['Every move and switch saves at once, silently. A failed write: `ui.showError` “Couldn’t save. Try again.” and the list goes back. Two devices: the later save wins the whole list; the screen repaints when a pull changes it.']), ''),
    slice('g', 'Today', rules(['Hidden sections simply aren’t there. Every optional one hidden: the week strip and Habits. Habits moved first: the strip stays above it (fixed under the title).']), ''),
    slice('h', 'Laptop', rules(['One list. Habits fills Today’s main column; every other shown section stacks in the aside in the user’s order, under the level line and quest card, above Goals this week. The Customize screen is a 720px page like Settings.']), ''),
    slice('i', '320px at 200%', `${frame(secRow('Area scores', true, 0, false), 200)}`, 'The row wraps: grip and name on the first line, the two arrows and the switch on the second, right-aligned. Every target stays 44px.'),
    slice('j', 'The link', rules(['“Edit Today’s sections” is a text link at the end of Today (laptop: the end of the aside). Back label: “Today” from Today, “More” from More.']), ''),
    slice('k', 'Help', rules(['<b>How do I reorder Today?</b> Edit Today’s sections, at the end of Today: drag a handle, or use the arrows.', '<b>Why can’t I hide Habits?</b> It’s what Today is for.', '<b>Does hiding delete anything?</b> No.']), ''),
  ]),
};

// ---------- #182 Appearance ----------
const SW = [['Red', '#C8290F', '#FF6A4D'], ['Blue', '#1F4FD8', '#7C9CFF'], ['Green', '#0E7C5A', '#3FC79A'], ['Ink', '#111111', '#EDEBE6']];
const swatches = (sel = 0, dark = false, focus = -1) => `<div style="display: flex; flex-direction: column; gap: 6px;"><span id="acc-l" style="font-size: 13px; font-weight: 600;">Accent</span><div role="radiogroup" aria-labelledby="acc-l" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(4.5em, 1fr)); gap: 8px;">${SW.map(([n, a, b], i) => `<button role="radio" aria-checked="${i === sel}" style="position: relative; min-height: 64px; border: 2px solid ${i === sel ? c('ink') : c('rule')}; background: transparent; color: ${c('ink')}; padding: 6px; display: flex; flex-direction: column; gap: 6px; align-items: stretch; ${i === focus ? `outline: 3px solid ${c('ink')}; outline-offset: 3px;` : ''}"><span style="height: 24px; background: ${dark ? b : a}; display: flex; align-items: center; justify-content: center; color: ${dark ? '#141412' : (n === 'Ink' ? '#F4F2EE' : '#FFFFFF')};">${i === sel ? icon('check', 16, 3) : ''}</span><span style="font-size: 12px; font-weight: ${i === sel ? 700 : 500};">${n}</span></button>`).join('')}</div></div>`;
const appearance = {
  file: 'P2-AppearanceM14.dc.html', title: 'Appearance and names · final', w: 390, h: 1300, row: 22, accentTweak: true,
  body: phone(`
    ${topBar('More', { back: 'P2-MoreFinal.dc.html' })}
    ${h1('Appearance and names', 36)}
    <div style="display: flex; flex-direction: column; gap: 16px;">
      <div style="display: flex; flex-direction: column; gap: 6px;">${L.segmented(['Light', 'Dark', 'Match phone'], 2, { lbl: 'Theme' })}${small('Match phone · light now')}</div>
      ${swatches(0)}
      ${L.segmented(['Comfy', 'Compact'], 0, { lbl: 'Spacing' })}
    </div>
    <div style="display: flex; flex-direction: column;">
      ${sectionHead('Names')}
      ${L.listRow('Hub name', { right: 'GritHouse', href: 'P2-NamesHub.dc.html' })}
      ${L.listRow('Week starts on', { right: 'Monday', href: 'P2-WeekStart.dc.html' })}
      ${L.listRow('Tab names', { right: 'Default', href: 'P2-NamesTabs.dc.html' })}
      ${L.listRow('Level names', { right: 'Starter … Seasoned', href: 'P2-NamesLevels.dc.html' })}
      ${L.listRow('Mood words', { right: 'Rough … Great', href: 'P2-MoodWords.dc.html' })}
      ${L.listRow('Journal tags', { right: '6', href: 'P2-TagsM14.dc.html', last: true })}
    </div>
    <div style="display: flex; flex-direction: column;">${sectionHead('Modules')}${L.toggle('Tasks and projects', true, { desc: 'A Tasks tab, an Inbox and projects.' })}${L.toggle('Journal', true, { desc: 'A private journal, encrypted on your device.' })}${L.toggle('Reading and Ideas', false, { desc: 'Two simple lists in More: books to read and ideas to keep.' })}</div>
  `, { nav: 'More', navItems: NAV }),
};
const contrast = [['Red', '4.97', '5.32', '5.56', '6.52', '5.90', '6.52'], ['Blue', '5.93', '6.35', '6.63', '7.08', '6.41', '7.08'], ['Green', '4.64', '4.97', '5.19', '8.65', '7.83', '8.65'], ['Ink', '16.89', '18.09', '16.89', '15.48', '14.02', '15.48']];
const appearanceStates = {
  file: 'P2-AppearanceStates.dc.html', title: 'Appearance: every state, contrast, laptop', w: 1200, h: 1220, row: 22,
  body: board('Appearance', 'Request #182. Phone P2-AppearanceM14, dark set P2-DarkSet, compact P2-TodayCompact. Every change applies to the whole app at once: no preview card, no toast.', [
    slice('a', 'Swatches', `${swatches(1, false, 2)}`, 'One radiogroup (arrow keys move and choose). Chosen: 2px ink border, a tick in the swatch, bold name; never colour alone. Focus: the 3px ring. Each swatch shows the value in force for the theme (dark: the dark accent). Name = the visible word.'),
    slice('a', 'In dark', `${swatches(1, true)}`, 'Dark accents: Red #FF6A4D, Blue #7C9CFF, Green #3FC79A, Ink #EDEBE6.'),
    slice('c', 'Match phone', rules(['Under the control: “Match phone · light now” or “· dark now”, updated live when the phone changes while the page is open. Light and Dark have no line.']), ''),
    slice('f', 'Contrast (computed)', `${L.label('Text on paper · surface · on-signal text, light | dark')}${contrast.map((r) => `<span class="num" style="font-size: 13px;"><b>${r[0]}</b> ${r[1]} · ${r[2]} · ${r[3]} | ${r[4]} · ${r[5]} · ${r[6]}</span>`).join('')}`, 'Every accent passes 4.5:1 for text and 3:1 against the track, both themes. Green on light paper is the lowest (4.64).'),
    slice('f', 'Ink accent', rules(['With Ink, signal marks equal ink. Nothing loses meaning, because state never relies on colour: a just-ticked bar is told by its toast, a 100% ring carries a tick in its centre (all accents), the level line by its label, the Achieved tag by its word. Ink is allowed as chosen.']), ''),
    slice('d', 'Compact', rules(['P2-TodayCompact: row padding 8px (from 12), gaps 12px (from 16), section heads 8px above. Checkboxes, steppers, buttons and switches stay 44×44; the nav and top bar don’t change.']), ''),
    slice('e', 'Laptop, 320px', rules(['Laptop: the 720px Settings column, Help at the title row’s right end. 320px at 200%: Theme’s three buttons stack (P1-SegmentedReflow), swatches go two by two (auto-fit, 4.5em), name rows put their value under the name below 15.5em.']), ''),
    slice('g', 'Dark pass', rules(['P2-DarkSet draws sign-in, Check email, goal editor, Log sheet, a sheet, toasts, banners, a dashed chip, the focus ring, a skeleton and an error in dark on phone; laptop uses the same tokens (L2-Today is dark already).']), ''),
    slice('h', 'Theme colour, icon', rules(['`theme-color` meta follows the theme: #F4F2EE light, #141412 dark (two media-scoped tags for Match phone, then set from the chosen theme). The manifest keeps #F4F2EE. One home-screen icon and splash for every accent and theme.']), ''),
    slice('i', 'Print', rules(['None.']), ''),
    slice('j', 'Saving', rules(['Instant, no toast. A failed write: “Couldn’t save. Try again.” and the control goes back.']), ''),
    slice('k', 'Help', rules(['<b>Can I change the colours?</b> Pick a theme and one of four accents in Appearance and names. Your other devices follow.', '<b>What does Compact do?</b> Tightens the spacing; buttons keep their size.']), ''),
  ]),
};
const darkSet = {
  file: 'P2-DarkSet.dc.html', title: 'The dark pass', w: 1200, h: 800, row: 22, defaultTheme: 'dark',
  body: board('Dark', 'Request #182g. The same components in dark, one each. No new tokens: every colour comes from tokens.css.', [
    slice('', 'Sign in', `${L.field('Email', 'ama@example.com', { id: 'dk-e' })}${L.btnPrimary('Email me a sign-in link', { ic: null })}`),
    slice('', 'Check email', `${L.codeField('', { id: 'dk-c' })}`),
    slice('', 'Goal editor field and error', `${L.fieldError('Target', '0', 'Give a target of 1 or more.', { id: 'dk-t' })}`),
    slice('', 'Toasts', `${toast2('+1 → Get fit by March · 19/48', '', { xp: '+15 XP' })}${L.toastError('Couldn’t save', 'Try again.')}`),
    slice('', 'Banners', `${L.banner('snow', 'Last week was perfect. You earned a freeze.')}${L.banner('cloudOff', 'Offline. Changes are saved on this device.', { action: 'Retry' })}`),
    slice('', 'Dashed chip, focus', `${L.unlinkedChip()}<button style="min-height: 44px; border: 2px solid ${c('ink')}; background: transparent; color: ${c('ink')}; font-weight: 600; outline: 3px solid ${c('ink')}; outline-offset: 3px;">Focused button</button>`),
    slice('', 'Skeleton', `<div style="display: flex; flex-direction: column; gap: 10px;">${[80, 60, 70].map((w) => `<span style="height: 14px; width: ${w}%; background: ${c('track')};"></span>`).join('')}</div>`),
    slice('', 'Sheet', `<div style="border-top: 2px solid ${c('ink')}; background: ${c('paper')}; padding: 12px 0; display: flex; flex-direction: column; gap: 10px;">${h2('Log amount')}${L.segmented(['Add', 'Remove'], 0)}</div>`),
    slice('', 'Level and ring', `${L.levelSubtle()}${L.ring(100, 'Mind', { size: 60, color: c('signal') })}`),
  ]),
};
const todayCompact = {
  file: 'P2-TodayCompact.dc.html', title: 'Today · Compact', w: 390, h: 844, row: 22,
  body: phone(`
    ${topBar('GritHouse')}
    <div style="display: flex; justify-content: space-between; align-items: flex-end;"><div style="display: flex; flex-direction: column; gap: 2px;">${label('Wednesday 9 December', `color: ${c('muted')};`)}${h1('Today', 44)}</div><span class="num" style="font-size: 14px; font-weight: 600; padding-bottom: 6px;">2 of 6 done</span></div>
    ${L.weekStrip(6)}
    ${L.levelSubtle()}
    <div style="display: flex; flex-direction: column;">${sectionHead('Habits', '6 today', 'margin-bottom: -4px;')}${HABITS.slice(0, 5).map((h, i) => L.habitRow(rowOf(h, { last: i === 4 }))).join('').replace(/padding: 12px 0/g, 'padding: 8px 0')}</div>
  `, { nav: 'Today', navItems: NAV, gap: 12 }),
};

// ---------- #183 Game intensity ----------
const GAME_DESC = ['No XP or levels. Ticks, goals and results stay.', 'A level line on Today and XP in the toast.', 'Adds the level card, the week’s quest on Today and XP on each row.'];
const settingsGame = {
  file: 'P2-SettingsGame.dc.html', title: 'Settings › Game · three levels', w: 390, h: 844, row: 22,
  body: phone(`
    ${topBar('More', { back: 'P2-MoreFinal.dc.html' })}
    ${h1('Settings', 44)}
    <div style="display: flex; flex-direction: column; gap: 8px;">${sectionHead('Game')}${L.segmented(['Off', 'Subtle', 'Full'], 1, { lbl: 'Game' })}${small(GAME_DESC[1])}</div>
    ${L.toggle('Celebrations', true, { desc: 'Tick and level-up animations. Off automatically when your phone asks for reduced motion.' })}
    ${L.toggle('Haptics', true, { desc: 'A short buzz on each tick.' })}
    ${small('Off: “No XP or levels. Ticks, goals and results stay.” Full: “Adds the level card, the week’s quest on Today and XP on each row.” The line under the control changes with the choice.')}
  `, { nav: 'More', navItems: NAV }),
};
const S3 = (o, s, f) => [o, s, f];
const gameBoard = {
  file: 'P2-GameIntensity.dc.html', title: 'Game Off, Subtle, Full on every surface', w: 1200, h: 1200, row: 22,
  body: boardRows('Game intensity', 'Request #183. The control lives in Settings › Game (P2-SettingsGame); Appearance keeps no Game control. Off removes the level and XP and nothing else.', [
    [1, [slice('c', 'Every surface', table(['Surface', 'Off', 'Subtle', 'Full'], [
      ['Today level', ...S3('None', 'Level line', 'Level card (P2-TodayFull)')],
      ['Quest card on Today', ...S3('None', 'None', 'The closest quest (#175h)')],
      ['XP after a tick on a row', ...S3('None', 'None', '“+15 XP” under the row, until the next tap')],
      ['Tick toast', ...S3('Goal effect, no XP chip', 'XP chip', 'XP chip')],
      ['Level-up screen', ...S3('Never', 'Yes', 'Yes')],
      ['Welcome back', ...S3('No Level row', 'Level row', 'Level row')],
      ['Results', ...S3('No XP footer, no quests block', 'XP footer, quests block', 'Same as Subtle')],
      ['Goal page', ...S3('No XP lines', 'XP lines', 'XP lines')],
      ['Sunday review banner', ...S3('No “+25 XP”', '“+25 XP”', '“+25 XP”')],
      ['Freezes on Today', ...S3('None (they still cover days)', 'Section', 'Section')],
      ['Quests, Achievements', ...S3('Left out (#173m)', 'Pages in More', 'Pages, Today card')],
      ['Celebrations, Haptics', ...S3('Tick animation, buzz', 'All', 'All')],
    ]))]],
    [3, [
      slice('a', 'One place', rules(['Settings › Game: a segmented Off · Subtle · Full with one line under it that follows the choice (P2-SettingsGame), then Celebrations and Haptics (their game-off variants of copy.md under Off). Appearance shows nothing about the game.']), ''),
      slice('b', 'From the switch', rules(['On becomes Subtle, off becomes Off, silently. No note.']), ''),
      slice('d', 'Laptop Full', rules(['The aside starts with the level card, then the quest card (L2-Quests). A row’s “+15 XP” sits under its name as on phone.']), ''),
      slice('e', '320px at 200%', rules(['The level card’s number goes above the name and bar (it wraps under 18em). The row’s XP line wraps under the cue.']), ''),
      slice('f', 'Switching', rules(['Today repaints in place. Off to Subtle or Full shows no Level-up: the level mark moves to the current level. Every change is stored with its time (`game_intensity` and its stamp): no UI.']), ''),
      slice('g', 'The experiment', rules(['Control accounts start Off; game accounts start Subtle. Both see the same control and can change it; nothing mentions the study in the app (the privacy notice does, #195).']), ''),
      slice('h', 'Help', rules(['<b>What do Off, Subtle and Full do?</b> Off: no XP or levels. Subtle: a level line and XP in the toast. Full: also a level card, the week’s quest and XP on each row. Your goals and results are the same in all three.']), ''),
    ]],
  ]),
};

// ---------- #184 modules ----------
const navOf = (items, active = 'Today') => L.navPhone(active, items);
const N = { today: ['Today', 'home', '#'], goals: ['Goals', 'flag', '#'], tasks: ['Tasks', 'list', '#'], journal: ['Journal', 'pen', '#'], more: ['More', 'more', '#'] };
const modules = {
  file: 'P2-ModulesM14.dc.html', title: 'Modules off: what each leaves behind', w: 1200, h: 980, row: 23,
  body: board('Modules', 'Request #184. Tasks and projects, Journal, Reading and Ideas (owner). Nothing is deleted by switching off; whatever belongs to a module that is off is left out, never greyed.', [
    slice('a', 'Five tabs', `<div style="position: relative;">${navOf([N.today, N.goals, N.tasks, N.journal, N.more])}</div>`, 'All on. Tabs share the width equally.'),
    slice('a', 'Four tabs', `<div style="position: relative;">${navOf([N.today, N.goals, N.journal, N.more])}</div>`, 'Tasks off (or Journal off: Today, Goals, Tasks, More). Below 14em: two rows of two (P1-NavReflow).'),
    slice('a', 'Three tabs', `<div style="position: relative;">${navOf([N.today, N.goals, N.more])}</div>`, 'Both off. Below 14em three stacked rows would be too tall: the labels wrap under their icons instead, one row. Laptop sidebar: the items are simply left out.'),
    slice('b', 'Capture', rules(['With Tasks off the “+” capture button is left out everywhere (phone Today, laptop title rows).']), ''),
    slice('c', 'Switching off', `${toast2('Tasks turned off', 'Your tasks are kept.', { undo: true })}`, 'No confirmation; the toast with Undo. Switch descriptions in P2-AppearanceM14. Mixed goals keep counting their projects’ tasks; the goal page’s project row reads “Project · Tasks are off · still counts” with no link.'),
    slice('c', 'Journal: hide vs erase', rules(['The module switch only hides: entries are kept, locked, and come back. Journal settings’ destructive action is renamed “Erase journal” (title “Erase your journal”, same typed “delete” flow and words otherwise), so “turn off” only ever means hiding.']), ''),
    slice('d', 'A route that’s off', rules(['/tasks*, /projects*, /journal* while off: the page title and “Tasks are off.” / “Journal is off.” with a text link “Turn it on in Appearance and names”. A link into it (a goal’s project, a Today row) isn’t shown.']), ''),
    slice('e', 'Today and Results', rules(['Tasks off: no Tasks due section, no task lines in Results, no task XP line (earned task XP still counts in the total). Journal off: no journal lines. Mood, areas and freezes aren’t modules (mood follows consent in P3; freezes follow Game).']), ''),
    slice('f', 'Journal on again', rules(['Never set up: the Journal tab opens the set-passphrase screen as today. Set up before: it opens locked.']), ''),
    slice('g', 'Another device', rules(['A screen of a module switched off elsewhere stays until the user leaves it (an open sheet or editor can still save). After that the nav and routes follow the switch.']), ''),
    slice('h', 'Help', rules(['<b>What does turning a module off do?</b> Hides it everywhere. Nothing is deleted, and turning it back on brings everything back.']), ''),
  ]),
};

module.exports = [m14Rules, customize, sectionStates, appearance, appearanceStates, darkSet, todayCompact, settingsGame, gameBoard, modules];
