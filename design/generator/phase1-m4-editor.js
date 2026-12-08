// Answer to design request #89 (goal editor clarity). Row 17 of the Phase 1 page.
const L = require('./lib.js');
const GE = require('./goal-editor-parts.js');
const { c, h1, p, topBar, LABEL } = L;

const wideHead = (title, sub) => `<div style="display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; border-bottom: 2px solid ${c('ink')}; padding-bottom: 14px;">
  ${h1(title, 48, 'letter-spacing: -0.04em;')}<span style="font-size: 14px; color: ${c('ink2')}; max-width: 560px; text-align: right; line-height: 1.45;">${sub}</span>
</div>`;
const slice = (n, title, inner, note) => `<div style="display: flex; flex-direction: column; gap: 10px; min-width: 0;">
  <span style="${LABEL}">${n ? `<span class="num">${n}</span> · ` : ''}${title}</span>
  <div style="border: 1px solid ${c('rule')}; padding: 16px; display: flex; flex-direction: column; gap: 14px;">${inner}</div>
  ${note ? p(note, 'font-size: 13px;') : ''}
</div>`;
const rules = (items) => `<div style="display: flex; flex-direction: column; gap: 8px; font-size: 13px; line-height: 1.45;">${items.map((s) => `<span>${s}</span>`).join('')}</div>`;
const sub = (t) => `<span style="${LABEL} color: ${c('muted')};">${t}</span>`;
const big = (t, s) => `<span style="font-size: ${s}px; line-height: 1.35;">${t}</span>`;

const consForm = `${topBar('New goal', { sync: null, back: 'P1-Goals.dc.html' })}
  ${L.field('Goal', 'Ship GritHouse Phase 1', { id: 'g89-name' })}
  ${GE.typePick(1)}
  ${GE.feeds([['Code for an hour', '4 times a week · its week counts at 4 ticks', true], ['Run', '3 times a week · its week counts at 3 ticks', true], ['Stretch, 10 min', 'Daily · its week counts at 7 ticks', false]])}
  ${GE.suffixField('Target', '10', 'weeks', { id: 'g89-t', hint: GE.HINT_CONS })}
  <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;">${L.field('Starts', '2027-01-04', { id: 'g89-s', type: 'date' })}${L.field('Ends', '2027-03-28', { id: 'g89-e', type: 'date' })}</div>
  ${GE.readBack([GE.RB.cons])}
  ${L.btnPrimary('Create goal', { ic: null })}`;

const bigCards = `<div style="display: flex; flex-direction: column; gap: 8px;"><span style="font-size: 26px; font-weight: 600; line-height: 1.25;">How habits count</span><div role="group" aria-label="How habits count" style="display: flex; flex-direction: column;">${GE.TYPES.map(([t, a, ex], i) => `<button aria-pressed="${i === 1}" style="box-sizing: border-box; border: 2px solid ${c('ink')}; ${i ? 'margin-top: -2px;' : ''} background: ${i === 1 ? c('ink') : 'transparent'}; color: ${i === 1 ? c('inv') : c('ink')}; padding: 10px 14px; text-align: left; display: flex; flex-direction: column; gap: 4px;"><b style="font-size: 28px; line-height: 1.2;">${t}</b><span style="font-size: 26px; line-height: 1.3;">${a}</span><span style="font-size: 24px; line-height: 1.35;">${ex}</span></button>`).join('')}</div></div>`;
const bigTarget = `<div style="display: flex; flex-direction: column; gap: 6px;"><span style="font-size: 26px; font-weight: 600;">Target</span><div style="display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px;"><span class="num" style="width: 7em; min-height: 48px; box-sizing: border-box; border: 2px solid ${c('ink')}; padding: 6px 12px; font-size: 30px;">10</span><span style="font-size: 30px; font-weight: 600;">weeks</span></div><span style="font-size: 24px; color: ${c('muted')}; line-height: 1.35;">${GE.HINT_CONS}</span></div>`;
const bigRead = `<div style="display: flex; flex-direction: column; gap: 8px; border-top: 2px solid ${c('ink')}; padding-top: 10px;"><span style="${LABEL} font-size: 22px;">This goal</span>${big(GE.RB.cons, 30)}</div>`;

