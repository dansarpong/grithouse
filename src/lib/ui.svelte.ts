export type Panel = 'help' | 'sync' | null;

export interface Toast {
  id: number;
  title: string;
  line: string;
  /** Present when the action can be taken back: the toast then offers Undo. */
  undo?: () => void;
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

  constructor() {
    if (typeof matchMedia === 'undefined') return;
    const mq = matchMedia('(min-width: 1024px)');
    this.laptop = mq.matches;
    mq.addEventListener('change', (e) => {
      this.laptop = e.matches;
    });
  }

  showToast(title: string, line: string, undo?: () => void): void {
    clearTimeout(this.toastTimer);
    this.toast = { id: ++this.toastSeq, title, line, undo };
    this.toastTimer = setTimeout(() => this.dismissToast(), TOAST_HOLD_MS);
  }

  dismissToast(): void {
    clearTimeout(this.toastTimer);
    this.toast = null;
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
    const opener = this.opener;
    this.opener = null;
    opener?.focus();
  }
}

export const ui = new Ui();
