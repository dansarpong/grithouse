export interface HelpEntry {
  q: string;
  a: string;
}

export type HelpScreen = 'signin' | 'settings' | 'other';

const STORED: HelpEntry = {
  q: 'What do you store about me?',
  a: 'Only your email address. No name.',
};

const SIGN_IN: HelpEntry[] = [
  {
    q: 'Why is there no password?',
    a: 'GritHouse emails you a sign-in link and a 6-digit code instead. Tap the link, or type the code on the Check your email screen.',
  },
  {
    q: 'I opened the link on another device.',
    a: 'The link only works where you asked for it. Come back here and type the 6-digit code from the same email.',
  },
  {
    q: 'The email hasn’t arrived.',
    a: 'Check your spam folder, then use “Send it again”. The link and the code last 15 minutes and work once.',
  },
  STORED,
];

// Each answer is shown only once its feature has shipped (reference/help.md, "What M1 shows"):
// until habits, goals and results exist, Today, Goals and Results use these two, and Settings
// puts the stored-data answer first.
const OTHER: HelpEntry[] = [
  {
    q: 'Is my data safe offline?',
    a: 'Yes. Everything you log is saved on this device first and works offline.',
  },
  {
    q: 'Does missing a day reset anything?',
    a: 'No. Nothing resets.',
  },
];

export const HELP_NOTE = 'Works offline. The text changes with the screen you opened it from.';

export function helpEntries(screen: HelpScreen): HelpEntry[] {
  return screen === 'signin' ? SIGN_IN : screen === 'settings' ? [STORED, ...OTHER] : OTHER;
}
