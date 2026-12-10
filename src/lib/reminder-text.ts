/** The one note at the top of Reminders, in the fixed order of P2-ReminderPermission 09. */
export type DeviceNote = 'unsupported' | 'blocked' | 'default' | 'failed' | 'offline' | 'capped';
/** The iPhone and iPad banner (P2-ReminderIPhone): outside the Home Screen app, or iOS too old. */
export type IphoneNote = 'home' | 'old';

export interface Env {
  ios: boolean;
  standalone: boolean;
  /** [major, minor] from the user agent, null when it doesn't say (iPadOS asks for a desktop site). */
  iosVersion: [number, number] | null;
  /** The browser has a service worker, Notification and push, and this build has a VAPID key. */
  push: boolean;
}

export function iphoneNote(env: Env): IphoneNote | null {
  if (!env.ios) return null;
  const v = env.iosVersion;
  if (v && (v[0] < 16 || (v[0] === 16 && v[1] < 4))) return 'old';
  return env.standalone ? null : 'home';
}

const ALLOW_STEPS = {
  ios: 'Open Settings › Notifications › GritHouse and turn on Allow Notifications.',
  firefox: 'Tap the icon left of the address, then clear the block next to Notifications.',
  chrome:
    'Tap the icon left of the address, then Permissions or Site settings › Notifications › Allow.',
  safari: 'Safari › Settings › Websites › Notifications, then set GritHouse to Allow.',
  other:
    'Open this site’s settings in your browser, often from the icon left of the address, and allow notifications.',
};

/** The Allow notifications step for the reader's own browser (P2-ReminderPermission 04, request #154). */
export function allowStep(ua: string, ios: boolean): string {
  if (ios) return ALLOW_STEPS.ios;
  if (/Firefox\//.test(ua)) return ALLOW_STEPS.firefox;
  if (/Edg\/|Chrome\/|Chromium\/|CriOS\/|OPR\//.test(ua)) return ALLOW_STEPS.chrome;
  if (/Version\/[\d.]+.*Safari\//.test(ua)) return ALLOW_STEPS.safari;
  return ALLOW_STEPS.other;
}

/** "Last seen today", "yesterday" or "N days ago" for a device's last-seen day. */
export function lastSeenText(seen: string | null, today: string): string {
  if (!seen) return '';
  const days = Math.round(
    (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${seen}T00:00:00Z`)) / 864e5,
  );
  return days <= 0
    ? 'Last seen today'
    : days === 1
      ? 'Last seen yesterday'
      : `Last seen ${days} days ago`;
}