const guide = {
  file: 'P1-GoalEditorGuide.dc.html', title: 'Goal editor: reading the goal back', w: 1200, h: 2640, row: 17,
  body: `<div style="padding: 48px 56px; display: flex; flex-direction: column; gap: 32px;">${wideHead('Goal editor, made plain', 'Request #89. The editor now says what each type adds up, shows each habit’s own weekly target, puts the unit beside the number, and reads the whole goal back in one sentence that updates as you type.')}
  <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 32px; align-items: start;">
    ${slice('01', 'A Consistency goal, new', consForm, 'The order changes: habits come straight after the type, because a Consistency target only makes sense next to the habits’ own weekly targets. Under Consistency each habit row adds “its week counts at N ticks”. The Target box has “weeks” beside it. “This goal” sits above Create goal.')}
    <div style="display: flex; flex-direction: column; gap: 32px;">
      ${slice('02', 'This goal · Total', `${sub('End date')}${GE.readBack([GE.RB.total])}${sub('No end date')}${GE.readBack(['Every tick of Workout and Run counts, from today. Aim: 48 workouts, no end date.'])}${sub('Editing, no start date')}${GE.readBack(['Every tick of Workout counts, from the day it was linked to Sunday 28 February 2027. Aim: 48 workouts, about 2.4 a week from now.'])}`, 'Pace “about N a week” only with an end date: what is still to go over the weeks left (whole weeks, this one included), one decimal, “.0” dropped. Editing says “from now” because some has already counted.')}
      ${slice('03', 'Nothing linked, no target yet', `${GE.readBack(['Nothing feeds this goal yet, so nothing will count. Tick a habit above, or link one later from its editor.'])}${GE.readBack(['A week counts when Code for an hour hits its weekly target.'])}`, 'No habit ticked: this sentence instead, for both types (a goal may be saved without habits). Target empty or not yet valid: the “Aim” part is left out, never an error here; errors stay on Save.')}
    </div>
    <div style="display: flex; flex-direction: column; gap: 32px;">
      ${slice('04', 'This goal · Consistency', `${sub('Weeks to spare')}${GE.readBack([GE.RB.cons])}${sub('None to spare')}${GE.readBack(['A week counts when Code for an hour hits its weekly target. Aim: 12 of the 12 weeks from 4 January 2027 to 28 March 2027: every week has to count.'])}${sub('More than the dates hold')}${GE.readBack(['A week counts when Code for an hour hits its weekly target.', 'Aim: 14 weeks, but 4 January 2027 to 28 March 2027 holds 12. Lower the target or move the end date.'], { warn: true })}${sub('No end date')}${GE.readBack(['A week counts when Code for an hour or Run hits its weekly target. Aim: 12 weeks, no end date.'])}${sub('Dates that cut a week')}${GE.readBack(['A week counts when Code for an hour hits its weekly target. Aim: 10 of the 12 weeks from 6 January 2027 to 28 March 2027: 2 weeks to spare.', 'The first week starts on a Wednesday, so it asks only for what fits in the days left.'])}`, 'Weeks are Monday to Sunday; the count is every week the dates touch, cut-short ones included, because a cut week can still count (P1-GoalDetailConsistency: it asks for the due days inside it, or N capped by the days left). The second line names each cut end: “The first week starts on a Wednesday…”, “The last week ends on a Thursday…”, or both in one line.')}
    </div>
  </div>
  <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 32px; align-items: start;">
    ${slice('05', 'Each habit’s weekly target', `${sub('Under Consistency')}${GE.check('Code for an hour', '4 times a week · its week counts at 4 ticks', true)}${GE.check('Stretch, 10 min', 'Daily · its week counts at 7 ticks', false)}${GE.check('Lights out by 11', 'Mon, Wed, Fri · its week counts at all 3', false)}${GE.check('Read 20 pages', 'Every day · its week counts at 7 ticks', false, true)}${sub('Under Total')}${GE.check('Code for an hour', '4 times a week', true, true)}`, 'The habit’s How often, as on its row elsewhere, then under Consistency what makes its week count. That target belongs to the habit and is changed in the habit editor, not here; Help says so (below).')}
    ${slice('06', '320 px · 200% text', `<div style="width: 280px; display: flex; flex-direction: column; gap: 14px;">${bigCards}${bigTarget}${bigRead}</div>`, 'Below 16em the cards are the control (P1-SegmentedReflow 02); each card keeps its sentence and its example. The unit wraps under the box when it doesn’t fit beside it. “This goal” is plain text at the reading size.')}
    ${slice('', 'Rules and words', rules([
      '<b>Live.</b> “This goal” follows every change (type, habits, target, unit, dates) as it happens, in an <code>aria-live="polite"</code> region, so a screen reader hears the new sentence after a pause. It is also shown when editing, the type locked or not.',
      '<b>Habits in the sentence.</b> In list order: “A”, “A or B”, “A, B or C”; four or more: “A, B, C or 2 more”. “Or”, because any one habit hitting its target counts the week. Total uses “and”: “Every tick of A and B counts”.',
      '<b>Dates.</b> Full month names. A year on both ends when either is outside the current year, as on Results. An empty start reads “from today” (new) or “from the day it was linked” (editing).',
      '<b>Spare weeks.</b> Weeks the dates touch minus the target: “N weeks to spare”, “1 week to spare”, “every week has to count” at 0. Below 0 it is the warning line: it doesn’t stop Save (the end date can move later) and is never red.',
      '<b>Unit.</b> The word beside Target is the Unit as typed (Total) or “weeks” (Consistency); with an empty Unit, “ticks”. A target of 1 takes the singular only for “week”/“tick”; a typed unit is used as typed.',
      '<b>Help · Goal editor</b> gains: “What is a habit’s weekly target?” It is the How often you set on the habit: 4 times a week means 4 ticks between Monday and Sunday. Change it in the habit, not the goal.',
    ]), '')}
  </div>
</div>`,
};

module.exports = [guide];
