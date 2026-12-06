import { parseHlc, type Habit } from '../core';
import type { IconName } from '../components/Icon.svelte';

export const HABIT_ICONS = [
  'flag',
  'book',
  'pen',
  'target',
  'sun',
  'moon',
  'repeat',
  'star',
] as const;
export const HABIT_COLOURS = ['clay', 'indigo', 'plum', 'slate', 'moss', 'teal', 'ochre'] as const;

export const DEFAULT_ICON = HABIT_ICONS[0];
export const DEFAULT_COLOUR = HABIT_COLOURS[0];

/** A stored colour is data that may have come from another device: only designed ones render. */
export function colourOf(value: string): (typeof HABIT_COLOURS)[number] {
  return (HABIT_COLOURS as readonly string[]).includes(value)
    ? (value as (typeof HABIT_COLOURS)[number])
    : DEFAULT_COLOUR;
}

export function iconOf(value: string): IconName {
  return (HABIT_ICONS as readonly string[]).includes(value) ? (value as IconName) : DEFAULT_ICON;
}

/** The CSS colour of a habit's mark. */
export const markColour = (value: string) => `var(--gh-habit-${colourOf(value)})`;

/** When a habit was archived: the physical time of the stamp on its `archived` field. */
export function archivedAt(habit: Habit): Date | null {
  const stamp = habit.field_hlc.archived;
  return stamp ? new Date(parseHlc(stamp).physical) : null;
}
