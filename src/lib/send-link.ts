export type SendFailure = 'offline' | 'rate' | 'failed';

export interface OtpErrorLike {
  name?: string;
  status?: number;
  code?: string;
  message?: string;
}

export const DEFAULT_WAIT_SECONDS = 60;

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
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
