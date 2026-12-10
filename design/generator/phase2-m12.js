// Answers to design requests #173–#176 (M12 achievements and weekly quests). Rows 18–19 of the Phase 2 page.
const L = require('./lib.js');
const { HC, HABITS, weekLabel } = require('./data.js');
const { c, icon, label, LABEL, h1, h2, p, small, sectionHead, phone, topBar, bar } = L;
const { slice, rules, board, boardRows, toast2, frame, table, lapPage, SIDE_P2 } = require('./answers.js');
const NAV = L.NAV_P2;

// ---------- catalogue (#173a–d) ----------
const CATALOGUE = [
  ['first-tick', 'First tick', 'Tick a habit for the first time.', '1 tick', 'Always'],
  ['linked', 'Linked up', 'Link a habit to a goal.', '1 link', 'Always'],
  ['run-7', 'First 7-day run', 'One habit done on 7 of its due days in a row.', '7 due days', 'Always'],
  ['run-30', '30-day run', 'One habit done on 30 of its due days in a row.', '30 due days', 'Always'],
  ['run-100', '100-day run', 'One habit done on 100 of its due days in a row.', '100 due days', 'Always'],
  ['perfect-1', 'First perfect week', 'Every habit due hit its target in one week.', '1 week', 'Always'],
  ['perfect-4', '4 perfect weeks', 'Four perfect weeks, in total.', '4 weeks', 'Always'],
  ['perfect-12', '12 perfect weeks', 'Twelve perfect weeks, in total.', '12 weeks', 'Always'],
  ['days-100', '100 days of one habit', 'One habit done on 100 days, in total.', '100 days', 'Always'],
  ['days-365', '365 days of one habit', 'One habit done on 365 days, in total.', '365 days', 'Always'],
  ['ticks-1000', '1,000 ticks', 'Ticks across all your habits.', '1,000 ticks', 'Always'],
  ['goal-1', 'First goal reached', 'Mark a goal achieved.', '1 goal', 'Always'],
  ['goal-5', '5 goals reached', 'Five goals marked achieved.', '5 goals', 'Always'],
  ['review-1', 'First weekly review', 'Open the week’s results.', '1 review', 'Always'],
  ['review-12', '12 weekly reviews', 'Twelve weeks reviewed.', '12 reviews', 'Always'],
  ['back', 'Back again', 'Tick a habit after 7 or more days away.', '1 return', 'Always'],
  ['tasks-50', '50 tasks done', 'Fifty tasks marked done.', '50 tasks', 'Tasks on'],
  ['journal-30', '30 journal days', 'Something written in the journal on 30 days.', '30 days', 'Journal on'],
];
const QUESTS = [
  ['pair', '&lt;Habit&gt; &lt;N&gt; days and journal &lt;M&gt; days', 'The habit’s days (its weekly target, or its due days) + journal days (5, or 3 in a short week)', '+100', 'Journal on and set up; a habit due 3+ days'],
  ['area', 'Hit every &lt;Area&gt; target', 'Each habit in the area hits its target (up to 3 parts listed; more read “and 2 more”)', '+75', 'An area with 2+ live habits'],
  ['habit', '&lt;Habit&gt; on &lt;N&gt; days', 'The habit with the lowest share of due days done over the last 4 weeks; N = its weekly target or due days', '+50', 'Any live habit due 2+ days'],
  ['mood', 'Log mood on 7 days', 'Mood days (one per day picked)', '+50', 'Mood on (and consented, P3)'],
  ['tasks', 'Finish 5 tasks', 'Tasks marked done this week', '+50', 'Tasks on and 5+ open tasks'],
];

