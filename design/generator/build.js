// node build.js <root> [existing-canvas.json] [--only=page1,page2]
const fs = require('fs');
const path = require('path');
const { wrap } = require('./lib.js');

const root = process.argv[2];
const existingPath = process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : null;
const onlyArg = process.argv.find((a) => a.startsWith('--only='));
const only = onlyArg ? onlyArg.slice(7).split(',') : null;

const PAGES = [
  { id: 'foundations', name: 'Foundations', mod: './foundations.js', title: 'GritHouse foundations: tokens, components, states' },
  { id: 'phase1', name: 'Phase 1 · Core', mod: './phase1.js', title: 'Phase 1 · the core (M1–M6)' },
  { id: 'phase2', name: 'Phase 2 · Daily use', mod: './phase2.js', title: 'Phase 2 · the rest of daily use (M7–M14)' },
  { id: 'phase3', name: 'Phase 3 · Others join', mod: './phase3.js', title: 'Phase 3 · others join' },
];
const ROW_TITLES = require('./rows.js');

const canvas = existingPath && fs.existsSync(existingPath)
  ? JSON.parse(fs.readFileSync(existingPath, 'utf8'))
  : { v: 3, createdOnFiles: { v: 1, at: new Date().toISOString().replace(/\.\d+Z$/, 'Z') }, title: 'GritHouse Design', launch: { view: 'canvas', page: 'foundations' }, pages: [], boards: {}, order: [], notes: {}, designSystems: [] };

canvas.pages = canvas.pages || [];
canvas.notes = canvas.notes || {};
const written = [];

for (const pg of PAGES) {
  if (!fs.existsSync(path.join(__dirname, pg.mod))) continue;
  if (only && !only.includes(pg.id)) continue;
  if (!canvas.pages.find((x) => x.id === pg.id)) canvas.pages.push({ id: pg.id, name: pg.name });
  delete require.cache[require.resolve(pg.mod)];
  const boards = require(pg.mod);
  const rows = {};
  boards.forEach((b) => { (rows[b.row] = rows[b.row] || []).push(b); });
  let y = 0;
  let maxW = 0;
  const rowKeys = Object.keys(rows).map(Number).sort((a, b) => a - b);
  rowKeys.forEach((rk, ri) => {
    const rt = (ROW_TITLES[pg.id] || {})[rk];
    if (ri > 0 && rt) y += 300;
    let x = 0, rowH = 0;
    const rowStartY = y;
    rows[rk].forEach((b) => {
      const html = wrap(b);
      fs.writeFileSync(path.join(root, 'project', b.file), html);
      written.push(b.file);
      const prev = canvas.boards[b.file];
      const entry = Object.assign({}, prev || {}, { w: b.w, h: b.h, title: b.title, page: pg.id });
      if (!prev) { entry.x = x; entry.y = y; }
      if (b.expand) entry.expand = 'fill';
      if (b.interactive) entry.is_interactive = true;
      canvas.boards[b.file] = entry;
      if (!canvas.order.includes(b.file)) canvas.order.push(b.file);
      x += b.w + 80;
      rowH = Math.max(rowH, b.h);
    });
    maxW = Math.max(maxW, x - 80);
    const nid = `${pg.id}-r${rk}`;
    if (rt && !canvas.notes[nid]) canvas.notes[nid] = { x: 0, y: rowStartY - 300, text: rt, kind: 'title1', maxW: Math.max(x - 80, 1200), page: pg.id };
    else if (rt) canvas.notes[nid].text = rt;
    y += rowH + 120;
  });
}

// Main first in order.
canvas.order = ['Main.dc.html', ...canvas.order.filter((f) => f !== 'Main.dc.html')].filter((f) => canvas.boards[f]);
fs.writeFileSync(path.join(root, 'project', 'canvas.json'), JSON.stringify(canvas));
console.log(JSON.stringify({ written, boards: Object.keys(canvas.boards).length }));
