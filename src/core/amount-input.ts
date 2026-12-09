import { MAX_AMOUNT } from './amount';

/** What only screens that type an amount use; imported by path so Today carries none of it. */

/** Whether a unit is the one a goal counts in: the same text, ignoring case and outer spaces. */
export const sameUnit = (a: string | null | undefined, b: string | null | undefined): boolean =>
  (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase() && (a ?? '').trim() !== '';

export type AmountError = 'empty' | 'low' | 'fraction' | 'high' | null;

/** The error a typed amount (a target or a log) has, from the text as typed. */
export function amountError(text: string): AmountError {
  const t = text.trim().replace(/,/g, '');
  if (t === '') return 'empty';
  const n = Number(t);
  if (!Number.isFinite(n)) return 'fraction';
  if (!Number.isInteger(n)) return 'fraction';
  if (n < 1) return 'low';
  if (n > MAX_AMOUNT) return 'high';
  return null;
}

export const parseAmount = (text: string): number => Number(text.trim().replace(/,/g, ''));
