import { DEFAULT_ENERGY_WORDS, DEFAULT_MOOD_WORDS } from '../core/prefs';

export const moodWord = (n: number, words: readonly string[] = DEFAULT_MOOD_WORDS) =>
  words[n - 1] ?? '';
export const energyWord = (n: number, words: readonly string[] = DEFAULT_ENERGY_WORDS) =>
  words[n - 1] ?? '';
