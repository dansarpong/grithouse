import type { AuthChangeEvent, Session } from '@supabase/auth-js';
import { createDb, dbNameFor, pendingCount } from '../db';
import { ui } from './ui.svelte';
import { clearIdentity, readIdentity, writeIdentity, type Identity } from './identity';
import { HINT_KEY } from './reminder-hint';
import { authErrorCode, hasLinkCode, OTHER_BROWSER } from './magic-link';
import { classifyOtpError, isSilentDecline, type SendFailure } from './send-link';
import { landedSearch } from './landed';
import { recordSend, secondsUntilNextSend } from './send-rate';
import { classifyVerifyError, normaliseCode, type CodeFailure } from './verify-code';
import {
  readPendingEmail,
  readPendingSentAt,
  writePendingEmail,
  clearPendingEmail,
} from './pending-email';

const ENDED_KEY = 'gh.session-ended';
/** Set by a deliberate sign-out, in storage so every tab sees it; cleared by the next sign-in. */
const SIGN_OUT_KEY = 'gh.signed-out';

/** A session that ended on its own while changes were waiting on this device. */
export interface SessionEnded {
  email: string;
  waiting: number;
}

function readEnded(): SessionEnded | null {
  try {
    const v = JSON.parse(localStorage.getItem(ENDED_KEY) ?? 'null') as Partial<SessionEnded> | null;
    return v && typeof v.email === 'string' && typeof v.waiting === 'number' && v.waiting > 0
      ? { email: v.email, waiting: v.waiting }
      : null;
  } catch {
    return null;
  }
}

/** The auth client (about a third of the page's code) loads on demand, after Today has painted. */
const loadClient = () => import('./supabase').then((m) => m.supabase);

/** Resolves once the page has painted (or after 1.5 s in a tab that isn't drawing). */
function afterPaint(): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, 1500);
    requestAnimationFrame(() =>
      setTimeout(() => {
        clearTimeout(timer);
        resolve();
      }, 0),
    );
  });
}

/** The keys of a session the auth client stored in this browser (`sb-<project>-auth-token`). */
function sessionKeys(): string[] {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith('sb-') && k.endsWith('-auth-token')) keys.push(k);
  }
  return keys;
}

function hasStoredSession(): boolean {
  try {
    return sessionKeys().length > 0;
  } catch {
    return true;
  }
}

/** Removes the stored session without the auth client (its file may not load); true once none is left. */
function removeStoredSession(): boolean {
  try {
    for (const k of sessionKeys()) localStorage.removeItem(k);
    return sessionKeys().length === 0;
  } catch {
    return true;
  }
}

type Status = 'loading' | 'signed-out' | 'signed-in';

class Auth {
  status = $state<Status>('loading');
  identity = $state<Identity | null>(null);
  /** Set when the app was opened from a link that failed (for example expired). */
  linkError = $state<string | null>(null);
  /** The address a sign-in link was last sent to, so a failed link can offer "Send new". */
  pendingEmail = $state<string | null>(readPendingEmail());
  /** Set when the session ended with changes waiting: Sign in says they are kept and for whom. */
  sessionEnded = $state<SessionEnded | null>(readEnded());
  private signingOut = false;

  async init(): Promise<void> {
    this.linkError = authErrorCode(location.hash) ?? authErrorCode(location.search);
    const linkCode = !this.linkError && hasLinkCode(landedSearch);
    if (this.linkError) history.replaceState(null, '', location.pathname);

    const cached = readIdentity();
    if (cached) {
      this.identity = cached;
      this.status = 'signed-in';
    }

    window.addEventListener(
      'storage',
      (e) => e.key === SIGN_OUT_KEY && e.newValue && this.clearEnded(),
    );

    // Nothing stored and no link to follow: Sign in shows at once, the client (and its listener,
    // for a sign-in finished in this or another tab) loads after the paint.
    const nothingStored = !cached && !linkCode && !hasStoredSession();
    if (nothingStored) this.status = 'signed-out';
    if (cached || nothingStored) await afterPaint();
    const supabase = await loadClient().catch(() => null);
    if (!supabase) {
      // The client's file didn't arrive: a cached identity stays, otherwise Sign in shows.
      if (!cached) this.status = 'signed-out';
      return;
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
      if (cached) void this.noteSessionEnded(cached);
      clearIdentity();
      this.identity = null;
      this.status = 'signed-out';
    }
  }

