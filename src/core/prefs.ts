import type { IsoWeekday, LocalDate } from './types';

/** Theme, accent and spacing are shared by the account; each device caches them for its first paint. */
export const THEMES = ['light', 'dark', 'match'] as const;
export type Theme = (typeof THEMES)[number];
export const ACCENTS = ['red', 'blue', 'green', 'ink'] as const;
export type Accent = (typeof ACCENTS)[number];
export const SPACINGS = ['comfy', 'compact'] as const;
export type Spacing = (typeof SPACINGS)[number];

/** The `prefs` keys, one per setting: each merges on its own. */
export const PREF_KEYS = {
  theme: 'theme',
  accent: 'accent',
  spacing: 'spacing',
  sections: 'sections',
  tasks: 'module_tasks',
  journal: 'module_journal',
  lists: 'module_lists',
  tabNames: 'tab_names',
  levelNames: 'level_names',
  moodWords: 'mood_words',
  weekStarts: 'week_starts',
  weekStartsDropped: 'week_starts_dropped.',
} as const;

/** Today's sections that can be moved or hidden. Habits can move but never hide. */
export const SECTION_IDS = ['areas', 'mood', 'habits', 'tasks', 'freezes', 'reading'] as const;
export type SectionId = (typeof SECTION_IDS)[number];
export interface SectionPref {
  id: SectionId;
  shown: boolean;
}
export const DEFAULT_SECTIONS: readonly SectionPref[] = SECTION_IDS.map((id) => ({
  id,
  shown: id !== 'reading',
}));

export const TAB_IDS = ['today', 'goals', 'tasks', 'journal', 'more'] as const;
export type TabId = (typeof TAB_IDS)[number];
export const DEFAULT_TAB_NAMES: Readonly<Record<TabId, string>> = {
  today: 'Today',
  goals: 'Goals',
  tasks: 'Tasks',
  journal: 'Journal',
  more: 'More',
};

/** Five bands of levels: 1–2, 3–4, 5–6, 7–9, 10 and up. */
export const LEVEL_BANDS = 5;
export const DEFAULT_LEVEL_NAMES: readonly string[] = [
  'Starter',
  'Regular',
  'Steady',
  'Consistent',
  'Seasoned',
];
export const LEVEL_BAND_LABELS: readonly string[] = [
  'Levels 1–2',
  'Levels 3–4',
  'Levels 5–6',
  'Levels 7–9',
  'Level 10 and up',
];
export function levelBand(level: number): number {
  return level <= 2 ? 0 : level <= 4 ? 1 : level <= 6 ? 2 : level <= 9 ? 3 : 4;
}

export const DEFAULT_MOOD_WORDS: readonly string[] = ['Rough', 'Low', 'Okay', 'Good', 'Great'];
export const DEFAULT_ENERGY_WORDS: readonly string[] = ['Drained', 'Low', 'Steady', 'Good', 'High'];

export const HUB_NAME_MAX = 30;
export const TAB_NAME_MAX = 16;
export const LEVEL_NAME_MAX = 20;
export const MOOD_WORD_MAX = 10;
/** Names show a counter from 85% of their limit. */
export const countFrom = (max: number): number => Math.ceil(max * 0.85);
export const DEFAULT_HUB_NAME = 'GritHouse';

export const codePoints = (text: string): number => [...text].length;

/** A name as saved: trimmed; null when empty (the default comes back). Over the limit stays as is (the caller refuses it). */
export function cleanName(text: string): string | null {
  const t = text.trim();
  return t === '' ? null : t;
}

/**
 * A week start in force from a date: `[from, day]`, oldest first. The list is what keeps past weeks
 * as they were when the day changes. Empty means the `week_start` column for every date.
 */
export type WeekStartEntry = readonly [from: LocalDate, day: IsoWeekday];
export type WeekStarts = readonly WeekStartEntry[];
/** The date the first entry covers from: before every real date. */
export const WEEK_STARTS_EPOCH: LocalDate = '2000-01-01';

export interface Prefs {
  theme: Theme;
  accent: Accent;
  spacing: Spacing;
  sections: SectionPref[];
  tasks: boolean;
  journal: boolean;
  lists: boolean;
  /** A custom tab name, or absent for the default. */
  tabNames: Partial<Record<TabId, string>>;
  /** Per band: a custom name or null. */
  levelNames: (string | null)[];
  moodWords: { mood: (string | null)[]; energy: (string | null)[] };
  weekStarts: WeekStarts;
  /** Lists that were saved and then cancelled or replaced before they began, newest last: the weeks they made still pay XP. */
  weekStartsDropped: DroppedStarts[];
}

export const DEFAULT_PREFS: Prefs = {
  theme: 'match',
  accent: 'red',
  spacing: 'comfy',
  sections: DEFAULT_SECTIONS.map((s) => ({ ...s })),
  tasks: true,
  journal: true,
  lists: false,
  tabNames: {},
  levelNames: Array.from({ length: LEVEL_BANDS }, () => null),
  moodWords: { mood: [null, null, null, null, null], energy: [null, null, null, null, null] },
  weekStarts: [],
  weekStartsDropped: [],
};

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const oneOf = <T extends string>(list: readonly T[], v: unknown, fallback: T): T =>
  typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : fallback;
const name = (v: unknown, max: number): string | null =>
  typeof v === 'string' && v.trim() !== '' && codePoints(v.trim()) <= max ? v.trim() : null;
const names = (v: unknown, n: number, max: number): (string | null)[] =>
  Array.from({ length: n }, (_, i) => name(Array.isArray(v) ? v[i] : null, max));
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A cancelled or replaced pending list and the moment (an HLC stamp) it was dropped: only ticks made by then were judged under it. */
export interface DroppedStarts {
  list: WeekStarts;
  at: string;
}

