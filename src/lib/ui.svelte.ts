export type Panel = 'help' | 'sync' | null;

class Ui {
  panel = $state<Panel>(null);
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