const m12Rules = {
  file: 'P2-M12Rules.dc.html', title: 'M12 rules: achievements and quests', w: 1200, h: 2520, row: 18,
  body: boardRows('M12 rules', 'Request #173. Owner: achievements give no XP; past history unlocks at once; the app picks the quests; Game Off hides both. Everything is derived in code (pure functions, client and server): no new table, no migration.', [
    [1, [
      slice('a', 'The catalogue', `${table(['Title', 'Earned when', 'Counts', 'Shown'], CATALOGUE.map((r) => [r[1], r[2], r[3], r[4]]))}`, 'Fixed in code, keyed by the first column’s key (the `ref_id`). It can grow in a later version: the count then reads “5 of 20”. A tile whose module is off is left out unless it was earned.')
    ]],
    [3, [
      slice('b', 'Runs, not streaks', rules(['A run is one habit done on its due days in a row: a day it isn’t due is skipped, a freeze bridges a day (adds nothing). Times-a-week habits: each week that hit its target counts its done days. The word is “run”, never “streak”.', 'Tile progress names the habit closest: “4 of 7 · Read 20 pages”.']), ''),
      slice('c', '“100 workouts”', rules(['Becomes “100 days of one habit”, so it works for any habit. A day counts when the habit was done (an amount habit: the day reached its target). On unlock the habit is recorded in the tile’s line: “Workout · 3 Mar”.']), ''),
      slice('d', 'Perfect weeks', rules(['In total, never in a row. A perfect week is the freeze rule (#161f): every habit due that week hit its target, a covered day leaves both target and ticks. A week with nothing due isn’t perfect.']), ''),
      slice('e', 'From history', rules(['On the first load after M12, and on a fresh device, everything the log already earns unlocks at once. Each is dated the day the log earned it. They are announced as one line (#176b), never one toast each.']), ''),
      slice('f', 'What an unlock gives', rules(['No XP (owner). A toast, the Celebrations animation and the Haptics buzz (#176). Unlocking never checks for a level.']), ''),
      slice('g', 'Never lost', rules(['The first device that sees an unlock writes one `achievement_unlocked` event (ref_id = key, local_date = the day earned). Two devices write one (unique key). Nothing removes it: an undo, a purge, a deleted habit. The tile then reads from the event, not the log.']), ''),
      slice('h', 'Hidden ones', rules(['None. Every achievement is listed from the start with what earns it.']), ''),
      slice('i', 'Quest picks', `${table(['Template', 'Parts', 'XP', 'Needs'], QUESTS.map((r) => [r[1], r[2], r[3], r[4]]))}`, 'The app picks up to 3 at the week’s first day: the templates that apply, at most one each, ordered by a hash of the user id and the week’s first date, so every device gets the same three. Habits, schedules and areas as they were at the start of that day.'),
      slice('j', 'Finishing a quest', rules(['Done when every part is met inside the week (the user’s week start, #186). Ticks count as for goals (counted ticks; a covered day is not a done day, #173n). A late tick inside the 7-day window counts, even after the week ended, and pays its XP then.']), ''),
      slice('k', 'Quest XP', rules(['Fixed per template: +100, +75, +50. Paid once per quest per week as one `quest_completed` event (ref_id = week’s first date + “:” + template key). Undoing the tick that finished it keeps it.']), ''),
      slice('l', 'A habit changes mid-week', rules(['A part keeps the target it had at the week’s start. A habit archived or deleted mid-week drops its part; the quest is judged on the rest. A quest left with no part is removed from the page: “Ended: its habit was archived.” shows on its card until the week ends.']), ''),
      slice('m', 'Game intensity', rules(['Off: the Quests and Achievements rows, pages and toasts are left out. Quests are still picked and finished and achievements still unlock, as events; their XP counts in the total like every tick’s while Off (#206). Subtle: both pages in More, toasts. Full: also the quest card on Today.']), ''),
      slice('n', 'Freezes', rules(['A freeze never counts towards a quest. It covers the day for area scores and perfect weeks only.']), ''),
      slice('o', 'Last week', rules(['Under this week’s cards, a “Last week” block lists last week’s quests until its 7-day window closes (Done · +100 XP, or “2 of 3 parts”). No older history.']), ''),
      slice('p', 'A new account', rules(['Quests start in the first week that begins after the first habit was made: before that the page reads “Your first quests come on Monday.” (the week’s first day name).']), ''),
    ]],
  ]),
};

