/** "Phone · Chrome" style label for the sync sheet. */
export function deviceLabel(ua: string): string {
  const kind = /Mobi|Android|iPhone|iPad/i.test(ua) ? 'Phone' : 'Laptop';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Firefox\//.test(ua)
      ? 'Firefox'
      : /Chrome\/|CriOS\//.test(ua)
        ? 'Chrome'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'Browser';
  return `${kind} · ${browser}`;
}
