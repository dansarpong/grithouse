const L = require('./lib.js');
const { c, icon, LABEL, h1, p } = L;

const wideHead = (title, sub) => `<div style="display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; border-bottom: 2px solid ${c('ink')}; padding-bottom: 14px;">
  ${h1(title, 48, 'letter-spacing: -0.04em;')}<span style="font-size: 14px; color: ${c('ink2')}; max-width: 560px; text-align: right; line-height: 1.45;">${sub}</span>
</div>`;
const slice = (n, title, inner, note = '') => `<div style="display: flex; flex-direction: column; gap: 10px; min-width: 0;">
  <span style="${LABEL}">${n ? `<span class="num">${n}</span> · ` : ''}${title}</span>
  <div style="border: 1px solid ${c('rule')}; padding: 16px; display: flex; flex-direction: column; gap: 14px;">${inner}</div>
  ${note ? p(note, 'font-size: 13px;') : ''}
</div>`;
const grid = (cells, n = 3) => `<div style="display: grid; grid-template-columns: repeat(${n}, minmax(0, 1fr)); gap: 32px; align-items: start;">${cells.join('')}</div>`;
const rules = (items) => `<div style="display: flex; flex-direction: column; gap: 8px; font-size: 13px; line-height: 1.45;">${items.map((s) => `<span>${s}</span>`).join('')}</div>`;
const board = (title, sub, cells, n = 3) => `<div style="padding: 48px 56px; display: flex; flex-direction: column; gap: 32px;">${wideHead(title, sub)}${grid(cells, n)}</div>`;
const boardRows = (title, sub, groups) => `<div style="padding: 48px 56px; display: flex; flex-direction: column; gap: 32px;">${wideHead(title, sub)}${groups.map(([n, cells]) => grid(cells, n)).join('')}</div>`;
const toast2 = (t, line, { undo = true, xp = null } = {}) => L.toast(`<span class="num" style="font-size: 14px; font-weight: 700;">${t}</span>${line ? `<span class="num" style="font-size: 13px;">${line}</span>` : ''}`, { xp, undo });
const errLine = (msg) => `<span style="display: flex; gap: 6px; align-items: flex-start; font-size: 13px; font-weight: 600; line-height: 1.35;">${icon('alert', 16, 2, 'margin-top: 1px; flex: none;')}${msg}</span>`;
const frame = (inner, w = 350) => `<div style="width: ${w}px; max-width: 100%; display: flex; flex-direction: column; gap: 12px;">${inner}</div>`;
const table = (head, rows) => `<table style="width: 100%; border-collapse: collapse; font-size: 13px; line-height: 1.4;"><thead><tr>${head.map((h) => `<th scope="col" style="text-align: left; padding: 6px 8px 6px 0; border-bottom: 2px solid ${c('ink')}; ${LABEL}">${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((d, i) => `<${i ? 'td' : 'th scope="row"'} style="text-align: left; vertical-align: top; padding: 7px 8px 7px 0; border-bottom: 1px solid ${c('rule')}; font-weight: ${i ? 400 : 600};">${d}</${i ? 'td' : 'th'}>`).join('')}</tr>`).join('')}</tbody></table>`;
const textField = (lbl, value, { id, hint = '', err = '', count = '' } = {}) => `<div style="display: flex; flex-direction: column; gap: 6px; min-width: 0;">
  <label for="${id}" style="font-size: 13px; font-weight: 600;">${lbl}</label>
  <input id="${id}" value="${value}" ${err ? 'aria-invalid="true"' : ''} style="width: 100%; min-height: 48px; box-sizing: border-box; border: ${err ? 3 : 2}px solid ${c('ink')}; background: ${c('surface')}; color: ${c('ink')}; padding: 0 12px; font-size: 16px; border-radius: 0;">
  ${err ? errLine(err) : ''}${hint || count ? `<span style="display: flex; justify-content: space-between; gap: 12px; font-size: 12px; color: ${c('muted')}; line-height: 1.35;"><span>${hint}</span>${count ? `<span class="num">${count}</span>` : ''}</span>` : ''}
</div>`;
const area = (lbl, value, { id, hint = '', rows = 4 } = {}) => `<div style="display: flex; flex-direction: column; gap: 6px; min-width: 0;">
  <label for="${id}" style="font-size: 13px; font-weight: 600;">${lbl}</label>
  <textarea id="${id}" rows="${rows}" style="width: 100%; box-sizing: border-box; border: 2px solid ${c('ink')}; background: ${c('surface')}; color: ${c('ink')}; padding: 10px 12px; font: inherit; font-size: 16px; border-radius: 0; resize: vertical;">${value}</textarea>
  ${hint ? `<span style="font-size: 12px; color: ${c('muted')}; line-height: 1.35;">${hint}</span>` : ''}
</div>`;
const lapPage = (active, items, inner, { aside = '' } = {}) => `<div style="display: flex; flex-wrap: wrap; flex-grow: 1; align-items: stretch;">
  ${L.sidebar(active, items)}
  <main style="flex: 999 1 560px; min-width: 0; padding: 32px 40px; display: flex; flex-wrap: wrap; gap: 40px; align-content: flex-start;">
    <div style="flex: 3 1 480px; max-width: 720px; min-width: 0; display: flex; flex-direction: column; gap: 20px;">${inner}</div>
    ${aside ? `<aside style="flex: 2 1 300px; min-width: 0; display: flex; flex-direction: column; gap: 24px;">${aside}</aside>` : ''}
  </main>
</div>`;
const SIDE_P2 = [['Today', 'home', 'L2-Today.dc.html'], ['Goals', 'flag', 'L1-Goals.dc.html'], ['Tasks', 'list', 'P2-Tasks.dc.html'], ['Journal', 'pen', 'P2-Journal.dc.html'], ['Results', 'chart', 'P1-Results.dc.html'], ['More', 'more', 'P2-More.dc.html']];

module.exports = { wideHead, slice, grid, rules, board, boardRows, toast2, errLine, frame, table, textField, area, lapPage, SIDE_P2 };
