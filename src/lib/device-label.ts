/**
 * Phone, as opposed to a tablet or computer. Strings that say "this phone" say "this
 * device" for everything else. Uses the browser's own flag where it has one.
 */
export function isPhone(
  nav: { userAgent: string; userAgentData?: { mobile?: boolean } } = navigator,
): boolean {
  if (typeof nav.userAgentData?.mobile === 'boolean') return nav.userAgentData.mobile;
  return !/iPad/.test(nav.userAgent) && /iPhone|iPod|Android.*Mobile|Mobi/i.test(nav.userAgent);
}

/** "Phone · Chrome" style label for the sync sheet. */
export function deviceLabel(ua: string, phone: boolean): string {
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Firefox\//.test(ua)
      ? 'Firefox'
      : /Chrome\/|CriOS\//.test(ua)
        ? 'Chrome'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'Browser';
  return `${phone ? 'Phone' : 'Laptop'} · ${browser}`;
}
