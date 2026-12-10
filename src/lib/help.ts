import { EMAIL_CODE } from './flags';

export interface HelpEntry {
  q: string;
  a: string;
}

export type HelpScreen =
  | 'signin'
  | 'check-email'
  | 'settings'
  | 'today'
  | 'today-empty'
  | 'past-day'
  | 'habit-editor'
  | 'habits'
  | 'goals'
  | 'goals-empty'
  | 'goal-detail'
  | 'goal-editor'
  | 'results'
  | 'tasks'
  | 'task'
  | 'project'
  | 'journal'
  | 'reminders'
  | 'area'
  | 'areas'
  | 'achievements'
  | 'quests'
  | 'week-start'
  | 'trends'
  | 'appearance'
  | 'more'
  | 'sections'
  | 'names'
  | 'mood-words'
  | 'journal-tags'
  | 'lists'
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

const OPEN_SOURCE: HelpEntry = {
  q: 'Is GritHouse open source?',
  a: 'Yes, under the AGPL-3.0 license. The code is on GitHub: github.com/dansarpong/grithouse.',
};

// Each answer is shown only once its feature has shipped (reference/help.md): habits, check-ins,
// past-day logging and the editor ship in M2, goals and goal links in M4, the game in M5, results
// and export in M6.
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
    q: 'What’s the line under a habit?',
    a: 'The goal it counts towards and how far along that goal is. Each tick moves it.',
  },
  {
    q: 'What does “3 of 4 this week” mean?',
    a: 'Ticks so far this week against the habit’s weekly target. A week starts on the day set in Week starts on (Monday unless you change it).',
  },
];

const CHANGE_HABIT: HelpEntry = {
  q: 'How do I change or archive a habit?',
  a: 'Open All habits at the end of the list and pick the habit.',
};

