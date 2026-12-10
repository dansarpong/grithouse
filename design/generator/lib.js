// GritHouse design generator: shared tokens + component helpers.
// Colours are emitted as {{c.<token>}} holes so every board gets theme + accent tweaks.

const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

const THEMES = {
  light: { paper: '#F4F2EE', surface: '#FBFAF7', ink: '#111111', ink2: '#3D3D3D', muted: '#5E5E5E', rule: '#C9C5BD', track: '#DAD7D0', inv: '#F4F2EE', scrim: 'rgba(17,17,17,0.48)' },
  dark:  { paper: '#141412', surface: '#1E1E1C', ink: '#EDEBE6', ink2: '#CFCCC6', muted: '#A3A09A', rule: '#3A3936', track: '#2E2D2A', inv: '#141412', scrim: 'rgba(0,0,0,0.62)' },
};
const ACCENTS = {
  '#C8290F': ['#C8290F', '#FF6A4D'],
  '#1F4FD8': ['#1F4FD8', '#7C9CFF'],
  '#0E7C5A': ['#0E7C5A', '#3FC79A'],
  '#111111': ['#111111', '#EDEBE6'],
};

const c = (t) => `{{c.${t}}}`;

// Theme logic injected into every board's renderVals().
const THEME_JS = `
    const T = ${JSON.stringify(THEMES)};
    const A = ${JSON.stringify(ACCENTS)};
    const mode = this.props.theme === 'dark' ? 'dark' : 'light';
    const acc = this.props.accent ?? '#C8290F';
    const pair = A[acc] || [acc, acc];
    const c = Object.assign({}, T[mode]);
    c.signal = mode === 'dark' ? pair[1] : pair[0];
    c.onSignal = mode === 'dark' ? '#141412' : (acc === '#111111' ? '#F4F2EE' : '#FFFFFF');`;

const ICONS = {
  check: '<path d="M4 12l5 5L20 6"></path>',
  alert: '<circle cx="12" cy="12" r="9"></circle><path d="M12 7v6M12 16.5v.5"></path>',
  plus: '<path d="M12 5v14M5 12h14"></path>',
  minus: '<path d="M5 12h14"></path>',
  arrowR: '<path d="M5 12h14M13 6l6 6-6 6"></path>',
  arrowL: '<path d="M19 12H5M11 6l-6 6 6 6"></path>',
  chevR: '<path d="M9 6l6 6-6 6"></path>',
  chevL: '<path d="M15 6l-6 6 6 6"></path>',
  chevD: '<path d="M6 9l6 6 6-6"></path>',
  chevU: '<path d="M6 15l6-6 6 6"></path>',
  x: '<path d="M6 6l12 12M18 6L6 18"></path>',
  help: '<path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14"></path><path d="M12 17.5v.5"></path>',
  link: '<path d="M10 14l4-4"></path><path d="M8.5 11.5l-2 2a3 3 0 0 0 4 4l2-2"></path><path d="M15.5 12.5l2-2a3 3 0 0 0-4-4l-2 2"></path>',
  device: '<path d="M7 3h10v18H7z"></path><path d="M11 18h2"></path>',
  laptop: '<path d="M5 5h14v10H5z"></path><path d="M2 19h20"></path>',
  cloud: '<path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 11a3.5 3.5 0 0 0 1 7z"></path>',
  cloudOff: '<path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 11a3.5 3.5 0 0 0 1 7z"></path><path d="M4 4l16 16"></path>',
  sync: '<path d="M20 11a8 8 0 0 0-14-4L4 9"></path><path d="M4 4v5h5"></path><path d="M4 13a8 8 0 0 0 14 4l2-2"></path><path d="M20 20v-5h-5"></path>',
  gear: '<path d="M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"></path><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"></path>',
  lock: '<path d="M6 11h12v10H6z"></path><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"></path>',
  grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"></path>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"></path><path d="M10 21h4"></path>',
  calendar: '<path d="M4 6h16v15H4z"></path><path d="M4 10h16M8 3v4M16 3v4"></path>',
  flag: '<path d="M5 21V4"></path><path d="M5 4h12l-2 4 2 4H5"></path>',
  target: '<circle cx="12" cy="12" r="8"></circle><circle cx="12" cy="12" r="4"></circle><path d="M12 12h.01"></path>',
  snow: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"></path><path d="M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"></path>',
  book: '<path d="M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4z"></path><path d="M20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z"></path>',
  bulb: '<path d="M9 18h6M10 21h4"></path><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"></path>',
  inbox: '<path d="M4 13l3-8h10l3 8v6H4z"></path><path d="M4 13h5l1 2h4l1-2h5"></path>',
  pen: '<path d="M4 20l4-1 11-11-3-3L5 16z"></path><path d="M14 6l3 3"></path>',
  download: '<path d="M12 4v11M7 10l5 5 5-5"></path><path d="M5 20h14"></path>',
  trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"></path>',
  restore: '<path d="M4 12a8 8 0 1 0 2.5-5.8L4 8.5"></path><path d="M4 4v4.5h4.5"></path>',
  chart: '<path d="M4 20V4M4 20h16"></path><path d="M8 16v-4M12 16V8M16 16v-6"></path>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"></path>',
  more: '<path d="M5 12h.01M12 12h.01M19 12h.01"></path>',
  home: '<path d="M4 11l8-7 8 7v9H4z"></path>',
  folder: '<path d="M3 6h7l2 2h9v11H3z"></path>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"></path><path d="M8 6H4v1a3 3 0 0 0 4 3M16 6h4v1a3 3 0 0 1-4 3"></path><path d="M12 13v4M8 20h8"></path>',
  coffee: '<path d="M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"></path><path d="M16 11h2a2 2 0 0 1 0 4h-2"></path><path d="M8 3v3M12 3v3"></path>',
  message: '<path d="M4 5h16v11H9l-5 4z"></path>',
  shield: '<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"></path>',
  key: '<circle cx="8" cy="15" r="4"></circle><path d="M11 12l9-9M17 6l3 3"></path>',
  mail: '<path d="M3 5h18v14H3z"></path><path d="M3 6l9 7 9-7"></path>',
  palette: '<path d="M12 3a9 9 0 0 0 0 18c1.1 0 1.7-.8 1.7-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.7 1.7-1.7H16a5 5 0 0 0 5-5c0-4-4-7.2-9-7.2z"></path><circle cx="7.5" cy="11" r="1.2"></circle><circle cx="10" cy="7.2" r="1.2"></circle><circle cx="14.5" cy="7.2" r="1.2"></circle>',
  sun: '<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"></path>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"></path>',
  search: '<circle cx="11" cy="11" r="6"></circle><path d="M20 20l-4.5-4.5"></path>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"></path>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"></path>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"></path><circle cx="12" cy="12" r="3"></circle>',
  phone: '<path d="M7 3h10v18H7z"></path><path d="M11 18h2"></path>',
  laptop: '<path d="M5 5h14v10H5z"></path><path d="M2 19h20"></path>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"></path>',
  repeat: '<path d="M17 2l3 3-3 3"></path><path d="M4 11V9a4 4 0 0 1 4-4h12"></path><path d="M7 22l-3-3 3-3"></path><path d="M20 13v2a4 4 0 0 1-4 4H4"></path>',
};