/** The value stored under a dropped list's key. */
export function droppedValue(list: WeekStarts, at: string): { at: string; list: WeekStarts } {
  return { at, list: list.map((e) => [...e]) as WeekStarts };
}

/** The key a cancelled or replaced pending week-start list is kept under: one key per list, so two devices' cancels merge as a union. Every list is kept; each is a few dozen bytes. */
export function droppedKey(list: WeekStarts): string {
  const [from, day] = list[list.length - 1] ?? ['', 0];
  return `${PREF_KEYS.weekStartsDropped}${from}.${day}`;
}

function parseStarts(raw: unknown): WeekStarts {
  const starts: WeekStartEntry[] = [];
  if (!Array.isArray(raw)) return starts;
  for (const e of raw as unknown[]) {
    const [from, day] = Array.isArray(e) ? e : [];
    if (
      typeof from === 'string' &&
      DATE.test(from) &&
      Number.isInteger(day) &&
      (day as number) >= 1 &&
      (day as number) <= 7
    )
      starts.push([from, day as IsoWeekday]);
  }
  return starts.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
}

/**
 * Preferences as stored in `user_settings.prefs`, which any device may have written: every value
 * is checked and a bad one reads as the default. Sections: the stored order first, then any that
 * the stored list lacks, in their default place order.
 */
export function parsePrefs(raw: Record<string, unknown> | null | undefined): Prefs {
  const p = raw ?? {};
  const seen = new Set<SectionId>();
  const sections: SectionPref[] = [];
  if (Array.isArray(p[PREF_KEYS.sections])) {
    for (const e of p[PREF_KEYS.sections] as unknown[]) {
      const [id, shown] = Array.isArray(e) ? e : [];
      if (!(SECTION_IDS as readonly unknown[]).includes(id) || seen.has(id as SectionId)) continue;
      seen.add(id as SectionId);
      sections.push({ id: id as SectionId, shown: id === 'habits' ? true : shown !== false });
    }
  }
  for (const s of DEFAULT_SECTIONS) if (!seen.has(s.id)) sections.push({ ...s });
  const tabRaw = isObj(p[PREF_KEYS.tabNames]) ? p[PREF_KEYS.tabNames] : {};
  const tabNames: Partial<Record<TabId, string>> = {};
  for (const id of TAB_IDS) {
    const n = name((tabRaw as Record<string, unknown>)[id], TAB_NAME_MAX);
    if (n) tabNames[id] = n;
  }
  const mw = isObj(p[PREF_KEYS.moodWords]) ? p[PREF_KEYS.moodWords] : {};
  const starts = parseStarts(p[PREF_KEYS.weekStarts]);
  const dropped: DroppedStarts[] = [];
  for (const k of Object.keys(p)
    .filter((k) => k.startsWith(PREF_KEYS.weekStartsDropped))
    .sort()) {
    const v = p[k];
    const list = parseStarts(isObj(v) ? (v as Record<string, unknown>).list : v);
    const at = isObj(v) ? (v as Record<string, unknown>).at : undefined;
    if (list.length > 0)
      dropped.push({ list, at: typeof at === 'string' && at !== '' ? at : '\uffff' });
  }
  return {
    theme: oneOf(THEMES, p[PREF_KEYS.theme], 'match'),
    accent: oneOf(ACCENTS, p[PREF_KEYS.accent], 'red'),
    spacing: oneOf(SPACINGS, p[PREF_KEYS.spacing], 'comfy'),
    sections,
    tasks: p[PREF_KEYS.tasks] !== false,
    journal: p[PREF_KEYS.journal] !== false,
    lists: p[PREF_KEYS.lists] === true,
    tabNames,
    levelNames: names(p[PREF_KEYS.levelNames], LEVEL_BANDS, LEVEL_NAME_MAX),
    moodWords: {
      mood: names((mw as Record<string, unknown>).mood, 5, MOOD_WORD_MAX),
      energy: names((mw as Record<string, unknown>).energy, 5, MOOD_WORD_MAX),
    },
    weekStarts: starts,
    weekStartsDropped: dropped,
  };
}

/** The week rule in force: the dated list when there is one, else the `week_start` column's day. */
export function weekRuleOf(
  column: IsoWeekday | null | undefined,
  prefs: Record<string, unknown> | null | undefined,
): IsoWeekday | WeekStarts {
  const list = parsePrefs(prefs).weekStarts;
  return list.length ? list : (column ?? 1);
}

/** The name of a tab: the user's, or the default. */
export const tabName = (prefs: Pick<Prefs, 'tabNames'>, id: TabId): string =>
  prefs.tabNames[id] ?? DEFAULT_TAB_NAMES[id];

/** The name of a level's band: the user's, or the default. */
export const levelNameOf = (prefs: Pick<Prefs, 'levelNames'>, level: number): string => {
  const band = levelBand(level);
  return prefs.levelNames[band] ?? DEFAULT_LEVEL_NAMES[band]!;
};

/** The mood and energy words in force: a custom word, else the default. */
export const moodWordsOf = (prefs: Pick<Prefs, 'moodWords'>): string[] =>
  DEFAULT_MOOD_WORDS.map((w, i) => prefs.moodWords.mood[i] ?? w);
export const energyWordsOf = (prefs: Pick<Prefs, 'moodWords'>): string[] =>
  DEFAULT_ENERGY_WORDS.map((w, i) => prefs.moodWords.energy[i] ?? w);
