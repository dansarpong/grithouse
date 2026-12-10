import { cleanName, codePoints, countFrom } from './prefs';

/** "Up to 16 characters." when a name is over its limit. */
export function lengthError(text: string, max: number): string | null {
  return codePoints(text.trim()) > max ? `Up to ${max} characters.` : null;
}

/** The counter shows from 85% of the limit. */
export function showCount(text: string, max: number): boolean {
  return codePoints(text.trim()) >= countFrom(max);
}

/** The value to store for a name field: the trimmed text, null when empty or equal to the default. */
export function storedName(text: string, fallback: string): string | null {
  const n = cleanName(text);
  return n === null || n === fallback ? null : n;
}

/**
 * Which fields of one scale carry a word an earlier field already has (the later one is flagged).
 * An empty field means its default, which counts. Compared ignoring case.
 */
export function duplicateWords(fields: readonly string[], defaults: readonly string[]): boolean[] {
  const seen = new Set<string>();
  return fields.map((f, i) => {
    const word = (cleanName(f) ?? defaults[i] ?? '').toLocaleLowerCase();
    if (seen.has(word)) return true;
    seen.add(word);
    return false;
  });
}

/** Whether two lists of fields mean the same stored names. */
export function sameNames(a: readonly (string | null)[], b: readonly (string | null)[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}
