export interface HelpEntry {
  q: string;
  a: string;
}

export type HelpScreen = 'signin' | 'today-first-run' | 'other';

const SIGN_IN: HelpEntry[] = [
  {
    q: 'Why is there no password?',
    a: 'GritHouse emails you a sign-in link instead. Tap it, or paste it on the Check your email screen.',
  },
  {
    q: 'The email hasn’t arrived.',
    a: 'Check your spam folder, then use “Send it again”. Each link lasts 15 minutes and works once.',
  },
  { q: 'What do you store about me?', a: 'Only your email address. No name.' },
];

const TODAY_FIRST_RUN: HelpEntry[] = [
  {
    q: 'How do I mark a habit done?',
    a: 'Tap its box. A tick and the word “Done” appear. Tap again to undo.',
  },
  {
    q: 'What’s the line under a habit?',
    a: 'The goal it counts towards and how far along that goal is. Each tick moves it.',
  },
  {
    q: 'Where do I start?',
    a: 'Add one habit you already half-do and link it to a goal you care about.',
  },
];

// Answers about features that aren't built yet are left out, so Goals, Results and Settings
// use this until their own answers apply.
const OTHER: HelpEntry[] = [
  {
    q: 'Is my data safe offline?',
    a: 'Yes. Everything you log is saved on this device first and works offline.',
  },
  {
    q: 'Does missing a day reset anything?',
    a: 'No. Nothing resets, and you can log up to 7 days back.',
  },
];

export const HELP_NOTE = 'Works offline. The text changes with the screen you opened it from.';

export function helpEntries(screen: HelpScreen): HelpEntry[] {
  return screen === 'signin' ? SIGN_IN : screen === 'today-first-run' ? TODAY_FIRST_RUN : OTHER;
}