// ---------- #174 achievements ----------
const tile = (t, d, { got = false, date = '', prog = null, isNew = false, sub = '' } = {}) => `<button aria-label="${t}, ${got ? `earned ${date}` : `not yet, ${d}`}" style="text-align: left; font: inherit; background: transparent; display: flex; flex-direction: column; gap: 8px; padding: 14px; min-width: 0; border: ${got ? `2px solid ${c('ink')}` : `1px dashed ${c('muted')}`}; color: ${got ? c('ink') : c('muted')};">
  <span style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; width: 100%;"><span style="width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; ${got ? `background: ${c('ink')}; color: ${c('inv')};` : `border: 1px solid ${c('muted')};`}">${icon('trophy', 20, 2)}</span>${isNew ? `<span style="${LABEL} border: 2px solid ${c('ink')}; padding: 2px 6px; color: ${c('ink')};">New</span>` : ''}</span>
  <span style="font-size: 14px; font-weight: 700; line-height: 1.3; ${got ? '' : `color: ${c('ink2')};`}">${t}</span>
  <span class="num" style="font-size: 12px; line-height: 1.35;">${got ? `${sub ? sub + ' · ' : ''}${date}` : d}</span>
  ${prog !== null ? bar(prog, { h: 3, color: c('muted') }) : ''}
</button>`;
const ACH_TILES = [
  tile('First 7-day run', '', { got: true, date: '6 Dec', isNew: true, sub: 'Read 20 pages' }),
  tile('First goal reached', '', { got: true, date: '2 Nov', sub: 'Read 6 books' }),
  tile('Back again', '', { got: true, date: '18 Oct' }),
  tile('First weekly review', '', { got: true, date: '11 Oct' }),
  tile('First tick', '', { got: true, date: '4 Oct' }),
  tile('4 perfect weeks', '2 of 4 weeks', { prog: 50 }),
  tile('100 days of one habit', '61 of 100 · Workout', { prog: 61 }),
  tile('12 weekly reviews', '9 of 12', { prog: 75 }),
];
const achScreen = {
  file: 'P2-AchievementsM12.dc.html', title: 'Achievements · final', w: 390, h: 1180, row: 18,
  body: phone(`
    ${topBar('More', { back: 'P2-MoreFinal.dc.html' })}
    <div style="display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; flex-wrap: wrap;">${h1('Achievements', 40, 'font-size: min(40px, 11vw);')}<span class="num" style="font-size: 14px; font-weight: 600; padding-bottom: 4px;">5 of 18</span></div>
    ${p('Milestones you’ve passed. They can’t be lost.', 'font-size: 14px;')}
    <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 9.5em), 1fr)); gap: 10px;">${ACH_TILES.join('')}</div>
    ${small('Earned first, newest first; then the rest, closest to done first. 10 more below.')}
  `, { nav: 'More', navItems: NAV }),
};
const lapAch = {
  file: 'L2-Achievements.dc.html', title: 'Achievements · laptop', w: 1280, h: 900, row: 18, expand: true,
  body: lapPage('Achievements', SIDE_P2, `
    ${L.lapHead(label('5 of 18', `color: ${c('muted')};`), 'Achievements')}
    ${p('Milestones you’ve passed. They can’t be lost.', 'font-size: 15px;')}
    <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(11em, 1fr)); gap: 12px;">${ACH_TILES.join('')}</div>
  `),
};
const sheetBody = (t, lines, link) => `<div style="display: flex; flex-direction: column; gap: 10px;"><span style="font-size: 15px; font-weight: 700;">${t}</span>${lines.map((l) => `<span class="num" style="font-size: 14px; line-height: 1.45;">${l}</span>`).join('')}${link ? L.btnText(link) : ''}</div>`;
const achStates = {
  file: 'P2-AchievementStates.dc.html', title: 'Achievements: every state', w: 1200, h: 1460, row: 18,
  body: board('Achievements', 'Request #174. Phone P2-AchievementsM12, laptop L2-Achievements. Tiles are buttons that open a detail sheet; dashed = not yet, 2px ink = earned. No signal colour on this page.', [
    slice('a', 'Laptop', rules(['A sidebar item in the lower group (#207). The 720px column; tiles fill it at 11em minimum (4 across at 720px). Help at the title row’s right end.']), ''),
    slice('b', '320px and 200% text', `${frame(tile('A long achievement name that wraps', '61 of 100 · Workout', { prog: 61 }), 200)}`, 'Tiles are minmax(9.5em, 1fr): two across at 390px and 100%, one across at 320px at 200%. A one-column tile is the same tile, full width. Titles wrap (no ellipsis); the line under wraps.'),
    slice('c', 'Tile states', `${tile('First tick', 'Not yet', { prog: 0 })}${tile('First 7-day run', '', { got: true, date: '6 Dec', isNew: true, sub: 'Read 20 pages' })}`, 'Not started: “Not yet” and an empty bar. In progress: “61 of 100” (counts) or “2 of 4 weeks”, “4 of 7 · Read 20 pages”. Earned: the date, “6 Dec” (“6 Dec 2025” in an earlier year). “New” (2px ink label) shows until this device has shown the page once, then clears.'),
    slice('d', 'Detail sheet', `${sheetBody('First 7-day run', ['One habit done on 7 of its due days in a row.', 'Earned Sun 6 Dec by Read 20 pages.'], 'Open Read 20 pages')}${sheetBody('100 days of one habit', ['One habit done on 100 days, in total.', 'Workout is closest: 61 of 100 days.'], '')}`, 'Sheet title is the achievement; Close only. Accessible names: “First 7-day run, earned 6 December” / “100 days of one habit, not yet, 61 of 100”. Laptop: the same sheet as a 480px right panel.'),
    slice('e', 'Empty, loading, error', rules(['Empty (nothing earned): the tiles still list; above them “Nothing earned yet. Your first one comes with your first tick.”', 'Loading: the title row only (TitleOnly, after 300 ms); a fresh device before its first pull: “Getting your habits…” as Today.', 'Error: DataError, full screen, Try again.']), ''),
    slice('f', 'Order, no filter', rules(['Earned first, newest first. Then not yet, highest share done first; ties in catalogue order. No filter.']), ''),
    slice('g', 'The count', rules(['“5 of 18”: earned over every tile shown. A tile of a module that’s off and not earned isn’t counted.']), ''),
    slice('h', 'Source gone', rules(['The tile keeps its line from the event (“Read 20 pages · 6 Dec”). The sheet reads “Earned Sun 6 Dec by a habit since deleted.” and has no link.']), ''),
    slice('i', 'Game Off', rules(['The More row is left out. A deep link opens the page with “Achievements show when the game is on.” and a text link “Game settings”. Nothing is lost while Off; they unlock silently and show when it’s back on.']), ''),
    slice('j', 'More row at 320px', rules(['“Achievements” and “5 of 18” on one line down to 15.5em; below that, the count goes under the name as the row’s subline.']), ''),
    slice('k', 'Help', rules(['<b>What are achievements?</b> Milestones from your own history, like your first 7-day run. They give no XP.', '<b>Can I lose one?</b> No. Once earned it stays, even if you undo a tick or delete the habit.', '<b>Why does 100 days show 61?</b> It counts the days your closest habit was done, in total.']), ''),
  ]),
};

