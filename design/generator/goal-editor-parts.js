// Goal editor parts shared by P1-GoalEditor, L1-GoalEditor and the #89 boards.
const L = require('./lib.js');
const { c, icon, label, LABEL, sectionHead, small } = L;

const TYPES = [
  ['Total', 'Adds up ticks.', 'Workout ticked 3 times this week: +3.'],
  ['Consistency', 'Adds up weeks.', 'Code for an hour hits its 4 a week: that week +1.'],
];
const HINT_TOTAL = 'How many ticks in all, from every habit above.';
const HINT_CONS = 'How many weeks should count. A week counts when any one habit above hits its own weekly target.';
const HINT_UNIT = 'What one tick is, like “workouts”. Empty: “ticks”.';

const typeCells = (sel) => `<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1px; background: ${c('ink')}; border: 1px solid ${c('ink')};">
  ${TYPES.map(([t, a, ex], i) => `<div style="background: ${i === sel ? c('ink') : c('paper')}; color: ${i === sel ? c('inv') : c('ink')}; padding: 10px 12px; display: flex; flex-direction: column; gap: 4px;"><b style="font-size: 13px;">${t}</b><span style="font-size: 13px; line-height: 1.35;">${a}</span><span style="font-size: 12px; line-height: 1.35; ${i === sel ? '' : `color: ${c('ink2')};`}">${ex}</span></div>`).join('')}
</div>`;
const typePick = (sel) => `<div style="display: flex; flex-direction: column; gap: 10px;">${L.segmented(['Total', 'Consistency'], sel, { lbl: 'How habits count' })}${typeCells(sel)}</div>`;

const suffixField = (lbl, value, suffix, { id, hint = '' } = {}) => `<div style="display: flex; flex-direction: column; gap: 6px;">
  <label for="${id}" style="font-size: 13px; font-weight: 600;">${lbl}</label>
  <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px;"><input id="${id}" inputmode="numeric" value="${value}" aria-describedby="${id}-u ${id}-h" style="width: 7em; min-height: 48px; box-sizing: border-box; border: 2px solid ${c('ink')}; background: ${c('surface')}; color: ${c('ink')}; padding: 0 12px; font-size: 16px; border-radius: 0; font-variant-numeric: tabular-nums;"><span id="${id}-u" style="font-size: 16px; font-weight: 600;">${suffix}</span></div>
  ${hint ? `<span id="${id}-h" style="font-size: 12px; color: ${c('muted')}; line-height: 1.35;">${hint}</span>` : ''}
</div>`;

const check = (n, s, on, last) => `<label style="display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 6px 0; box-sizing: border-box; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`}"><input type="checkbox" ${on ? 'checked' : ''} style="width: 24px; height: 24px; margin: 0; flex: none; accent-color: ${c('ink')};"><span style="flex-grow: 1; display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 15px; font-weight: 600;">${n}</span>${s ? `<span class="num" style="font-size: 12px; color: ${c('muted')}; line-height: 1.35;">${s}</span>` : ''}</span></label>`;
const CAP_GOAL = 'A habit counts from the day you link it. Untick one and it stops counting from today; what it already counted stays.';
const feeds = (items, { cap = CAP_GOAL } = {}) => `<div style="display: flex; flex-direction: column;">${sectionHead('Habits that feed it', 'optional')}${items.map(([n, s, on], i) => check(n, s, on, i === items.length - 1)).join('')}<div style="padding-top: 8px;">${small(cap)}</div></div>`;

const readBack = (lines, { warn = false } = {}) => `<div aria-live="polite" style="display: flex; flex-direction: column; gap: 6px; border-top: 2px solid ${c('ink')}; padding-top: 10px;">${label('This goal')}${lines.map((t, i) => i === 0 ? `<p style="margin: 0; font-size: 15px; line-height: 1.45;">${t}</p>` : `<p style="margin: 0; font-size: 13px; line-height: 1.45; color: ${c('ink2')}; ${warn && i === lines.length - 1 ? `display: flex; gap: 6px; font-weight: 600; color: ${c('ink')};` : ''}">${warn && i === lines.length - 1 ? icon('alert', 16, 2, 'flex: none; margin-top: 1px;') : ''}<span>${t}</span></p>`).join('')}</div>`;

const RB = {
  total: 'Every tick of Workout counts, from today to Sunday 28 February 2027. Aim: 48 workouts, about 4 a week.',
  cons: 'A week counts when Code for an hour or Run hits its weekly target. Aim: 10 of the 12 weeks from 4 January 2027 to 28 March 2027: 2 weeks to spare.',
};

module.exports = { TYPES, HINT_TOTAL, HINT_CONS, HINT_UNIT, typeCells, typePick, suffixField, check, feeds, readBack, RB, CAP_GOAL };
