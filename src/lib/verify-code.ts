import type { OtpErrorLike } from './send-link';

export type CodeFailure = 'offline' | 'rate' | 'wrong' | 'expired' | 'failed';

/** Codes last 15 minutes, like the link (`otp_expiry` in config.jsonc). */
export const CODE_LIFETIME_MS = 15 * 60 * 1000;

/** How long to wait after too many wrong codes (the server's window is a few minutes). */
export const CODE_WAIT_SECONDS = 300;

/** The digits of what was typed or pasted, at most six: spaces and dashes drop out as they arrive. */
export function codeDigits(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 6);
}

/** The 6 digits, or null while fewer are entered. */
export function normaliseCode(raw: string): string | null {
  const digits = codeDigits(raw);
  return digits.length === 6 ? digits : null;
}

/**
 * Maps a verifyOtp error to a failure. GoTrue answers a wrong, used and expired code the
 * same way (`otp_expired`), so the only way to tell "expired" apart is the age of the email
 * this device sent; a used code reads as wrong.
 */
export function classifyVerifyError(
  error: OtpErrorLike,
  online: boolean,
  sentAt: number | null = null,
  now: number = Date.now(),
): CodeFailure {
  if (!online) return 'offline';
  if (error.status === 429 || error.code === 'over_request_rate_limit') return 'rate';
  if (
    error.code === 'otp_expired' ||
    error.code === 'validation_failed' ||
    (error.status === 403 && /expired|invalid/i.test(error.message ?? ''))
  ) {
    return sentAt !== null && now - sentAt >= CODE_LIFETIME_MS ? 'expired' : 'wrong';
  }
  return 'failed';
}