// ---------- #175 quests ----------
const part = (n, a, b, unit, { done = false, inv = false, cant = false } = {}) => `<div style="display: flex; flex-direction: column; gap: 4px;"><div class="num" style="display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; font-size: 13px;"><span style="font-weight: 600;">${n}</span><span>${cant ? 'Can’t be reached this week' : (unit === 'this week' && a >= b ? 'Target hit' : `${a} of ${b} ${unit}`)}</span></div>${bar(Math.min(100, Math.round(a / b * 100)), { h: 3, color: inv ? c('inv') : c('ink'), track: inv ? c('muted') : c('track') })}</div>`;
const qcard = (t, parts, xp, { done = false, note = '' } = {}) => `<div style="display: flex; flex-direction: column; gap: 10px; padding: 14px; border: 2px solid ${c('ink')}; ${done ? `background: ${c('ink')}; color: ${c('inv')};` : ''}"><div style="display: flex; justify-content: space-between; gap: 10px; align-items: flex-start; flex-wrap: wrap;"><span style="font-size: 16px; font-weight: 700; line-height: 1.25; flex: 1 1 12em;">${t}</span><span class="num" style="font-size: 13px; font-weight: 700; ${done ? '' : `color: ${c('signal')};`} flex-shrink: 0;">${done ? 'Done · ' : ''}${xp}</span></div>${parts.join('')}${note ? `<span style="font-size: 13px; line-height: 1.4; ${done ? '' : `color: ${c('muted')};`}">${note}</span>` : ''}</div>`;
const Q1 = qcard('Workout 3 days and journal 5 days', [part('Workout', 2, 3, 'days'), part('Journal', 4, 5, 'days')], '+100 XP');
const Q2 = qcard('Hit every Craft target', [part('Code for an hour', 3, 4, 'this week'), part('Write 300 words', 2, 2, 'this week')], '+75 XP');
const Q3 = qcard('Log mood on 7 days', [part('Mood', 7, 7, 'days', { inv: true })], '+50 XP', { done: true });
const questsScreen = {
  file: 'P2-QuestsM12.dc.html', title: 'Weekly quests · final', w: 390, h: 1180, row: 19,
  body: phone(`
    ${topBar('More', { back: 'P2-MoreFinal.dc.html' })}
    <div style="display: flex; flex-direction: column; gap: 4px;">${label('7–13 Dec · ends Sunday', `color: ${c('muted')};`)}${h1('This week’s quests', 40, 'font-size: min(40px, 11vw);')}</div>
    ${p('Optional. Picked from your own habits at the start of each week. Skipping one costs nothing.', 'font-size: 14px;')}
    ${Q1}${Q2}${Q3}
    <div style="display: flex; flex-direction: column;">${sectionHead('Last week')}
      ${L.listRow('Read 20 pages on 5 days', { right: 'Done · +50 XP', chevron: false })}
      ${L.listRow('Hit every Health target', { right: '2 of 3 parts', chevron: false, last: true })}
    </div>
  `, { nav: 'More', navItems: NAV }),
};
const lapQuests = {
  file: 'L2-Quests.dc.html', title: 'Quests · laptop, and Today Full', w: 1280, h: 980, row: 19, expand: true,
  body: lapPage('Quests', SIDE_P2, `
    ${L.lapHead(label('7–13 Dec · ends Sunday', `color: ${c('muted')};`), 'This week’s quests')}
    ${p('Optional. Picked from your own habits at the start of each week. Skipping one costs nothing.', 'font-size: 15px;')}
    <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(18em, 1fr)); gap: 12px;">${Q1}${Q2}${Q3}</div>
  `, { aside: `${label('Today’s aside, Game Full')}${L.levelFull()}
    <a href="P2-QuestsM12.dc.html" style="display: flex; flex-direction: column; gap: 8px; padding: 12px 14px; border: 2px solid ${c('ink')}; text-decoration: none; color: ${c('ink')};"><div style="display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap;">${label('Quest')}<span class="num" style="font-size: 12px; font-weight: 700; color: ${c('signal')};">+75 XP</span></div><span style="font-size: 15px; font-weight: 700;">Hit every Craft target</span>${bar(83, { h: 3 })}<span class="num" style="font-size: 12px;">5 of 6 · 1 of 3 quests done</span></a>
    ${small('On laptop the quest card sits under the level card, at the top of the aside.')}` }),
};
const questStates = {
  file: 'P2-QuestStates.dc.html', title: 'Quests: every state', w: 1200, h: 1520, row: 19,
  body: board('Weekly quests', 'Request #175. Phone P2-QuestsM12, laptop L2-Quests. Optional and forgiving: no penalty words, no red. Signal only for the XP figure; a finished card is ink-filled.', [
    slice('a', 'Laptop', rules(['A sidebar item in the lower group (#207), the 720px column, cards in a grid of 18em minimum (2 across). On Today (Full) the card sits at the top of the aside under the level card.']), ''),
    slice('b', '320px at 200%', `${frame(qcard('Hit every target for Learning a new language', [part('Practise Portuguese vocabulary', 1, 4, 'this week')], '+75 XP'), 240)}`, 'The XP drops under the title (flex-wrap) and the part row’s count under its name. Long titles and habit names wrap; no ellipsis.'),
    slice('c', 'Card states', `${qcard('Read 20 pages on 5 days', [part('Read 20 pages', 0, 5, 'days')], '+50 XP')}${qcard('Workout 3 days and journal 5 days', [part('Workout', 3, 3, 'days'), part('Journal', 1, 5, 'days', { cant: true })], '+100 XP', { note: 'Can’t be finished this week. It costs nothing.' })}`, 'Not started: 0 of N. Partly: as drawn. A part that can’t be reached (fewer days left than needed): “Can’t be reached this week”, and the card’s note. Finished (also late): ink fill, “Done · +100 XP”. Week over, unfinished: only in Last week, “2 of 3 parts”.'),
    slice('d', 'Part rows', rules(['Habit days: “Workout · 2 of 3 days”. Target hit: “Code for an hour · 3 of 4 this week”, then “Target hit”. Journal: “Journal · 4 of 5 days”. Mood: “Mood · 6 of 7 days”. Amount habit: “Drink water · 3 of 5 days” (days that reached its target). Tasks: “Tasks · 2 of 5 done”.', '“1 of 3 days” (the unit stays plural after “of”); a count never passes its target: “3 of 3”.']), ''),
    slice('e', 'No quests, fewer than 3', rules(['None apply: “No quests this week. They’re picked from your habits: add a habit and they’ll come next week.” with a Secondary “Add a habit”.', 'One or two apply: only those cards; nothing says why there aren’t three.', 'New account: “Your first quests come on Monday.”']), ''),
    slice('f', 'Loading and error', rules(['The picks are worked out with the habits’ first read: the title row only (TitleOnly after 300 ms) until then. Error: DataError.']), ''),
    slice('g', 'Swap, skip, hide', rules(['None. Ignoring a quest is skipping it; nothing to tap. (“Skipping one costs nothing.” says so.)']), ''),
    slice('h', 'Today card (Full only)', rules(['The unfinished quest closest to done (highest share; ties by page order). Kicker “Quest”, the XP, title, one 3px bar of all parts, and “5 of 6 · 1 of 3 quests done”. Links to Quests. All done, or none: no card.', 'A tick that finishes one: the tick toast gets a line (P2-M12Moments). The card then shows the next quest.']), ''),
    slice('i', 'Words', rules(['Titles are plain sentences: “Workout 3 days and journal 5 days”, never “×” or “→”. Template words in P2-M12Rules (i).']), ''),
    slice('j', 'Game Off', rules(['As Achievements: no More row; a deep link reads “Quests show when the game is on.” with “Game settings”. Quests finish and their XP accrues while Off, as ticks’ does; nothing shows (#206).']), ''),
    slice('k', 'Week label', rules(['“7–13 Dec · ends Sunday” (no week numbers). With another week start: “5–11 Dec · ends Friday”. Across months: “28 Dec–3 Jan”.']), ''),
    slice('l', 'More row', rules(['Right text: “1 of 3” (done of this week’s). None this week: no right text.']), ''),
    slice('m', 'Help', rules(['<b>What is a quest?</b> A small goal for this week, picked from your own habits, with bonus XP.', '<b>Do I have to do them?</b> No. Skipping one costs nothing.', '<b>What if I don’t finish?</b> Nothing happens. A late tick, up to 6 days back, still counts.', '<b>When do new ones come?</b> At the start of each week.']), ''),
  ]),
};

