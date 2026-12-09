export type Extras = { lines: string[]; xp: number };

export const tapExtras = (): Promise<Extras> =>
  import('./progress').then(
    (m) => m.afterTap(),
    () => ({ lines: [], xp: 0 }),
  );

export const settleLater = (): void => void import('./progress').then((m) => m.settle());