const TODAY_EMPTY: HelpEntry[] = [
  {
    q: 'Where do I start?',
    a: 'Add one habit you already half-do and link it to a goal you care about.',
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
  { q: 'Does a late tick count?', a: 'Yes. It counts in that day’s week, and its goal moves.' },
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
  {
    q: 'What’s an amount habit?',
    a: 'One you log in steps, like 8 glasses of water or 20 minutes of reading. Tap + as you go; the day counts once it reaches its target.',
  },
  {
    q: 'Can I change it to a tick later?',
    a: 'Only before its first check-in. After that, make a new habit.',
  },
];

const TOTAL_OR_CONSISTENCY: HelpEntry = {
  q: 'What’s the difference between Total and Consistency?',
  a: 'Total: each tick adds 1, as in “Exercise 48 times by end of Feb”. Consistency: each week a habit hits its target counts 1, as in “4 sessions a week for 12 weeks”.',
};

const GOALS: HelpEntry[] = [
  TOTAL_OR_CONSISTENCY,
  {
    q: 'How does a habit count towards a goal?',
    a: 'Link it, from the goal’s “Link a habit” or the habit’s “Link to goal”. Every tick of that habit then moves the goal.',
  },
  {
    q: 'Why didn’t an older tick count?',
    a: 'A habit counts towards a goal from the day you link it. Ticks from before that day stay out of the goal.',
  },
  {
    q: 'What are Achieved and Dropped?',
    a: 'Goals you’ve marked achieved or dropped. They’re kept in those filters; nothing is deleted.',
  },
];

const GOAL_DETAIL: HelpEntry[] = [
  {
    q: 'What’s “Pace needed”?',
    a: 'How many a week you need from now on to reach the target by the end date.',
  },
  {
    q: 'What are “Spare weeks”?',
    a: 'On a consistency goal, how many weeks can pass without counting and the goal can still be reached by its end date.',
  },
  {
    q: 'Why does an entry say “logged Fri”?',
    a: 'It was logged later, for that day, from the week strip.',
  },
  {
    q: 'Does the week I link a habit count?',
    a: 'Yes. That week asks only for the days left in it: the due days from the day you link it, or for “times a week”, no more ticks than days left. The same goes for a goal’s first and last weeks.',
  },
];

const AMOUNT_GOALS: HelpEntry[] = [
  {
    q: 'What’s an Amount goal?',
    a: 'It adds up what your amount habits log, like minutes. Only habits counting in the goal’s unit feed it.',
  },
  {
    q: 'What’s a Run goal?',
    a: 'It counts the longest run of days on which every linked habit that was due got done. A day off doesn’t end a run when nothing was due.',
  },
  {
    q: 'What’s a Mixed goal?',
    a: 'Habits and projects together. A project counts its tasks done; a habit counts its due days done up to the end date. Weights say how much each matters.',
  },
];

const GOAL_EDITOR: HelpEntry[] = [
  { q: 'Total or Consistency?', a: TOTAL_OR_CONSISTENCY.a },
  {
    q: 'Can I change it later?',
    a: 'Yes. Use “Edit goal” on the goal’s page.',
  },
  {
    q: 'What is a habit’s weekly target?',
    a: 'It’s the How often you set on the habit: 4 times a week means 4 ticks in one week. A Consistency goal counts a week when any one linked habit reaches it. Change it in the habit, not the goal.',
  },
  ...AMOUNT_GOALS,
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

const RESULTS: HelpEntry[] = [
  {
    q: 'What’s a goal-consistent week?',
    a: 'It counts how many of your goal-linked habits hit their weekly target that week.',
  },
  {
    q: 'What does “2 short” mean?',
    a: 'That habit was 2 check-ins under its weekly target. Missed days can still be logged if they’re in the last 7 days.',
  },
  {
    q: 'When does a week end?',
    a: 'At midnight on its last day, the day before your week starts. The review is ready on that last day.',
  },
];

const TASKS: HelpEntry[] = [
  {
    q: 'What goes in the Inbox?',
    a: 'Anything you capture with +, until you give it a project or a goal. A date alone keeps it there.',
  },
  {
    q: 'What’s the difference between Today and Upcoming?',
    a: 'Today holds what is due today and anything from earlier still open. Upcoming shows the days ahead.',
  },
];
const TASKS_XP: HelpEntry = {
  q: 'Do tasks earn XP?',
  a: 'Yes: 5 for a task, 10 for a high-priority one, once per task.',
};

const TASK: HelpEntry[] = [
  {
    q: 'Why can’t I pick a goal here?',
    a: 'A task in a project uses its project’s goal. Change it on the project.',
  },
  {
    q: 'Does finishing a task move my goal?',
    a: 'Not yet. A goal counts its habits; tasks show progress on their project.',
  },
];

const PROJECT: HelpEntry[] = [
  {
    q: 'What happens when every task is done?',
    a: 'Nothing by itself: mark the project done when you’re ready.',
  },
  {
    q: 'If I delete a project, what happens to its tasks?',
    a: 'They go with it, and come back if you restore it from Recently deleted within 30 days.',
  },
];

const JOURNAL: HelpEntry[] = [
  {
    q: 'Who can read my journal?',
    a: 'Only you. Each entry is encrypted on this device with your passphrase before it syncs, tags included; the server keeps text it can’t read.',
  },
  {
    q: 'What if I forget my passphrase?',
    a: 'Nobody can open the journal without it, including us. “Forgot your passphrase?” lets you start again, which deletes every entry.',
  },
  {
    q: 'Why does it lock?',
    a: 'When GritHouse closes, or after 15 minutes in the background, so a phone left open doesn’t show it. Unlocking takes about a second.',
  },
  {
    q: 'What does “Edited on two devices” mean?',
    a: 'The entry changed on two devices before they synced. The later one is current and the other is kept; review them when you like.',
  },
];
const JOURNAL_XP: HelpEntry = {
  q: 'Does writing earn XP?',
  a: '5 XP once a day, the first time you write that day.',
};

const GAME_HELP: HelpEntry = {
  q: 'What do Off, Subtle and Full do?',
  a: 'Off: no XP or levels. Subtle: a level line and XP in the toast. Full: also a level card, the week’s quest and XP on each row. Your goals and results are the same in all three.',
};

const EXPORT_HELP: HelpEntry = {
  q: 'What does Export give me?',
  a: 'Everything you’ve logged, as JSON or CSV.',
};

const DELETED_HELP: HelpEntry = {
  q: 'What’s Recently deleted?',
  a: 'Things you delete stay there for 30 days, so you can restore them.',
};

const REMINDERS: HelpEntry[] = [
  {
    q: 'What does a reminder say?',
    a: 'The habit’s name and its “when” cue, on the days it’s due, once, and only if it isn’t done yet. It never says you missed something.',
  },
  {
    q: 'Why does iPhone need the Home Screen?',
    a: 'Safari only delivers reminders to a site added to the Home Screen. Add GritHouse there, open it from the icon, and turn a reminder on.',
  },
  {
    q: 'I said no to notifications. Can I change my mind?',
    a: 'Yes, in the browser’s settings for this site; How shows where. Your switches still work on your other devices meanwhile.',
  },
  {
    q: 'Which devices get them?',
    a: 'Every device where you allowed notifications and “Reminders on this device” is on.',
  },
];

const AREA_PAGE: HelpEntry[] = [
  {
    q: 'How is the score worked out?',
    a: 'Each habit in the area against its weekly target, averaged. 100 means every target in the area was hit this week. It starts again each week.',
  },
  {
    q: 'Why does an area show “–”?',
    a: 'None of its habits is due this week, so there is nothing to score.',
  },
  {
    q: 'How do I put a habit in an area?',
    a: 'Pick the area in the habit’s editor. Areas themselves are in Settings › Areas.',
  },
];

const AREAS: HelpEntry[] = [
  {
    q: 'What is an area?',
    a: 'A group of habits, like Health or Craft, with its own score each week and a ring on Today.',
  },
  {
    q: 'What happens to a deleted area’s habits?',
    a: 'They stay, with no area. Restore the area from Recently deleted within 30 days and they’re back in it.',
  },
];

const MORE: HelpEntry[] = [
  {
    q: 'What’s in More?',
    a: 'Your progress pages, lists, and settings. Pages for parts you’ve turned off aren’t listed.',
  },
];

const ACHIEVEMENTS: HelpEntry[] = [
  {
    q: 'What are achievements?',
    a: 'Milestones from your own history, like your first 7-day run. They give no XP.',
  },
  {
    q: 'Can I lose one?',
    a: 'No. Once earned it stays, even if you undo a tick or delete the habit.',
  },
  {
    q: 'Why does 100 days show 61?',
    a: 'It counts the days your closest habit was done, in total.',
  },
];

const SECTIONS: HelpEntry[] = [
  {
    q: 'How do I reorder Today?',
    a: 'Edit Today’s sections, at the end of Today: drag a handle, or use the arrows.',
  },
  { q: 'Why can’t I hide Habits?', a: 'It’s what Today is for.' },
  { q: 'Does hiding delete anything?', a: 'No.' },
];

const QUESTS: HelpEntry[] = [
  {
    q: 'What is a quest?',
    a: 'A small goal for this week, picked from your own habits, with bonus XP.',
  },
  {
    q: 'Do I have to do them?',
    a: 'No. Skipping one costs nothing.',
  },
  {
    q: 'What if I don’t finish?',
    a: 'Nothing happens. A late tick, up to 6 days back, still counts.',
  },
  {
    q: 'When do new ones come?',
    a: 'At the start of each week.',
  },
];

const APPEARANCE: HelpEntry[] = [
  {
    q: 'Can I change the colours?',
    a: 'Pick a theme and one of four accents in Appearance and names. Your other devices follow.',
  },
  {
    q: 'What does Compact do?',
    a: 'Tightens the spacing; buttons keep their size.',
  },
  {
    q: 'What does turning a module off do?',
    a: 'Hides it everywhere. Nothing is deleted, and turning it back on brings everything back.',
  },
];

const NAMES: HelpEntry[] = [
  {
    q: 'Can I rename Today?',
    a: 'Yes, in Appearance and names › Tab names. Help keeps the usual names.',
  },
  {
    q: 'What if I clear a name?',
    a: 'The default comes back.',
  },
];

const MOOD_WORDS_HELP: HelpEntry[] = [
  {
    q: 'Can I change the mood words?',
    a: 'Yes, in Appearance and names › Mood words. The scale stays 1 to 5.',
  },
];

const TRENDS: HelpEntry[] = [
  {
    q: 'What do the bars mean?',
    a: 'Each bar is a week (a month in Year): how many weekly targets you hit, how many ticks, your average mood.',
  },
  {
    q: 'Why is this week’s bar outlined?',
    a: 'The week isn’t over yet.',
  },
];

const JOURNAL_TAGS: HelpEntry[] = [
  {
    q: 'How do I rename a tag?',
    a: 'Appearance and names › Journal tags. Every entry with it is updated on this device and synced, still encrypted.',
  },
];

const WEEK_START: HelpEntry[] = [
  {
    q: 'Can my week start on Sunday?',
    a: 'Yes: Appearance and names › Week starts on. It applies from that day on; the week in progress ends early and past weeks stay as they were.',
  },
];

const LISTS: HelpEntry[] = [
  {
    q: 'What are Reading and Ideas?',
    a: 'Two simple lists: books to read and ideas to keep. Turn them on in Appearance and names › Modules; turning them off hides the lists and keeps them.',
  },
  {
    q: 'Can I reorder?',
    a: 'Yes, with Reorder in each section. Finished moves an item out of the way and keeps the date.',
  },
];

export const HELP_NOTE = 'Works offline. The text changes with the screen you opened it from.';

export function helpEntries(screen: HelpScreen, game = true): HelpEntry[] {
  switch (screen) {
    case 'signin':
      return [...SIGN_IN, OPEN_SOURCE];
    case 'check-email':
      return SIGN_IN;
    case 'settings':
      return [STORED, GAME_HELP, DELETED_HELP, EXPORT_HELP, ...OTHER, OPEN_SOURCE];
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
    case 'goals':
    case 'goals-empty':
      return GOALS;
    case 'goal-detail':
      return GOAL_DETAIL;
    case 'goal-editor':
      return GOAL_EDITOR;
    case 'results':
      return RESULTS;
    case 'tasks':
      return game ? [...TASKS, TASKS_XP] : TASKS;
    case 'task':
      return TASK;
    case 'project':
      return PROJECT;
    case 'reminders':
      return REMINDERS;
    case 'area':
      return AREA_PAGE;
    case 'areas':
      return AREAS;
    case 'more':
      return MORE;
    case 'achievements':
      return ACHIEVEMENTS;
    case 'quests':
      return QUESTS;
    case 'week-start':
      return [...WEEK_START, ...OTHER];
    case 'journal-tags':
      return [...JOURNAL_TAGS, ...OTHER];
    case 'trends':
      return TRENDS;
    case 'appearance':
      return APPEARANCE;
    case 'sections':
      return SECTIONS;
    case 'lists':
      return LISTS;
    case 'journal':
      return game ? [JOURNAL[0]!, JOURNAL[1]!, JOURNAL[2]!, JOURNAL_XP, JOURNAL[3]!] : JOURNAL;
    case 'names':
      return NAMES;
    case 'mood-words':
      return [...MOOD_WORDS_HELP, ...OTHER];
    default:
      return OTHER;
  }
}