// ---------- #176 moments ----------
const moments = {
  file: 'P2-M12Moments.dc.html', title: 'M12 moments: unlocks and finished quests', w: 1200, h: 960, row: 19,
  body: board('Moments', 'Request #176. One toast per tap, a line per thing it caused; nothing new is a badge; nothing sends a push.', [
    slice('a', 'A tick that finishes a quest', `${toast2('+1 → Get fit by March · 19/48', 'Quest done · Workout 3 days and journal 5 days', { xp: '+115 XP' })}`, 'The tick’s toast gains a second line; the XP chip adds the quest’s XP. Undo takes back the tick only: the quest stays done and its XP stays (it’s never lost). A merged run of taps (#166e) adds the line once.'),
    slice('a', 'A tick that unlocks one', `${toast2('+1 → Read 12 books in 2027 · 9/12', 'Achievement · First 7-day run', { xp: '+15 XP' })}`, 'Same toast, a line “Achievement · &lt;title&gt;”; two or more in one tap: “2 achievements earned”, Undo kept, no See (#204). Both at once: two lines, quest first. Journal, mood and Results moments use the same line in their own toast (or a toast of their own if they have none: “Quest done · Log mood on 7 days”, chip “+50 XP”, no Undo).'),
    slice('b', 'Several at once', `${toast2('3 achievements earned', '', { undo: false })}`, 'From history (first load, fresh device) or a tap that earns 2+: one line, “3 achievements earned”, with a “See” action to Achievements in place of Undo (a tap’s toast keeps Undo and reads “2 achievements earned” on its line).'),
    slice('c', 'Animation and buzz', rules(['No bigger moment than the toast: the trophy is the toast’s only addition. Celebrations on: the same slide-up as every toast. Haptics on: a second 10 ms buzz 80 ms after the tick’s. Reduced motion: the toast appears without sliding; the buzz follows Haptics only.']), ''),
    slice('d', 'Crossing a level', rules(['Quest XP can cross a level: the Level-up sentence lists quests with the other sources, “It came from 12 ticks, 1 weekly target and 1 quest over 6 days.” (#202). The tick toast is held as for any level-up. Achievements give no XP, so never.']), ''),
    slice('e', 'Results', rules(['Two blocks after the goal shifts: Quests and Achievements (P2-M12Answers #203).']), ''),
    slice('f', 'Welcome back', rules(['No mention.']), ''),
    slice('g', 'Game Off and Subtle', rules(['Subtle: the toast lines as drawn. Off: no quest or achievement line, toast or Results block; events are still recorded.']), ''),
    slice('h', 'No badges', rules(['Nothing marks the More row or nav. The only “New” is on the tile itself.']), ''),
    slice('i', 'No push', rules(['Quests and achievements never send a notification. Reminders never mention them.']), ''),
    slice('j', 'Screen readers', rules(['The toast’s `role="status"` text is its lines in order: “Plus 1, Get fit by March, 19 of 48. Quest done, Workout 3 days and journal 5 days. Plus 115 XP.”']), ''),
    slice('k', 'Help lines', rules(['Under Game: “Finishing a quest adds its XP. Achievements give no XP: they’re a record. Undoing a tick never takes either back.”']), ''),
  ]),
};

