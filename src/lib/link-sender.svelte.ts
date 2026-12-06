import { auth } from './auth.svelte';
import { DEFAULT_WAIT_SECONDS, type SendFailure } from './send-link';

export type Banner = Exclude<SendFailure, 'invalid'> | 'expired' | null;

/** Send-a-link state shared by the sign-in screens: busy, banner, rate-limit countdown. */
export class LinkSender {
  sending = $state(false);
  banner = $state<Banner>(null);
  /** The server refused the address as not an email: shown as the field error on sign-in. */
  invalid = $state(false);
  waitLeft = $state(0);
  /** Set to the normal label when a wait ends, for screen readers. */
  waitEnded = $state(false);
  /** A link went out from this screen: Check your email says "New link sent" until the next action. */
  sentAgain = $state(false);
  private timer: ReturnType<typeof setInterval> | undefined;

  get waiting(): boolean {
    return this.waitLeft > 0;
  }

  clearBanner(): void {
    this.invalid = false;
    this.sentAgain = false;
    if (this.banner !== 'rate') this.banner = null;
  }

  /** Returns true when the link was sent. */
  async send(email: string): Promise<boolean> {
    if (this.sending || this.waiting) return false;
    this.banner = null;
    this.invalid = false;
    this.sentAgain = false;
    this.waitEnded = false;
    this.sending = true;
    const result = await auth.sendLink(email);
    this.sending = false;
    if (result.ok) return true;
    if (result.kind === 'invalid') {
      this.invalid = true;
      return false;
    }
    this.banner = result.kind;
    if (result.kind === 'rate') this.startWait(result.waitSeconds || DEFAULT_WAIT_SECONDS);
    return false;
  }

  /** Wait out the per-address limit without a banner (Send it again counts down). */
  hold(seconds: number): void {
    if (seconds > 0) this.startWait(seconds);
  }

  private startWait(seconds: number): void {
    this.waitLeft = seconds;
    clearInterval(this.timer);
    this.timer = setInterval(() => {
      this.waitLeft -= 1;
      if (this.waitLeft <= 0) {
        clearInterval(this.timer);
        this.waitLeft = 0;
        this.banner = null;
        this.waitEnded = true;
      }
    }, 1000);
  }

  destroy(): void {
    clearInterval(this.timer);
  }
}
