import type { NotificationFor } from './sweep';

/**
 * Nothing is sent until the notification is designed: its title, body for a habit without a cue,
 * icon and tap target are requests #139 and #140 in docs/design-requests.md. When they are Done,
 * build the payload here and the sweep starts claiming and sending; until then it only counts
 * what is due.
 */
export const notificationFor: NotificationFor = () => null;
