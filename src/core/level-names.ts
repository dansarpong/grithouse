/** Default level names (editable in M14). */
export function levelName(level: number): string {
  return level <= 2
    ? 'Starter'
    : level <= 4
      ? 'Regular'
      : level <= 6
        ? 'Steady'
        : level <= 9
          ? 'Consistent'
          : 'Seasoned';
}
