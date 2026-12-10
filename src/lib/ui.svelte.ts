import { tick } from 'svelte';
import type { Route } from './router.svelte';

export type Panel =
  | 'help'
  | 'sync'
  | 'link'
  | 'energy'
  | 'confirm'
  | 'picker'
  | 'notify-how'
  | 'iphone-how'
  | 'freeze'
  | 'log'
  | 'projects'
  | 'achievement'
  | 'tag-rename'
  | 'list-add'
  | null;

/** A choice sheet: a radio list, with None first when the caller adds it. */
export interface PickerConfig {
  title: string;
  options: { id: string | null; label: string }[];
  value: string | null;
  onpick: (id: string | null) => void;
  /** What shows when there is nothing to choose. */
  empty?: string;
  /** A text link under the list (New project). */
  link?: { label: string; run: () => void };
}

/** The goal editor's Add projects sheet. */
export interface ProjectsConfig {
  goalId: string | null;
  selected: string[];
  onsave: (ids: string[]) => void;
  onnew: () => void;
}

/** A question with a main and a second answer (Leave without saving? / Delete <Project>?). */
export interface ConfirmConfig {
  title: string;
  text: string;
  primary: { label: string; run: () => void | Promise<void> };
  secondary: { label: string; run?: () => void };
}

export interface Toast {
  id: number;
  title: string;
  line: string;
  /** Present when the action can be taken back: the toast then offers Undo. */
  undo?: () => void;
  /** A failure: alert icon and a close button, no Undo, no timeout. */
  error?: boolean;
  /** An error toast's one link, for when the control that made the change is gone. */
  action?: { label: string; to: Route };
  /** What the error is about, so retrying that same thing clears it and nothing else does. */
  key?: string;
  /** XP this tick earned, shown as a chip before Undo (0 or absent: no chip). */
  xp?: number;
  /** More lines under `line`: a finished quest, an unlocked achievement (M12). */
  extra?: string[];
  /** A link in place of Undo (the "See" of "3 achievements earned"). */
  see?: Route;
}

/** How long a toast holds before it goes (components.md, Tick toast). */
export const TOAST_HOLD_MS = 4000;

class Ui {
  panel = $state<Panel>(null);
  /** One at a time: a new one replaces the one showing. */
  toast = $state<Toast | null>(null);
  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  private toastSeq = 0;
  /** Opened from a button; focus goes back to it on close. */
  opener: HTMLElement | null = null;
  laptop = $state(false);
  picker: PickerConfig | null = null;
  /** The task editor's fields kept while a project is made from its picker. */
  taskDraft: {
    id: string;
    title: string;
    notes: string;
    high: boolean;
    mode: 'none' | 'today' | 'tomorrow' | 'pick';
    picked: string;
  } | null = null;
  /** Set when a project is made from a task's picker: the task to go back to. */
  afterProjectFor: string | null = null;
  /** The project just made for that task. */
  afterProject: string | null = null;
  /** A habit or goal editor's fields kept while an area is made from its picker (P2-AreaPicker). */
  areaDraft: { to: Route; label: string; state: Record<string, unknown> } | null = null;
  /** The area just made from that picker: the editor chooses it when it comes back. */
  areaMade: string | null = null;
  /** The goal editor's "Add projects" sheet: what is ticked, and where the choice goes. */
  projects: ProjectsConfig | null = null;
  /** The project just made from that sheet: the goal editor ticks it when it comes back. */
  projectMade: string | null = null;
  confirm: ConfirmConfig | null = null;
  /** The Tasks tab showing (kept while the app is open). */
  /** The task open in the laptop's right panel over a page that is not Tasks. */
  taskPanel = $state<string | null>(null);
  closeTaskPanel(): void {
    const id = this.taskPanel;
    this.taskPanel = null;
    if (id)
      void tick().then(() =>
        document.querySelector<HTMLElement>(`a.task-link[href="/tasks/${id}"]`)?.focus(),
      );
  }
  /** A "kind:id" the Recently deleted screen focuses on arrival (from a not-found page). */
  focusDeleted = $state<string | null>(null);
  /** A not-found screen is showing: no tab of the navigation is current. */
  noTab = $state(false);
  /** A screen's own name for the page title, when it differs from its route's. */
  nameOverride = $state<string | null>(null);
  tasksTab = $state<'inbox' | 'today' | 'upcoming' | 'projects'>('inbox');
  /** The capture dialog is open. */
  capture = $state(false);
  private captureOpener: HTMLElement | null = null;
  /** The project capture opens with chosen (a project's Add task). */
  captureProject: string | null = null;
  /** A screen's file couldn't be loaded and the one reload is spent: the page shows LoadFailed. */
  loadFailed = $state<{ offline: boolean; key: string } | null>(null);
  /** The person has typed or toggled something on this screen (reset on every route change). */
  edited = false;
  /** The habit the link sheet is for. */
  linkHabit = $state<string | null>(null);
  /** The amount habit and day the Log sheet is for (M11). */
  logFor = $state<{ id: string; date: string } | null>(null);
  /** The goal the link-habits sheet is for. */
  linkGoal = $state<string | null>(null);
  /** The filter the goals list opens on (after deleting a goal it returns to Dropped). */
  goalsFilter = $state<'active' | 'achieved' | 'dropped'>('active');
  /** The Energy sheet's heading: after a mood pick, or opened from the energy button. */
  energyFrom: 'pick' | 'button' = 'pick';
  levelUp = $state<number | null>(null);
  /** A level reached on a mood pick opens once the Mood saved sheet closes. */
  levelUpWait: number | null = null;
  /** Where focus returns when the level-up screen closes: the tick that caused it. */
  levelUpOpener: HTMLElement | null = null;
  /** The tick's toast, held while its Level-up screen is open and shown once it closes (#80). */
  heldToast: Omit<Toast, 'id'> | null = $state(null);
  /** The achievement whose detail sheet is open: what the page worked out for it. */
  achievement = $state<{
    title: string;
    lines: string[];
    link: { label: string; to: Route } | null;
  } | null>(null);
  /** The Welcome back screen is showing in place of Today. */
  welcome = $state(false);
  /** A reminder was tapped: Today scrolls this habit's row into view and focuses its tick box. */
  focusHabit = $state<string | null>(null);
  /** The day the freeze sheet is open for. */
  freezeDay = $state<string | null>(null);
  /** Set when "+ New goal" is chosen from a habit: the goal editor starts with that habit checked. */
  newGoalFor: string | null = null;

