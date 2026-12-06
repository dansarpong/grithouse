import { auth } from './auth.svelte';
import { CODE_WAIT_SECONDS, codeDigits, normaliseCode } from './verify-code';

export type CodeBanner = 'expired' | 'rate' | 'offline' | null;

/** The 6-digit code field on Check your email: value, busy state, errors and the too-many-tries wait. */
export class CodeEntry {
  code = $state('');
  busy = $state(false);
  /** Field errors: fewer than 6 digits, or a code the server refused. */
  error = $state<'short' | 'wrong' | null>(null);
  banner = $state<CodeBanner>(null);
  waitLeft = $state(0);
  private timer: ReturnType<typeof setInterval> | undefined;

  get waiting(): boolean {
    return this.waitLeft > 0;
  }

  /** Every keystroke or paste: only digits stay, at most six, and the old error goes. */
  set(raw: string): void {
    this.code = codeDigits(raw);
    this.error = null;
    if (this.banner !== 'rate') this.banner = null;
  }

  clearBanner(): void {
    this.banner = null;
  }

  /** Sign in on tap or Enter, never on the sixth digit. Returns true when the code was refused for the field. */
  async submit(email: string): Promise<'field-error' | 'done'> {
    if (this.busy || this.waiting) return 'done';
    this.banner = null;
    this.error = null;
    if (!normaliseCode(this.code)) {
      this.error = 'short';
      return 'field-error';
    }
    this.busy = true;
    const result = await auth.verifyCode(email, this.code);
    this.busy = false;
    if (result.ok) return 'done';
    switch (result.kind) {
      case 'offline':
        this.banner = 'offline';
        break;
      case 'rate':
        this.banner = 'rate';
        this.startWait(CODE_WAIT_SECONDS);
        break;
      case 'expired':
        this.banner = 'expired';
        break;
      case 'wrong':
        this.error = 'wrong';
        return 'field-error';
      default:
        // 'failed': copy.md has no failure state for code entry, so nothing is claimed about the code.
        break;
    }
    return 'done';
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
      }
    }, 1000);
  }

  destroy(): void {
    clearInterval(this.timer);
  }
}
