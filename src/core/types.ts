import type { Envelope, MutableEnvelope } from './envelope';

/** Local calendar date, `YYYY-MM-DD`, in the timezone where it was made. */
export type LocalDate = string;
/** Day of week, 1 = Monday ... 7 = Sunday. */
export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type GameIntensity = 'off' | 'subtle' | 'full';
export type XpExperimentGroup = 'game' | 'control';

/** Journal passphrase check (M8): salt and verifier travel together, so they are one field. */
export interface JournalKey {
  salt: string;
  verifier: string;
  kdf: string;
  /**
   * Present only while a passphrase change is being carried out (re-encrypting every entry): the old
   * check and each key wrapped by the other, so either passphrase opens both and an interrupted change
   * can finish. Removed when the last entry is re-encrypted.
   */
  pending?: { prev: { salt: string; verifier: string; kdf: string }; a: string; b: string };
}

/**
 * Settings for one account. One row per user with `id === user_id`, so every
 * device writes the same row. Email lives in auth, not here.
 */
export interface UserSettings extends MutableEnvelope {
  timezone: string;
  /** Week start day, 1 = Monday. */
  week_start: IsoWeekday;
  game_intensity: GameIntensity;
  xp_experiment_group: XpExperimentGroup | null;
  hub_name: string | null;
  /** Celebrations and haptics switches. */
  celebrations: boolean;
  haptics: boolean;
  /** Sunday review nudge switch (M9). */
  sunday_nudge: boolean;
  /** Its time of day, `HH:MM`, on the device's local Sunday. */
  sunday_nudge_time: string;
  /** Null until the journal is turned on (M8). */
  journal_key: JournalKey | null;
  /**
   * Theme, accent, spacing, module switches, section order, custom names, mood scale (M14).
   * Merges per top-level key (`field_hlc["prefs.theme"]`), so a theme change on one
   * device and a section rename on another both survive. Remove a key by setting it to null.
   */
  prefs: Record<string, unknown>;
}

/** Fractional rank (double precision): a row moved between two others takes their midpoint. */
export type SortOrder = number;

export interface Area extends MutableEnvelope {
  name: string;
  icon: string;
  sort_order: SortOrder;
}

export type GoalType = 'total' | 'consistency' | 'amount' | 'streak' | 'mixed';
export type GoalStatus = 'not_started' | 'in_progress' | 'achieved' | 'dropped';

export interface Goal extends MutableEnvelope {
  name: string;
  area_id: string | null;
  type: GoalType;
  /** Ticks (total), weeks (consistency), units (amount), days (streak). */
  target: number;
  unit: string | null;
  starts_on: LocalDate | null;
  ends_on: LocalDate | null;
  status: GoalStatus;
  /** Set when the goal is achieved; with `status` it drives the one-off XP event. */
  achieved_on: LocalDate | null;
  /** Mixed goals: weights per item id, equal when empty. Merges per key like `prefs`. */
  weights: Record<string, number>;
}

export type HabitKind = 'yes_no' | 'quantity';

export interface Habit extends MutableEnvelope {
  name: string;
  icon: string;
  /** Habit colour token name, e.g. "clay". */
  color: string;
  kind: HabitKind;
  unit: string | null;
  archived: boolean;
  /** The optional "When will you do it?" cue. */
  when_cue: string | null;
  area_id: string | null;
  sort_order: SortOrder;
  /** Reminder time of day, `HH:MM`, in the device's local time (M9). */
  reminder_time: string | null;
  reminder_enabled: boolean;
}

export type ScheduleRule = 'daily' | 'times_per_week' | 'set_days';

/** One version per edit: past weeks keep the rule they had. Insert-only. */
export interface HabitSchedule extends Envelope {
  habit_id: string;
  effective_from: LocalDate;
  rule: ScheduleRule;
  /** For `times_per_week`. */
  times_per_week: number | null;
  /** For `set_days`. */
  days: IsoWeekday[] | null;
  /** Quantity habits only. */
  quantity_target: number | null;
}

export interface HabitGoalLink extends MutableEnvelope {
  habit_id: string;
  goal_id: string;
  weight: number;
  linked_on: LocalDate;
  unlinked_on: LocalDate | null;
}

export type CheckinAction = 'add' | 'remove';

/**
 * Append-only event. Yes/no: the day's state is the latest add or remove.
 * Quantity: adds minus removes. Two offline "+10 min" logs both count.
 */
export interface Checkin extends Envelope {
  habit_id: string;
  local_date: LocalDate;
  /** 1 for yes/no habits; the amount for quantity habits. */
  value: number;
  action: CheckinAction;
}

/**
 * Append-only event. The latest event (by HLC) for a local date is the current
 * mood. `mood: null` clears the day. No free text in Phase 1.
 */
export interface MoodCheckin extends Envelope {
  local_date: LocalDate;
  /** 1 to 5: Rough, Low, Okay, Good, Great. */
  mood: 1 | 2 | 3 | 4 | 5 | null;
  /** 1 to 5: Drained, Low, Steady, Good, High. */
  energy: 1 | 2 | 3 | 4 | 5 | null;
}

