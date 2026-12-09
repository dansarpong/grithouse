import {
  fullWeekTarget,
  scheduleInForce,
  type Habit,
  type HabitSchedule,
  type LocalDate,
} from '../core';

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** "Daily", "3 times a week", "Mon–Fri" or "Tue, Thu". */
function ruleOf(versions: readonly HabitSchedule[], today: LocalDate) {
  return (
    scheduleInForce(versions, today) ??
    [...versions].sort((a, b) => (a.effective_from < b.effective_from ? 1 : -1))[0]
  );
}

export function scheduleText(versions: readonly HabitSchedule[], today: LocalDate): string {
  const rule = ruleOf(versions, today);
  if (!rule || rule.rule === 'daily') return 'Daily';
  if (rule.rule === 'times_per_week') {
    const n = rule.times_per_week ?? 1;
    return `${n} ${n === 1 ? 'time' : 'times'} a week`;
  }
  const days = [...(rule.days ?? [])].sort();
  const run = days.length >= 3 && days.every((d, i) => i === 0 || d === days[i - 1]! + 1);
  const name = (d: number) => DAY_NAMES[d - 1]!;
  return run ? `${name(days[0]!)}–${name(days[days.length - 1]!)}` : days.map(name).join(', ');
}

/** "<schedule> · <cue>", with "8 glasses" after the schedule for an amount habit: the subline of a habit in a list. */
export function habitSub(
  habit: Pick<Habit, 'when_cue'> & Partial<Pick<Habit, 'kind' | 'unit'>>,
  versions: readonly HabitSchedule[],
  today: LocalDate,
  area?: string,
): string {
  const target = habit.kind === 'quantity' ? ruleOf(versions, today)?.quantity_target : null;
  const amount = target && habit.unit ? `${target.toLocaleString('en')} ${habit.unit}` : null;
  const text = [area, scheduleText(versions, today), amount, habit.when_cue]
    .filter(Boolean)
    .join(' · ');
  return text;
}

/**
 * "<schedule> · its week counts at 4 ticks" ("at all 3" for set days, "when that day is ticked" for
 * one): a habit's row in a Consistency goal's editor (requests #89, #92).
 */
export function weeklyTargetText(versions: readonly HabitSchedule[], today: LocalDate): string {
  const text = scheduleText(versions, today);
  const rule = ruleOf(versions, today);
  const n = rule ? fullWeekTarget(rule) : 7;
  if (rule?.rule === 'set_days')
    return n >= 2
      ? `${text} · its week counts at all ${n}`
      : `${text} · its week counts when that day is ticked`;
  return `${text} · its week counts at ${n} ${n === 1 ? 'tick' : 'ticks'}`;
}
