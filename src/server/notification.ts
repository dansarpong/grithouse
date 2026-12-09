import type { NotificationFor } from './sweep';

/** A habit reminder lives this long at the push service: the sweep's 15-minute catch-up window. */
const TTL_SECONDS = 15 * 60;

/**
 * The words and tap target of a reminder (P2-ReminderNotification): a habit's title is its name
 * and its body the cue with a full stop ("Due today." without one); the Sunday nudge has fixed
 * text. The tag is per habit and day, so a later one replaces the earlier. A tap opens Today on the
 * habit, or Results. Nothing here mentions a miss.
 */
export const notificationFor: NotificationFor = (reminder, habit) => {
  if (reminder.kind === 'sunday')
    return {
      ttl: TTL_SECONDS,
      payload: {
        kind: 'sunday',
        title: 'Your week is ready to review.',
        body: 'See how each habit did this week.',
        tag: `sunday:${reminder.localDate}`,
        url: '/results',
      },
    };
  if (!habit) return null;
  const cue = habit.when_cue?.trim().replace(/[.\s]+$/, '');
  return {
    ttl: TTL_SECONDS,
    payload: {
      kind: 'habit',
      title: habit.name,
      body: cue ? `${cue}.` : 'Due today.',
      tag: `habit:${habit.id}:${reminder.localDate}`,
      url: `/?habit=${habit.id}`,
    },
  };
};