function icon(name, size = 20, sw = 2, extra = '') {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="square" stroke-linejoin="miter" style="flex-shrink: 0;${extra}">${ICONS[name]}</svg>`;
}

const LABEL = `font-size: 11px; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase;`;
const label = (t, extra = '') => `<span style="${LABEL} ${extra}">${t}</span>`;

// ---------- phone chrome ----------
function syncPill(state = 'saved') {
  const map = {
    saved: ['device', 'Saved on this phone'],
    savedDevice: ['laptop', 'Saved on this device'],
    synced: ['cloud', 'Synced'],
    syncing: ['sync', 'Syncing'],
    offline: ['cloudOff', 'Offline · 3 waiting'],
  };
  const [ic, txt] = map[state];
  return `<span class="num" style="display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: ${c('muted')};">${icon(ic, 14, 2)}${txt}</span>`;
}
function helpBtnSimple() {
  return `<button aria-label="Help" style="width: 44px; height: 44px; margin-right: -10px; border: 0; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center; padding: 0; position: relative;"><span style="width: 24px; height: 24px; border: 2px solid ${c('ink')}; border-radius: 50%; box-sizing: border-box; display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 700; line-height: 1;">?</span></button>`;
}
// Top strip: left label, right sync + help. back: href for a back button.
function topBar(left, { sync = 'saved', back = null, right = null } = {}) {
  const l = back
    ? `<a href="${back}" aria-label="Back" style="width: 44px; height: 44px; margin-left: -12px; display: flex; align-items: center; justify-content: center; color: ${c('ink')};">${icon('chevL', 24, 2)}</a>${label(left)}`
    : label(left);
  return `<div style="display: flex; align-items: center; justify-content: space-between; min-height: 48px; border-bottom: 2px solid ${c('ink')};">
    <div style="display: flex; align-items: center; gap: 2px;">${l}</div>
    <div style="display: flex; align-items: center; gap: 8px;">${right ?? (sync ? syncPill(sync) : '')}${helpBtnSimple()}</div>
  </div>`;
}
function h1(t, size = 40, extra = '') {
  return `<h1 style="margin: 0; font-size: ${size}px; font-weight: 800; letter-spacing: -0.03em; line-height: 1.02; text-wrap: balance; ${extra}">${t}</h1>`;
}
function h2(t, extra = '') {
  return `<h2 style="margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.02em; line-height: 1.15; ${extra}">${t}</h2>`;
}
function p(t, extra = '') {
  return `<p style="margin: 0; font-size: 15px; line-height: 1.45; color: ${c('ink2')}; text-wrap: pretty; ${extra}">${t}</p>`;
}
function small(t, extra = '') {
  return `<span style="font-size: 13px; line-height: 1.4; color: ${c('muted')}; ${extra}">${t}</span>`;
}
function sectionHead(t, right = '', extra = '') {
  return `<div style="display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid ${c('ink')}; padding: 4px 0 6px; ${extra}">${label(t)}${right ? `<span class="num" style="${LABEL} color: ${c('muted')};">${right}</span>` : ''}</div>`;
}
function bar(pct, { color = c('ink'), h = 4, track = c('track') } = {}) {
  return `<div style="height: ${h}px; background: ${track}; position: relative; flex-shrink: 0;"><div style="position: absolute; left: 0; top: 0; bottom: 0; width: ${pct}%; background: ${color};"></div></div>`;
}

// ---------- check-in ----------
function checkBox(done, name, { size = 44, past = false } = {}) {
  if (done) {
    return `<button aria-pressed="true" aria-label="${name}, done${past ? '' : ' today'}" style="width: ${size}px; height: ${size}px; border: 2px solid ${c('ink')}; background: ${c('ink')}; color: ${c('inv')}; display: flex; align-items: center; justify-content: center; padding: 0; flex-shrink: 0;">${icon('check', 20, 3)}</button>`;
  }
  return `<button aria-pressed="false" aria-label="${name}, not done${past ? '' : ' today'}" style="width: ${size}px; height: ${size}px; border: 2px solid ${c('ink')}; background: transparent; padding: 0; flex-shrink: 0;"></button>`;
}
function goalLine(g) {
  const pct = Math.round((g.cur / g.total) * 100);
  return `<div style="display: flex; flex-direction: column; gap: 5px;">
    <a href="${g.href || 'P1-GoalDetail.dc.html'}" class="num" style="display: flex; align-items: center; gap: 6px; font-size: 12px; color: ${c('ink2')}; text-decoration: none;">${icon('arrowR', 12, 2.5)}<span style="flex-grow: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${g.name}</span><span style="font-weight: 600; color: ${c('ink')};">${g.cur}/${g.total}${g.unit ? ' ' + g.unit : ''}</span></a>
    ${bar(pct, { h: 3, color: g.hot ? c('signal') : c('ink') })}
  </div>`;
}
function unlinkedChip() {
  return `<div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
    <span style="font-size: 12px; color: ${c('muted')}; border: 1px dashed ${c('muted')}; padding: 3px 8px;">Not counting towards anything</span>
    <a href="P1-LinkGoal.dc.html" style="display: inline-flex; align-items: center; gap: 4px; min-height: 32px; font-size: 12px; font-weight: 600; color: ${c('ink')};">${icon('link', 14, 2)}Link to goal</a>
  </div>`;
}
// Habit row: the core list item.
function habitRow(h) {
  const meta = [];
  if (h.done) meta.push(`<span style="font-size: 12px; font-weight: 600; color: ${c('ink')};">Done</span>`);
  meta.push(`<span class="num" style="font-size: 12px; color: ${c('muted')};">${h.week}</span>`);
  const control = h.control || checkBox(h.done, h.name, { past: h.past });
  return `<div style="display: flex; gap: 14px; padding: 12px 0; ${h.last ? '' : `border-bottom: 1px solid ${c('rule')};`}">
    ${control}
    <div style="flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; padding-top: 2px;">
      <div style="display: flex; justify-content: space-between; align-items: baseline; gap: 8px;">
        <span style="font-size: 16px; font-weight: 600; line-height: 1.25; display: flex; align-items: center; gap: 8px;">${h.color ? `<span aria-hidden="true" style="width: 8px; height: 8px; background: ${h.color}; flex-shrink: 0;"></span>` : ''}${h.name}</span>
        <span style="display: flex; gap: 8px; align-items: baseline; flex-shrink: 0;">${meta.join('')}</span>
      </div>
      ${h.cue ? `<span style="font-size: 13px; color: ${c('muted')}; line-height: 1.3;">${h.cue}</span>` : ''}
      ${h.goal ? goalLine(h.goal) : ''}${h.goal2 ? goalLine(h.goal2) : ''}
      ${h.unlinked ? unlinkedChip() : ''}
      ${h.extra || ''}
    </div>
  </div>`;
}

// ---------- week strip (the last 7 days, all loggable) ----------
function weekStrip(sel = 6, fills = [3, 4, 2, 4, 3, 1, 2], total = 5, { locked = [] } = {}) {
  const days = [['Mon', '30'], ['Tue', '1'], ['Wed', '2'], ['Thu', '3'], ['Fri', '4'], ['Sat', '5'], ['Sun', '6']];
  const cells = days.map(([d, n], i) => {
    const on = i === sel;
    const pct = Math.round((fills[i] / total) * 100);
    return `<button aria-label="${d} ${n} December, ${fills[i]} of ${total} done${on ? ', selected' : ''}" aria-current="${on ? 'date' : 'false'}" style="min-height: 56px; border: ${on ? `2px solid ${c('ink')}` : '2px solid transparent'}; background: ${on ? c('ink') : 'transparent'}; color: ${on ? c('inv') : c('ink')}; padding: 6px 0 6px; display: flex; flex-direction: column; align-items: center; gap: 3px;">
      <span style="font-size: 10px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; ${on ? '' : `color: ${c('muted')};`}">${d}</span>
      <span class="num" style="font-size: 15px; font-weight: 700;">${n}</span>
      <span style="width: 22px; height: 3px; background: ${on ? c('track') : c('track')}; position: relative; display: block;"><span style="position: absolute; left: 0; top: 0; bottom: 0; width: ${pct}%; background: ${on ? c('signal') : c('ink')};"></span></span>
    </button>`;
  });
  return `<div role="group" aria-label="This week" style="display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 2px;">${cells.join('')}</div>`;
}

// ---------- mood ----------
const MOODS = ['Rough', 'Low', 'Okay', 'Good', 'Great'];
function moodRow(sel = -1, { title = 'How’s today?', note = '' } = {}) {
  const btns = MOODS.map((m, i) => {
    const on = i === sel;
    return `<button aria-pressed="${on}" style="min-height: 56px; border: 2px solid ${c('ink')}; ${i ? 'margin-left: -2px;' : ''} background: ${on ? c('ink') : 'transparent'}; color: ${on ? c('inv') : c('ink')}; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; padding: 4px 0;"><span class="num" style="font-size: 17px; font-weight: 800;">${i + 1}</span><span style="font-size: 11px; font-weight: 500;">${m}</span></button>`;
  });
  return `<div style="display: flex; flex-direction: column; gap: 8px;">
    <div style="display: flex; justify-content: space-between; align-items: baseline;">${label(title)}${note ? `<span style="font-size: 12px; color: ${c('muted')};">${note}</span>` : ''}</div>
    <div role="group" aria-label="Mood" style="display: grid; grid-template-columns: repeat(5, minmax(0, 1fr));">${btns.join('')}</div>
  </div>`;
}

// ---------- game ----------
function levelSubtle(lv = 6, cur = 1240, max = 1500) {
  return `<a href="P1-Settings.dc.html" class="num" aria-label="Level ${lv}, ${cur} of ${max} XP" style="display: flex; flex-direction: column; gap: 5px; text-decoration: none; color: ${c('ink')};">
    <div style="display: flex; justify-content: space-between; font-size: 12px;"><span style="font-weight: 600;">Level ${lv}</span><span style="color: ${c('muted')};">${cur.toLocaleString('en')} / ${max.toLocaleString('en')} XP</span></div>
    ${bar(Math.round(cur / max * 100), { h: 3, color: c('signal') })}
  </a>`;
}
function levelFull(lv = 6, cur = 1240, max = 1500, name = 'Steady') {
  return `<div style="display: flex; align-items: center; gap: 16px; border: 2px solid ${c('ink')}; padding: 12px 14px;">
    <div style="display: flex; flex-direction: column; align-items: center; min-width: 52px;"><span style="${LABEL} color: ${c('muted')};">Level</span><span class="num" style="font-size: 36px; font-weight: 800; letter-spacing: -0.03em; line-height: 1; color: ${c('signal')};">${lv}</span></div>
    <div style="flex-grow: 1; display: flex; flex-direction: column; gap: 6px;">
      <div style="display: flex; justify-content: space-between; align-items: baseline;"><span style="font-size: 15px; font-weight: 700;">${name}</span><span class="num" style="font-size: 12px; color: ${c('muted')};">${max - cur} XP to Level ${lv + 1}</span></div>
      ${bar(Math.round(cur / max * 100), { h: 6, color: c('signal') })}
      <span class="num" style="font-size: 12px; color: ${c('muted')};">${cur.toLocaleString('en')} / ${max.toLocaleString('en')} XP · +45 today</span>
    </div>
  </div>`;
}

// ---------- toast (tick feedback) ----------
function syncPanel(ic, title, body, facts) {
  return `<div role="dialog" aria-label="${title}" style="background: ${c('paper')}; border: 1px solid ${c('rule')}; border-top: 2px solid ${c('ink')}; padding: 8px 20px 24px; display: flex; flex-direction: column; gap: 14px;">
  <div style="display: flex; justify-content: center; padding-top: 2px;"><span style="width: 40px; height: 4px; background: ${c('rule')};"></span></div>
  <div style="display: flex; justify-content: space-between; align-items: center;"><div style="display: flex; align-items: center; gap: 10px;">${icon(ic, 22, 2)}${h2(title)}</div><button aria-label="Close" style="width: 44px; height: 44px; margin-right: -10px; border: 0; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center;">${icon('x', 22, 2)}</button></div>
  ${p(body, 'font-size: 14px;')}
  <div style="display: flex; flex-direction: column;">${facts.map(([a, b], i) => `<div class="num" style="display: flex; justify-content: space-between; gap: 12px; padding: 10px 0; ${i < facts.length - 1 ? `border-bottom: 1px solid ${c('rule')};` : ''} font-size: 14px;"><span style="color: ${c('muted')};">${a}</span><span style="font-weight: 600; text-align: right;">${b}</span></div>`).join('')}</div>
</div>`;
}
function toastError(title, line, { action = '', href = '#' } = {}) {
  const ic = icon('alert', 18, 2, 'margin-top: 1px;');
  const text = `<div style="flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 14px; font-weight: 700;">${title}</span><span style="font-size: 13px; line-height: 1.35;">${line}</span></div>`;
  const close = (mt) => `<button aria-label="Close" style="width: 44px; height: 44px; margin-top: ${mt}px; border: 0; background: transparent; color: ${c('inv')}; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">${icon('x', 18, 2)}</button>`;
  if (!action) return `<div role="alert" style="display: flex; align-items: flex-start; gap: 10px; background: ${c('ink')}; color: ${c('inv')}; padding: 10px 4px 10px 14px; min-height: 56px; box-sizing: border-box;">${ic}${text}${close(-8)}</div>`;
  return `<div role="alert" style="display: flex; flex-direction: column; background: ${c('ink')}; color: ${c('inv')}; padding: 10px 4px 0 14px; box-sizing: border-box;"><div style="display: flex; align-items: flex-start; gap: 10px;">${ic}${text}${close(-8)}</div><div style="display: flex; justify-content: flex-end;"><a href="${href}" style="min-height: 44px; display: flex; align-items: center; padding: 0 10px; font-size: 14px; font-weight: 700; color: ${c('inv')}; text-underline-offset: 3px;">${action}</a></div></div>`;
}
function toast(main, { xp = '+15 XP', undo = true } = {}) {
  return `<div role="status" style="display: flex; align-items: center; gap: 12px; background: ${c('ink')}; color: ${c('inv')}; padding: 10px 8px 10px 14px; min-height: 56px; box-sizing: border-box;">
    <div style="flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px;">${main}</div>
    ${xp ? `<span class="num" style="font-size: 13px; font-weight: 700; color: ${c('inv')}; border: 1px solid ${c('inv')}; padding: 2px 6px; flex-shrink: 0;">${xp}</span>` : ''}
    ${undo ? `<button style="min-height: 44px; min-width: 56px; border: 0; background: transparent; color: ${c('inv')}; font-size: 14px; font-weight: 700; text-decoration: underline; text-underline-offset: 3px;">Undo</button>` : ''}
  </div>`;
}

// ---------- nav ----------
const NAV_P1 = [['Today', 'home', 'P1-Today.dc.html'], ['Goals', 'flag', 'P1-Goals.dc.html'], ['Results', 'chart', 'P1-Results.dc.html'], ['Settings', 'gear', 'P1-Settings.dc.html']];
const SIDE_P1 = [['Today', 'home', 'L1-Today.dc.html'], ['Goals', 'flag', 'L1-Goals.dc.html'], ['Results', 'chart', 'L1-Results.dc.html'], ['Settings', 'gear', 'L1-Settings.dc.html']];
const NAV_P2 = [['Today', 'home', 'P2-Today.dc.html'], ['Goals', 'flag', 'P1-Goals.dc.html'], ['Tasks', 'list', 'P2-Tasks.dc.html'], ['Journal', 'pen', 'P2-Journal.dc.html'], ['More', 'more', 'P2-More.dc.html']];
function navPhone(active, items = NAV_P1) {
  const links = items.map(([t, ic, href]) => {
    const on = t === active;
    return `<a href="${href}" ${on ? 'aria-current="page"' : ''} style="display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; min-height: 60px; font-size: 11px; font-weight: ${on ? 700 : 500}; text-decoration: none; color: ${on ? c('ink') : c('muted')}; ${on ? `box-shadow: inset 0 3px 0 ${c('ink')};` : ''}">${icon(ic, 20, on ? 2.4 : 2)}${t}</a>`;
  });
  return `<nav aria-label="Main" style="margin-top: auto; display: grid; grid-template-columns: repeat(${items.length}, minmax(0, 1fr)); border-top: 2px solid ${c('ink')}; background: ${c('paper')};">${links.join('')}</nav>`;
}

// ---------- buttons, fields ----------
function btnPrimary(t, { href = null, ic = 'arrowR', full = true, extra = '' } = {}) {
  const inner = `<span>${t}</span>${ic ? icon(ic, 18, 2.5) : ''}`;
  const st = `min-height: 52px; ${full ? 'width: 100%;' : ''} box-sizing: border-box; background: ${c('ink')}; color: ${c('inv')}; border: 2px solid ${c('ink')}; display: flex; align-items: center; justify-content: ${ic ? 'space-between' : 'center'}; gap: 12px; padding: 0 18px; text-decoration: none; font-size: 15px; font-weight: 700; ${extra}`;
  return href ? `<a href="${href}" style="${st}">${inner}</a>` : `<button style="${st}">${inner}</button>`;
}
function btnSecondary(t, { href = null, ic = null, full = true, extra = '' } = {}) {
  const inner = `${ic ? icon(ic, 18, 2) : ''}<span>${t}</span>`;
  const st = `min-height: 48px; ${full ? 'width: 100%;' : ''} box-sizing: border-box; background: transparent; color: ${c('ink')}; border: 2px solid ${c('ink')}; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 0 16px; text-decoration: none; font-size: 15px; font-weight: 600; ${extra}`;
  return href ? `<a href="${href}" style="${st}">${inner}</a>` : `<button style="${st}">${inner}</button>`;
}
function habitActions({ add = 'P1-HabitEditor.dc.html', all = 'P1-Habits.dc.html' } = {}) {
  return `<div style="display: flex; justify-content: space-between; gap: 16px; flex-wrap: wrap;">${btnText('+ Add a habit', { href: add })}${btnText('All habits', { href: all })}</div>`;
}
function textWait(t) {
  return `<button aria-disabled="true" class="num" style="min-height: 44px; border: 0; background: transparent; padding: 0; display: inline-flex; align-items: center; font-size: 14px; font-weight: 600; color: ${c('muted')}; text-decoration: none;">${t}</button>`;
}
function btnText(t, { href = '#', extra = '' } = {}) {
  return `<a href="${href}" style="min-height: 44px; display: inline-flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 600; color: ${c('ink')}; text-underline-offset: 3px; ${extra}">${t}</a>`;
}
function field(lbl, value, { id, hint = '', placeholder = '', type = 'text', mono = false, extra = '' } = {}) {
  const fid = id || 'f-' + lbl.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return `<div style="display: flex; flex-direction: column; gap: 6px; ${extra}">
    <label for="${fid}" style="font-size: 13px; font-weight: 600;">${lbl}</label>
    <input id="${fid}" type="${type}" value="${value}" placeholder="${placeholder}" style="min-height: 48px; box-sizing: border-box; border: 2px solid ${c('ink')}; background: ${c('surface')}; color: ${c('ink')}; padding: 0 12px; font-size: 16px; border-radius: 0; ${mono ? 'font-variant-numeric: tabular-nums;' : ''}">
    ${hint ? `<span style="font-size: 12px; color: ${c('muted')}; line-height: 1.35;">${hint}</span>` : ''}
  </div>`;
}
function toggle(lbl, on, { desc = '', id } = {}) {
  const tid = id || 't-' + lbl.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return `<div style="display: flex; align-items: center; gap: 12px; padding: 12px 0; border-bottom: 1px solid ${c('rule')};">
    <div style="flex-grow: 1; display: flex; flex-direction: column; gap: 3px;"><label for="${tid}" style="font-size: 15px; font-weight: 600;">${lbl}</label>${desc ? `<span style="font-size: 13px; color: ${c('muted')}; line-height: 1.35;">${desc}</span>` : ''}</div>
    <button id="${tid}" role="switch" aria-checked="${on}" style="width: 52px; height: 32px; flex-shrink: 0; border: 2px solid ${c('ink')}; background: ${on ? c('ink') : 'transparent'}; padding: 2px; display: flex; justify-content: ${on ? 'flex-end' : 'flex-start'}; box-sizing: border-box;"><span style="width: 24px; height: 24px; box-sizing: border-box; background: ${on ? c('inv') : c('ink')};"></span></button>
  </div>`;
}
function segmented(opts, sel, { lbl = '', compact = false } = {}) {
  const b = opts.map((o, i) => `<button aria-pressed="${i === sel}" style="min-height: ${compact ? 40 : 44}px; border: 2px solid ${c('ink')}; ${i ? 'margin-left: -2px;' : ''} background: ${i === sel ? c('ink') : 'transparent'}; color: ${i === sel ? c('inv') : c('ink')}; font-size: 14px; font-weight: 600; padding: 0 ${opts.length >= 5 ? 4 : 8}px;">${o}</button>`);
  return `<div style="display: flex; flex-direction: column; gap: 6px;">${lbl ? `<span style="font-size: 13px; font-weight: 600;">${lbl}</span>` : ''}<div role="group" ${lbl ? `aria-label="${lbl}"` : ''} style="display: grid; grid-template-columns: repeat(${opts.length}, minmax(0, 1fr));">${b.join('')}</div></div>`;
}
function listRow(t, { sub = '', right = '', href = '#', ic = null, last = false, chevron = true } = {}) {
  return `<a href="${href}" style="display: flex; align-items: center; gap: 12px; min-height: 52px; padding: 8px 0; text-decoration: none; color: ${c('ink')}; ${last ? '' : `border-bottom: 1px solid ${c('rule')};`}">
    ${ic ? icon(ic, 20, 2) : ''}
    <span style="flex-grow: 1; display: flex; flex-direction: column; gap: 2px;"><span style="font-size: 15px; font-weight: 600;">${t}</span>${sub ? `<span style="font-size: 13px; color: ${c('muted')};">${sub}</span>` : ''}</span>
    ${right ? `<span class="num" style="font-size: 13px; color: ${c('muted')};">${right}</span>` : ''}
    ${chevron ? icon('chevR', 18, 2) : ''}
  </a>`;
}
function statusTag(s) {
  const st = {
    'Not started': `border: 1px solid ${c('muted')}; color: ${c('muted')};`,
    'In progress': `border: 1px solid ${c('ink')}; color: ${c('ink')};`,
    'Achieved': `border: 1px solid ${c('signal')}; background: ${c('signal')}; color: ${c('onSignal')};`,
    'Dropped': `border: 1px dashed ${c('muted')}; color: ${c('muted')};`,
  }[s];
  return `<span style="font-size: 11px; font-weight: 600; letter-spacing: 0.04em; padding: 2px 7px; white-space: nowrap; ${st}">${s}</span>`;
}
function ring(pct, lbl, { size = 64, sw = 6, color = c('ink'), sub = '' } = {}) {
  const r = (size - sw) / 2, circ = 2 * Math.PI * r, off = circ * (1 - pct / 100);
  return `<div style="display: flex; flex-direction: column; align-items: center; gap: 6px;">
    <div style="position: relative; width: ${size}px; height: ${size}px;">
      <svg role="img" aria-label="${lbl} ${pct}% this week" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="transform: rotate(-90deg);"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${c('track')}" stroke-width="${sw}"></circle><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"></circle></svg>
      <span class="num" style="position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: ${size > 70 ? 20 : 14}px; font-weight: 800;">${pct}</span>
    </div>
    <span style="font-size: 12px; font-weight: 600;">${lbl}</span>${sub ? `<span style="font-size: 11px; color: ${c('muted')}; margin-top: -4px;">${sub}</span>` : ''}
  </div>`;
}
function banner(ic, t, { action = '', href = '#', tone = 'plain' } = {}) {
  const st = tone === 'signal' ? `background: ${c('signal')}; color: ${c('onSignal')}; border: 2px solid ${c('signal')};` : `border: 2px solid ${c('ink')}; color: ${c('ink')};`;
  return `<div style="display: flex; align-items: center; gap: 10px; padding: 8px 8px 8px 12px; min-height: 52px; box-sizing: border-box; ${st}">${icon(ic, 18, 2)}<span style="flex-grow: 1; font-size: 14px; font-weight: 500; line-height: 1.35;">${t}</span>${action ? `<a href="${href}" style="min-height: 44px; display: flex; align-items: center; padding: 0 8px; font-size: 14px; font-weight: 700; color: inherit;">${action}</a>` : ''}</div>`;
}
// Not-built-yet note: replaces a main action whose feature ships in a later milestone.
function pending(t) {
  return `<div style="display: flex; align-items: center; gap: 10px; padding: 12px 14px; border: 1px dashed ${c('muted')}; color: ${c('muted')};">${icon('calendar', 18, 2)}<span style="font-size: 14px; line-height: 1.4;">${t}</span></div>`;
}
// Inline field error (never red): icon + message under the field.
function codeField(value, { id = 'code', err = '', hint = 'From the same email. Use it if the link opened somewhere else.' } = {}) {
  const desc = err ? `${id}-err` : `${id}-hint`;
  return `<div style="display: flex; flex-direction: column; gap: 6px;">
    <label for="${id}" style="font-size: 13px; font-weight: 600;">6-digit code</label>
    <input id="${id}" class="num" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="7" value="${value}" placeholder="······" aria-describedby="${desc}" ${err ? 'aria-invalid="true"' : ''} style="min-height: 56px; box-sizing: border-box; border: ${err ? 3 : 2}px solid ${c('ink')}; background: ${c('surface')}; color: ${c('ink')}; padding: 0 ${err ? 13 : 14}px; font-size: 28px; font-weight: 700; letter-spacing: 0.3em; border-radius: 0;">
    ${err ? `<span id="${id}-err" style="display: flex; gap: 6px; align-items: flex-start; font-size: 13px; font-weight: 600; line-height: 1.35;">${icon('alert', 16, 2, 'margin-top: 1px;')}${err}</span>` : `<span id="${id}-hint" style="font-size: 12px; color: ${c('muted')}; line-height: 1.35;">${hint}</span>`}
  </div>`;
}
function fieldError(lbl, value, msg, { id, type = 'text' } = {}) {
  return `<div style="display: flex; flex-direction: column; gap: 6px;">
    <label for="${id}" style="font-size: 13px; font-weight: 600;">${lbl}</label>
    <input id="${id}" type="${type}" value="${value}" aria-invalid="true" aria-describedby="${id}-err" style="min-height: 48px; box-sizing: border-box; border: 3px solid ${c('ink')}; background: ${c('surface')}; color: ${c('ink')}; padding: 0 11px; font-size: 16px; border-radius: 0;">
    <span id="${id}-err" style="display: flex; gap: 6px; align-items: flex-start; font-size: 13px; font-weight: 600; line-height: 1.35;">${icon('alert', 16, 2, 'margin-top: 1px;')}${msg}</span>
  </div>`;
}

// A dimmed screen with a bottom sheet.
function sheetScreen(title, body, { h = 844, behind = '', closeLabel = 'Close' } = {}) {
  return `<div style="position: relative; flex-grow: 1; display: flex; flex-direction: column;">
    <div aria-hidden="true" style="padding: 0 20px; opacity: 0.5;">${behind}</div>
    <div style="position: absolute; inset: 0; background: ${c('scrim')};"></div>
    <div role="dialog" aria-modal="true" aria-label="${title}" style="position: absolute; left: 0; right: 0; bottom: 0; background: ${c('paper')}; border-top: 2px solid ${c('ink')}; padding: 8px 20px 28px; display: flex; flex-direction: column; gap: 16px;">
      <div style="display: flex; justify-content: center; padding-top: 2px;"><span style="width: 40px; height: 4px; background: ${c('rule')};"></span></div>
      <div style="display: flex; justify-content: space-between; align-items: center;">${h2(title)}<button aria-label="${closeLabel}" style="width: 44px; height: 44px; margin-right: -10px; border: 0; background: transparent; color: ${c('ink')}; display: flex; align-items: center; justify-content: center;">${icon('x', 22, 2)}</button></div>
      ${body}
    </div>
  </div>`;
}

// ---------- laptop sidebar ----------
function sidebar(active, items, { sync = 'synced' } = {}) {
  const links = items.map(([t, ic, href]) => {
    const on = t === active;
    return `<a href="${href}" ${on ? 'aria-current="page"' : ''} style="display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 0 12px; text-decoration: none; font-size: 14px; font-weight: ${on ? 700 : 500}; color: ${on ? c('inv') : c('ink')}; background: ${on ? c('ink') : 'transparent'};">${icon(ic, 18, 2)}${t}</a>`;
  });
  return `<nav aria-label="Main" style="flex: 1 1 220px; max-width: 260px; min-width: 200px; box-sizing: border-box; border-right: 2px solid ${c('ink')}; padding: 24px 16px; display: flex; flex-direction: column; gap: 4px;">
    <div style="display: flex; align-items: center; justify-content: space-between; padding: 0 12px 16px; margin-bottom: 8px; border-bottom: 2px solid ${c('ink')};"><span style="font-size: 18px; font-weight: 800; letter-spacing: -0.02em;">GritHouse</span></div>
    ${links.join('')}
    <div style="margin-top: auto; padding: 16px 12px 0; display: flex; flex-direction: column; gap: 10px;">${syncPill(sync)}</div>
  </nav>`;
}

// ---------- laptop page head ----------
const lapHead = (lbl, title, right = '') => `<div style="display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid ${c('ink')}; padding-bottom: 12px; gap: 16px; flex-wrap: wrap;"><div style="display: flex; flex-direction: column; gap: 4px;">${lbl}${h1(title, 56)}</div><div style="display: flex; align-items: center; gap: 16px;">${right}${helpBtnSimple()}</div></div>`;
const backLink = (t, href) => `<a href="${href}" style="min-height: 44px; width: fit-content; margin-left: -6px; display: inline-flex; align-items: center; gap: 4px; font-size: 14px; font-weight: 600; color: inherit; text-decoration: none;">${icon('chevL', 20, 2)}${t}</a>`;

// ---------- board wrapper ----------
function wrap(b) {
  const page = !!b.expand;
  const root = page
    ? `min-height: ${b.h}px; box-sizing: border-box; background: ${c('paper')}; color: ${c('ink')}; font-family: ${FONT}; display: flex; flex-direction: column;`
    : `width: ${b.w}px; height: ${b.h}px; overflow: hidden; box-sizing: border-box; background: ${c('paper')}; color: ${c('ink')}; font-family: ${FONT}; display: flex; flex-direction: column; position: relative;`;
  const props = Object.assign({
    theme: { editor: 'enum', options: ['light', 'dark'], default: b.defaultTheme || 'light', section: 'Preview dark values' },
  }, b.accentTweak ? { accent: { editor: 'color', default: '#C8290F', options: Object.keys(ACCENTS), section: 'Preview user accent (M14)' } } : {}, b.props || {}, { $preview: { width: b.w, height: b.h } });
  const propsJson = JSON.stringify(props).replace(/&/g, '&amp;').replace(/'/g, '&#39;');
  const themeDefault = b.defaultTheme || 'light';
  const js = `class Component extends DCLogic {
${b.state ? `  constructor(props) { super(props); this.state = ${b.state}; }\n` : ''}  renderVals() {${THEME_JS.replace("this.props.theme === 'dark'", `(this.props.theme ?? '${themeDefault}') === 'dark'`)}
${b.js || '    return { c };'}
  }
}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${b.title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<style>
body{margin:0}
a{color:inherit}
.num{font-variant-numeric:tabular-nums}
button{font:inherit;cursor:pointer}
input,textarea{font:inherit}
</style>
</helmet>
<div style="${root}">
${b.body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='${propsJson}'>
${js}
</script>
</body>
</html>
`;
}

// Standard phone screen body: padded column + optional nav.
function phone(inner, { nav = null, navItems = NAV_P1, gap = 16, pad = '0 20px 20px' } = {}) {
  return `<div style="padding: ${pad}; display: flex; flex-direction: column; gap: ${gap}px; flex-grow: 1;">${inner}</div>${nav ? navPhone(nav, navItems) : ''}`;
}

module.exports = {
  SIDE_P1,
  lapHead,
  backLink,
  syncPanel,
  toastError,
  habitActions,
  codeField,
  textWait,
  FONT, THEMES, ACCENTS, c, icon, ICONS, LABEL, label, syncPill, helpBtnSimple, topBar, h1, h2, p, small, sectionHead, bar,
  checkBox, goalLine, unlinkedChip, habitRow, weekStrip, MOODS, moodRow, levelSubtle, levelFull, toast, NAV_P1, NAV_P2,
  navPhone, btnPrimary, btnSecondary, btnText, field, toggle, segmented, listRow, statusTag, ring, banner, sheetScreen,
  sidebar, wrap, phone, pending, fieldError,
};