const m12Answers = {
  file: 'P2-M12Answers.dc.html', title: 'M12: gaps met building', w: 1200, h: 2000, row: 19,
  body: board('M12 answers', 'Requests #202–#211. Where it says “as built”, what was built stands.', [
    slice('202', 'Level-up sentence', rules(['Quests join the list of sources in the existing sentence: “1,500 XP. It came from 61 ticks, 4 weekly targets, 9 mood check-ins and 2 quests over 23 days. XP never goes down.” Singular “1 quest”. A quest and a tick that cross together are simply both in the list. The held toast as built.']), ''),
    slice('203', 'Results blocks', `${L.sectionHead('Quests', '2 of 3 done')}${L.listRow('Workout 3 days and journal 5 days', { right: 'Done · +100 XP', chevron: false })}${L.listRow('Hit every Craft target', { right: '2 of 3 parts', chevron: false, last: true })}${L.sectionHead('Achievements', '1')}${L.listRow('First 7-day run', { right: 'Sun 6 Dec', chevron: false, last: true })}`, 'For the week shown. After the goal shifts, before mood. Quests: one row per quest that week, “Done · +N XP” or “N of M parts”; a week with no quests leaves the block out. Achievements: those earned that week, with the day; none leaves it out. Laptop: the same blocks in the main column. The footer stays “Reviewed on Sunday · +25 XP”: there is no weekly total, and quest XP shows only on its rows (#211). Game Off: both left out.'),
    slice('204', 'Two or more in one tap', `${toast2('+1 → Read 12 books in 2027 · 9/12', '2 achievements earned', { xp: '+15 XP' })}`, 'The tick’s toast keeps Undo; its line reads “2 achievements earned”. No See (one action per toast); they show “New” on the page.'),
    slice('205', 'Picks and ties', rules(['Accepted: a stable 32-bit hash of the week’s first date and the id orders candidates, so devices agree. Rules first, hash for ties: <b>habit</b> takes the lowest share of due days done over the last 4 weeks (P2-M12Rules i); <b>pair</b> the habit with the most due days this week; <b>area</b> the area with the most live habits. The hash breaks ties and orders the templates.']), ''),
    slice('206', 'Game Off', rules(['As built: quests finish and achievements unlock as events while Off, and quest XP counts in the total like every tick’s (Off hides XP; it never stops it). Nothing is shown. Turning the game back on shows no toast or level-up for them (the level mark moves, #183f).']), ''),
    slice('207', 'Laptop entry', `<div style="width: 240px;">${L.sidebar('Quests', SIDE_P2)}</div>`, 'The sidebar’s lower group gains items as they ship, like Results and Reminders: Results, Quests, Achievements (Game Subtle or Full), Reading and Ideas (module on; M13), Reminders, Settings; Trends joins at M14. No More item on laptop.'),
    slice('210', 'Ended lines', rules(['A quest whose only habit went away: “Ended: its habit was archived.” / “Ended: its habit was deleted.” An area quest whose habits all went away: “Ended: its habits were archived.” / “…were deleted.” / mixed “Ended: its habits were archived or deleted.” A pair quest that keeps its journal part isn’t ended; only the habit’s part drops. Restoring a deleted habit in the same week brings its part back and removes the line.']), ''),
    slice('211', 'Results footer', rules(['No change: the footer keeps “Reviewed on Sunday · +25 XP” and shows no weekly total. Quest XP appears only on the Quests block’s rows (“Done · +100 XP”). This corrects #203’s “footer total” line.']), ''),
    slice('208a', 'Not-yet sheet, no source', rules(['The description, then “9 of 12 so far.” (counts) and no link: “12 weekly reviews”, “50 tasks done”, “30 journal days”.']), ''),
    slice('208b', 'New on a fresh device', rules(['Only achievements earned in the last 7 days are New; older ones from history aren’t.']), ''),
    slice('208c', 'Source purged', rules(['As built: “Earned Sun 6 Dec by a habit since deleted.” (“by a goal since deleted.”), deleted or purged alike.']), ''),
    slice('208d', 'Target hit', rules(['Yes: a target part, once met, reads “Target hit” in place of “3 of 4 this week”, its bar full.']), ''),
  ]),
};

module.exports = [m12Rules, achScreen, lapAch, achStates, questsScreen, lapQuests, questStates, moments, m12Answers];