  private apply(event: AuthChangeEvent, session: Session | null): void {
    if (session) {
      this.setUser(session);
    } else if (event === 'SIGNED_OUT') {
      // Our own sign-out reports signed-out itself, once the stored session is really gone.
      if (this.signingOut) return;
      if (this.identity) void this.noteSessionEnded(this.identity);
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
    try {
      localStorage.removeItem(SIGN_OUT_KEY);
    } catch {
      /* nothing to clear */
    }
    this.clearEnded();
    clearPendingEmail();
    this.pendingEmail = null;
  }

  async sendLink(
    email: string,
  ): Promise<{ ok: true } | { ok: false; kind: SendFailure; waitSeconds: number }> {
    if (!navigator.onLine) return { ok: false, kind: 'offline', waitSeconds: 0 };
    const wait = secondsUntilNextSend(email);
    if (wait > 0) return { ok: false, kind: 'rate', waitSeconds: wait };
    const supabase = await loadClient();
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
    const supabase = await loadClient();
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

  /**
   * The session ended without the user asking (revoked, expired, or signed out in another tab):
   * count what is still waiting on this device so Sign in can say it is kept.
   */
  private async noteSessionEnded(who: Identity): Promise<void> {
    try {
      // A deliberate sign-out in any tab leaves nothing to explain.
      if (localStorage.getItem(SIGN_OUT_KEY)) return;
      const db = createDb(dbNameFor(who.id));
      const waiting = await pendingCount(db).finally(() => db.close());
      // The sign-out flag can land after the broadcast: look again once the count is back.
      if (waiting === 0 || this.status === 'signed-in' || localStorage.getItem(SIGN_OUT_KEY))
        return;
      const ended = { email: who.email, waiting };
      localStorage.setItem(ENDED_KEY, JSON.stringify(ended));
      this.sessionEnded = ended;
    } catch {
      /* storage unavailable: Sign in shows without the note */
    }
  }

  private clearEnded(): void {
    this.sessionEnded = null;
    try {
      localStorage.removeItem(ENDED_KEY);
    } catch {
      /* nothing to clear */
    }
  }

  async signOut(): Promise<void> {
    if (ui.toast?.key === 'sign-out') ui.dismissToast();
    this.signingOut = true;
    this.clearEnded();
    try {
      localStorage.setItem(SIGN_OUT_KEY, '1');
    } catch {
      /* storage unavailable: another tab may show the note */
    }
    // This device stops getting reminders: its subscription goes before the session does.
    try {
      if (localStorage.getItem(HINT_KEY) === '1')
        await Promise.race([
          import('./reminders.svelte').then((m) => m.leaveDevice()),
          new Promise((resolve) => setTimeout(resolve, 2000)),
        ]);
    } catch {
      /* the server drops a subscription the browser no longer holds */
    }
    await loadClient()
      .then((supabase) => supabase.auth.signOut({ scope: 'local' }))
      .catch(() => undefined);
    // The next load signs the user back in from a session left in storage, so it goes whatever the
    // client did, and signed-out is only reported once it has.
    if (!removeStoredSession()) {
      this.signingOut = false;
      try {
        localStorage.removeItem(SIGN_OUT_KEY);
      } catch {
        /* storage unavailable */
      }
      ui.showError(
        'Couldn’t sign you out',
        'This browser kept your sign-in. Try Sign out again.',
        undefined,
        'sign-out',
      );
      return;
    }
    this.signingOut = false;
    clearIdentity();
    this.identity = null;
    this.status = 'signed-out';
  }
}

export const auth = new Auth();
