export const MOOD_WORDS = ['Rough', 'Low', 'Okay', 'Good', 'Great'] as const;
export const ENERGY_WORDS = ['Drained', 'Low', 'Steady', 'Good', 'High'] as const;

export const moodWord = (n: number) => MOOD_WORDS[n - 1] ?? '';
export const energyWord = (n: number) => ENERGY_WORDS[n - 1] ?? '';