export interface JournalEntry extends MutableEnvelope {
  local_date: LocalDate;
  /**
   * Encrypted on the device before sync (M8): holds title and body as one
   * ciphertext string. Never plain text on the server.
   */
  body: string;
  /** Encryption parameters (algorithm, iv, key version). */
  enc: Record<string, unknown>;
  tags: string[];
  /**
   * Set on the version kept when two devices edited the same entry: points at
   * the entry that became current. Such versions are shown as "edited on two devices".
   */
  conflict_of: string | null;
}

export type FreezeKind = 'earned' | 'spent' | 'unspent';

/** Append-only. */
export interface FreezeEvent extends Envelope {
  kind: FreezeKind;
  local_date: LocalDate;
  /**
   * `spent`: the day it covers. `unspent` (Undo): the day it uncovers. `earned`: the first day of
   * the perfect week that earned it (one earn per week, however many devices record it).
   */
  covers_date: LocalDate | null;
}

/** Append-only log of every change to the game switch with its time (a recorded metric). */
export interface GameSwitchEvent extends Envelope {
  intensity: GameIntensity;
  changed_at: string;
}

export type TaskPriority = 'normal' | 'high';
export type TaskStatus = 'open' | 'done';

export interface Task extends MutableEnvelope {
  title: string;
  notes: string | null;
  due_on: LocalDate | null;
  priority: TaskPriority;
  /** Null with `in_inbox` true until triaged. */
  project_id: string | null;
  goal_id: string | null;
  in_inbox: boolean;
  status: TaskStatus;
  completed_on: LocalDate | null;
  sort_order: SortOrder;
}

export type ProjectStatus = 'open' | 'done' | 'archived';

export interface Project extends MutableEnvelope {
  name: string;
  /** Projects sit under goals. */
  goal_id: string | null;
  status: ProjectStatus;
  sort_order: SortOrder;
}

export type ListKind = 'reading' | 'ideas';
export type ListItemStatus = 'now' | 'next' | 'finished';

/** An entry in the Reading or Ideas lists (M13). */
export interface ListItem extends MutableEnvelope {
  list: ListKind;
  title: string;
  note: string | null;
  status: ListItemStatus;
  finished_on: LocalDate | null;
  sort_order: SortOrder;
}

export type ActivityKind =
  | 'task_completed'
  | 'journal_entry'
  | 'results_viewed'
  | 'goal_achieved'
  | 'quest_completed'
  | 'achievement_unlocked';

/**
 * Append-only record of an XP source that isn't a check-in. XP is derived from these
 * and never shrinks: reopening a task adds no event and removes none. `ref_id` names
 * what earned it (task id, goal id, the local day for journal XP, the week start), and
 * (kind, ref_id) is unique, so two devices recording the same thing count once:
 * push with `insert ... on conflict do nothing` and no conflict target (a duplicate
 * (kind, ref_id) with a different id is a unique violation, which only a target-less
 * clause absorbs), and dedupe on (kind, ref_id) when reading.
 */
export interface ActivityEvent extends Envelope {
  kind: ActivityKind;
  local_date: LocalDate;
  ref_id: string;
}

/** A Web Push subscription for one device (M9). */
export interface PushSubscription extends MutableEnvelope {
  endpoint: string;
  p256dh: string;
  auth: string;
  label: string | null;
  /** The device's IANA time zone: its reminders are due by this zone's clock. */
  timezone: string;
  /** The local date this device's app last opened ("Last seen"). */
  last_seen_on: LocalDate | null;
}

/** Everything the app stores, keyed by table name. */
export interface EntityMap {
  user_settings: UserSettings;
  area: Area;
  goal: Goal;
  habit: Habit;
  habit_schedule: HabitSchedule;
  habit_goal_link: HabitGoalLink;
  checkin: Checkin;
  mood_checkin: MoodCheckin;
  journal_entry: JournalEntry;
  freeze_event: FreezeEvent;
  game_switch_event: GameSwitchEvent;
  activity_event: ActivityEvent;
  push_subscription: PushSubscription;
  task: Task;
  project: Project;
  list_item: ListItem;
}

export type TableName = keyof EntityMap;

/** `mutable` tables carry `field_hlc` and accept updates; `append_only` tables are insert-only. */
export const TABLE_KINDS: Record<TableName, 'mutable' | 'append_only'> = {
  user_settings: 'mutable',
  area: 'mutable',
  goal: 'mutable',
  habit: 'mutable',
  habit_schedule: 'append_only',
  habit_goal_link: 'mutable',
  checkin: 'append_only',
  mood_checkin: 'append_only',
  journal_entry: 'mutable',
  freeze_event: 'append_only',
  game_switch_event: 'append_only',
  activity_event: 'append_only',
  push_subscription: 'mutable',
  task: 'mutable',
  project: 'mutable',
  list_item: 'mutable',
};

export const TABLE_NAMES = Object.keys(TABLE_KINDS) as TableName[];

export type MutableTableName = {
  [K in TableName]: EntityMap[K] extends MutableEnvelope ? K : never;
}[TableName];
export type AppendOnlyTableName = Exclude<TableName, MutableTableName>;

/** jsonb map columns that merge per key; their `field_hlc` keys are `<column>.<key>`. */
export const MAP_FIELDS = {
  user_settings: ['prefs'],
  goal: ['weights'],
} as const satisfies Partial<Record<MutableTableName, readonly string[]>>;

/** The one settings row of an account: its id is the user id. */
export function settingsId(userId: string): string {
  return userId;
}
