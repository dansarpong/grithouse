// Sample content used across boards. Realistic for a full-time job + side projects.
const HC = { clay: '#B5532F', indigo: '#3A4FA8', plum: '#7A3A78', slate: '#5E6B78', moss: '#4F7A2E', teal: '#1F7A7A', ochre: '#A87A12', ink: '#111111' };
const GOALS = {
  fit: { name: 'Get fit by March', type: 'total', cur: 19, total: 48, href: 'P1-GoalDetail.dc.html' },
  ship: { name: 'Ship GritHouse Phase 1', type: 'consistency', cur: 5, total: 12, unit: 'wks', href: 'P1-GoalDetail.dc.html' },
  read: { name: 'Read 5 nights a week', type: 'consistency', cur: 3, total: 8, unit: 'wks', href: 'P1-GoalDetail.dc.html' },
  sleep: { name: 'Sleep before 11', type: 'consistency', cur: 2, total: 8, unit: 'wks', href: 'P1-GoalDetail.dc.html' },
};
const HABITS = [
  { id: 'workout', name: 'Workout', color: HC.clay, cue: 'After work, 6 pm', weekDone: 2, weekTarget: 3, done: true, goal: GOALS.fit },
  { id: 'code', name: 'Code for an hour', color: HC.indigo, cue: 'After dinner, at the desk', weekDone: 3, weekTarget: 4, done: false, goal: GOALS.ship },
  { id: 'read', name: 'Read 20 pages', color: HC.plum, cue: 'In bed, before lights out', weekDone: 4, weekTarget: 5, done: false, goal: GOALS.read },
  { id: 'sleep', name: 'Lights out by 11', color: HC.slate, cue: 'When the 10:30 alarm goes', weekDone: 5, weekTarget: 5, done: true, goal: GOALS.sleep },
  { id: 'stretch', name: 'Stretch, 10 min', color: HC.moss, cue: 'When I get out of bed', weekDone: 4, weekTarget: 7, done: false, unlinked: true },
];
const weekLabel = (h) => `${h.weekDone} of ${h.weekTarget} this week`;
module.exports = { HC, GOALS, HABITS, weekLabel };
