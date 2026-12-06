import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { clearIdentity, readIdentity, writeIdentity, type Identity } from './identity';
import { authErrorCode, hasLinkCode, OTHER_BROWSER } from './magic-link';
import { classifyOtpError, isSilentDecline, type SendFailure } from './send-link';
import { landedSearch, supabase } from './supabase';
import { recordSend, secondsUntilNextSend } from './send-rate';
import { classifyVerifyError, normaliseCode, type CodeFailure } from './verify-code';
import {
  readPendingEmail,
  readPendingSentAt,
  writePendingEmail,
  clearPendingEmail,
} from './pending-email';

type Status = 'loading' | 'signed-out' | 'signed-in';

class Auth {
  status = $state<Status>('loading');
  identity = $state<Identity | null>(null);
  /** Set when the app was opened from a link that failed (for example expired). */
  linkError = $state<string | null>(null);
  /** The address a sign-in link was last sent to, so a failed link can offer "Send new". */
  pendingEmail = $state<string | null>(readPendingEmail());

  async init(): Promise<void> {
    this.linkError = authErrorCode(location.hash) ?? authErrorCode(location.search);
    const linkCode = !this.linkError && hasLinkCode(landedSearch);
    if (this.linkError) history.replaceState(null, '', location.pathname);

    const cached = readIdentity();
    if (cached) {
      this.identity = cached;
      this.status = 'signed-in';
    }

    supabase.auth.onAuthStateChange((event: AuthChangeEvent, session: Session | null) => {
      this.apply(event, session);
    });

    const { data, error } = await supabase.auth
      .getSession()
      .catch(() => ({ data: { session: null }, error: { name: 'AuthRetryableFetchError' } }));
    const networkFailure = error?.name === 'AuthRetryableFetchError';
    // The client has tried the exchange by now; the address is cleaned up either way.
    if (linkCode) history.replaceState(null, '', location.pathname);
    if (data.session) {
      this.setUser(data.session);
    } else if (linkCode && !cached) {
      // The link carried a code this browser can't exchange: it didn't ask for it.
      this.linkError = OTHER_BROWSER;
      this.status = 'signed-out';
    } else if (!cached || (navigator.onLine && !networkFailure)) {
      clearIdentity();
      this.identity = null;
      this.status = 'signed-out';
    }
  }

  private apply(event: AuthChangeEvent, session: Session | null): void {
    if (session) {
      this.setUser(session);
    } else if (event === 'SIGNED_OUT') {
      clearIdentity();
      this.identity = null;
      this.status = 'signed-out';
    }
  }

  private setUser(session: Session): void {
    const email = session.user.email;
    if (!email) return;
    const identity = { id: session.user.id, email };
    writeIdentity(identity);
    this.identity = identity;
    this.status = 'signed-in';
    this.linkError = null;
    clearPendingEmail();
    this.pendingEmail = null;
  }

  async sendLink(
    email: string,
  ): Promise<{ ok: true } | { ok: false; kind: SendFailure; waitSeconds: number }> {
    if (!navigator.onLine) return { ok: false, kind: 'offline', waitSeconds: 0 };
    const wait = secondsUntilNextSend(email);
    if (wait > 0) return { ok: false, kind: 'rate', waitSeconds: wait };
    const { error } = await supabase.auth
      .signInWithOtp({
        email,
        options: { emailRedirectTo: location.origin, shouldCreateUser: false },
      })
      .catch((e: unknown) => ({ error: { name: 'AuthRetryableFetchError', message: String(e) } }));
    if (!error || isSilentDecline(error)) {
      recordSend(email);
      writePendingEmail(email);
      this.pendingEmail = email;
      return { ok: true };
    }
    return { ok: false, ...classifyOtpError(error, navigator.onLine) };
  }

  /**
   * Sign in with the 6-digit code from the email, on any device. Success arrives through
   * onAuthStateChange like a followed link.
   */
  async verifyCode(
    email: string,
    code: string,
  ): Promise<{ ok: true } | { ok: false; kind: CodeFailure }> {
    const token = normaliseCode(code);
    if (!token) return { ok: false, kind: 'wrong' };
    if (!navigator.onLine) return { ok: false, kind: 'offline' };
    const { error } = await supabase.auth
      .verifyOtp({ email, token, type: 'email' })
      .catch((e: unknown) => ({ error: { name: 'AuthRetryableFetchError', message: String(e) } }));
    if (!error) return { ok: true };
    return { ok: false, kind: classifyVerifyError(error, navigator.onLine, readPendingSentAt()) };
  }

  forgetPendingEmail(): void {
    clearPendingEmail();
    this.pendingEmail = null;
  }

  async signOut(): Promise<void> {
    await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
    clearIdentity();
    this.identity = null;
    this.status = 'signed-out';
  }
}

export const auth = new Auth();
