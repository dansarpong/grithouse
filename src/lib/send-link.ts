export type SendFailure = 'offline' | 'rate' | 'invalid' | 'failed';

export interface OtpErrorLike {
  name?: string;
  status?: number;
  code?: string;
  message?: string;
}

export const DEFAULT_WAIT_SECONDS = 60;

const LOCAL_PART = /^[\p{L}\p{N}!#$%&'*+/=?^_`{|}~-]+(\.[\p{L}\p{N}!#$%&'*+/=?^_`{|}~-]+)*$/u;
const DOMAIN_LABEL = /^[\p{L}\p{N}]([\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?$/u;

/**
 * The shape GoTrue accepts, so a malformed address gets the field error instead of a
 * "sent" screen: one @, a local part of letters, digits and the usual symbols, at most 64 characters with no leading,
 * trailing or doubled dots, a dotted domain, and 254 characters in all.
 */
export function isValidEmail(value: string): boolean {
  const email = value.trim();
  const at = email.indexOf('@');
  if (at < 1 || at !== email.lastIndexOf('@') || email.length > 254) return false;
  const local = email.slice(0, at);
  const labels = email.slice(at + 1).split('.');
  return (
    local.length <= 64 &&
    LOCAL_PART.test(local) &&
    labels.length >= 2 &&
    labels.every((label) => DOMAIN_LABEL.test(label)) &&
    !/^[0-9]+$/.test(labels[labels.length - 1]!)
  );
}

/**
 * Sign-ups are closed, so asking for a link for an address with no account is refused
 * by the server. This browser's UI counts that as sent, so the screen doesn't tell the two
 * cases apart (the raw API still does).
 */
export function isSilentDecline(error: OtpErrorLike): boolean {
  return (
    error.code === 'signup_disabled' ||
    error.code === 'otp_disabled' ||
    /signups? not allowed/i.test(error.message ?? '')
  );
}

/** Maps a Supabase auth error to one of the designed failure states. */
export function classifyOtpError(
  error: OtpErrorLike,
  online: boolean,
): { kind: SendFailure; waitSeconds: number } {
  if (!online) return { kind: 'offline', waitSeconds: 0 };
  const rate =
    error.status === 429 ||
    error.code === 'over_email_send_rate_limit' ||
    error.code === 'over_request_rate_limit';
  if (
    error.status === 400 &&
    (error.code === 'validation_failed' || error.code === 'email_address_invalid')
  ) {
    return { kind: 'invalid', waitSeconds: 0 };
  }
  if (rate) {
    const m = /(\d+)\s*seconds?/i.exec(error.message ?? '');
    const seconds = m ? Number(m[1]) : DEFAULT_WAIT_SECONDS;
    return { kind: 'rate', waitSeconds: Math.max(1, seconds) };
  }
  return { kind: 'failed', waitSeconds: 0 };
}

export function formatWait(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