  constructor() {
    if (typeof document !== 'undefined') {
      const note = (e: Event) => {
        const t = e.target as Element | null;
        if (t?.closest?.('.sheet') || !t?.closest?.('form')) return;
        if (e.type === 'click' && !t?.closest?.('[aria-pressed]')) return;
        this.edited = true;
      };
      for (const type of ['input', 'change', 'click']) document.addEventListener(type, note, true);
    }
    if (typeof matchMedia === 'undefined') return;
    const mq = matchMedia('(min-width: 1024px)');
    this.laptop = mq.matches;
    mq.addEventListener('change', (e) => {
      this.laptop = e.matches;
    });
  }

  /** A modal panel is open on a laptop (the link, energy, confirm and picker panels): a toast waits for it to close. */
  get toastBlocked(): boolean {
    return this.laptop && this.panel !== null && this.panel !== 'help' && this.panel !== 'sync';
  }

  showToast(
    title: string,
    line: string,
    undo?: () => void,
    xp?: number,
    extra?: string[],
    see?: Toast['see'],
  ): void {
    clearTimeout(this.toastTimer);
    this.toast = {
      id: ++this.toastSeq,
      title,
      line,
      undo,
      xp,
      extra: extra?.length ? extra : undefined,
      see,
    };
    this.toastArmed = false;
    if (!this.toastBlocked) this.armToast();
  }

  private toastArmed = true;
  /** Starts the 4 s hold of a toast that waited for a modal panel, once it shows. */
  armToast(): void {
    if (this.toastArmed || !this.toast || this.toast.error) return;
    this.toastArmed = true;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.dismissToast(), TOAST_HOLD_MS);
  }

  holdToast(
    title: string,
    line: string,
    undo?: () => void,
    xp?: number,
    extra?: string[],
    see?: Toast['see'],
  ): void {
    this.heldToast = { title, line, undo, xp, extra, see };
  }

  releaseToast(): void {
    const t = this.heldToast;
    this.heldToast = null;
    if (t) this.showToast(t.title, t.line, t.undo, t.xp, t.extra, t.see);
  }

  /**
   * Another screen (Back, a link): a Level-up still open or waiting goes, and the tick toast it
   * held shows now with its full hold. One closed on the way here (Change game settings) leaves
   * its toast for Today.
   */
  leaveScreen(): void {
    if (this.levelUp || this.levelUpWait) this.releaseToast();
    this.levelUp = null;
    this.levelUpWait = null;
    this.levelUpOpener = null;
  }

  /** Everything of the game that is on screen or waiting, for sign-out. */
  /** Game › Full: the XP a row's tick just earned, shown under it until the next tap. */
  rowXp = $state<{ id: string; date: string; text: string } | null>(null);

  resetGame(): void {
    this.rowXp = null;
    this.heldToast = null;
    this.welcome = false;
    this.leaveScreen();
  }

  /** The error toast (P1-TickFailed): replaces any toast and stays until closed or replaced. */
  showError(title: string, line: string, action?: Toast['action'], key?: string): void {
    clearTimeout(this.toastTimer);
    this.toast = { id: ++this.toastSeq, title, line, error: true, action, key };
  }

  dismissToast(): void {
    clearTimeout(this.toastTimer);
    this.toast = null;
  }

  openCapture(opener: HTMLElement, project: string | null = null): void {
    this.captureOpener = opener;
    this.captureProject = project;
    this.capture = true;
  }

  /** The opener, for a laptop dropdown that sits under it. */
  get captureFrom(): HTMLElement | null {
    return this.captureOpener;
  }

  closeCapture(): void {
    this.capture = false;
    const opener = this.captureOpener;
    this.captureOpener = null;
    opener?.focus();
  }

  toggle(panel: Exclude<Panel, null>, opener: HTMLElement): void {
    if (this.panel === panel) {
      this.close();
      return;
    }
    this.panel = panel;
    this.opener = opener;
  }

  close(): void {
    this.panel = null;
    this.linkHabit = null;
    this.linkGoal = null;
    this.logFor = null;
    const opener = this.opener;
    this.opener = null;
    if (this.levelUpWait) {
      this.levelUp = this.levelUpWait;
      this.levelUpWait = null;
      return;
    }
    opener?.focus();
  }
}

export const ui = new Ui();
