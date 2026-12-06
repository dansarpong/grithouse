import { EMAIL_CODE } from './flags';

export interface HelpEntry {
  q: string;
  a: string;
}

export type HelpScreen =
  | 'signin'
  | 'settings'
  | 'today'
  | 'today-empty'
  | 'past-day'
  | 'habit-editor'
  | 'habits'
  | 'other';

const STORED: HelpEntry = {
  q: 'What do you store about me?',
  a: 'Only your email address. No name.',
};

const SIGN_IN_LINK: HelpEntry[] = [
  {
    q: 'Why is there no password?',
    a: 'GritHouse emails you a sign-in link instead. Open the email on this device and tap the link.',
  },
  {
    q: 'I opened the link on another device.',
    a: 'The link only works in the browser where you asked for it, and opening it elsewhere uses it up. Send a new link from the device you want to use.',
  },
  {
    q: 'The email hasn’t arrived.',
    a: 'Check your spam folder, then use “Send it again”. Each link lasts 15 minutes and works once.',
  },
  STORED,
];

// Once the email carries a code (custom SMTP, VITE_EMAIL_CODE=1) the code wording of #16 applies.
const SIGN_IN_CODE: HelpEntry[] = [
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

const SIGN_IN = EMAIL_CODE ? SIGN_IN_CODE : SIGN_IN_LINK;

// Each answer is shown only once its feature has shipped (reference/help.md): habits, check-ins,
// past-day logging and the editor ship in M2; goal links, results, game and export don't yet, so
// their answers (and the bracketed goal clauses) are left out.
const OTHER: HelpEntry[] = [
  {
    q: 'Is my data safe offline?',
    a: 'Yes. Everything you log is saved on this device first and works offline.',
  },
  {
    q: 'Does missing a day reset anything?',
    a: 'No. Nothing resets, and you can log any of the last 7 days.',
  },
];

const TODAY: HelpEntry[] = [
  {
    q: 'How do I mark a habit done?',
    a: 'Tap its box. A tick and the word “Done” appear. Tap again to undo.',
  },
  {
    q: 'I missed a day.',
    a: 'Nothing resets. Tap the day in the week strip at the top to log it: any of the last 7 days.',
  },
  {
    q: 'What does “3 of 4 this week” mean?',
    a: 'Ticks so far this week against the habit’s weekly target. Weeks run Monday to Sunday.',
  },
];

const CHANGE_HABIT: HelpEntry = {
  q: 'How do I change or archive a habit?',
  a: 'Open All habits at the end of the list and pick the habit.',
};

const TODAY_EMPTY: HelpEntry[] = [
  {
    q: 'Where do I start?',
    a: 'Add one habit you already half-do.',
  },
  ...TODAY,
];

const PAST_DAY: HelpEntry[] = [
  {
    q: 'How far back can I log?',
    a: 'Any of the last 7 days, today included: the days in the week strip.',
  },
  {
    q: 'Which habits are listed?',
    a: 'The ones scheduled that day, under the schedule you had then.',
  },
  { q: 'Does a late tick count?', a: 'Yes. It counts in that day’s week.' },
];

const HABIT_EDITOR: HelpEntry[] = [
  {
    q: 'Why does it ask “When will you do it?”',
    a: 'A clear “when”, like “after dinner”, makes a habit far more likely to happen. It’s optional.',
  },
  {
    q: 'Times a week or set days?',
    a: 'Times a week: any days, as long as the count is reached. Set days: only the days you pick.',
  },
  {
    q: 'How do I remove a habit?',
    a: 'Archive it with “Archive habit” under Save. Its past check-ins are kept.',
  },
];

const HABITS: HelpEntry[] = [
  {
    q: 'What does archiving do?',
    a: 'It takes a habit off Today and the week strip. Its check-ins are kept.',
  },
  {
    q: 'How do I bring a habit back?',
    a: 'Open it under Archived and use “Unarchive habit”.',
  },
];

const DELETED_HELP: HelpEntry = {
  q: 'What’s Recently deleted?',
  a: 'Things you delete stay there for 30 days, so you can restore them.',
};

export const HELP_NOTE = 'Works offline. The text changes with the screen you opened it from.';

export function helpEntries(screen: HelpScreen): HelpEntry[] {
  switch (screen) {
    case 'signin':
      return SIGN_IN;
    case 'settings':
      return [STORED, DELETED_HELP, ...OTHER];
    case 'today':
      return [...TODAY, CHANGE_HABIT];
    case 'today-empty':
      return TODAY_EMPTY;
    case 'past-day':
      return PAST_DAY;
    case 'habit-editor':
      return HABIT_EDITOR;
    case 'habits':
      return HABITS;
    default:
      return OTHER;
  }
}
