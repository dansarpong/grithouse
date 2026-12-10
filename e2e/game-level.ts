import { expect, type Page } from '@playwright/test';

export type Level = 'Off' | 'Subtle' | 'Full';

export const gameGroup = (page: Page) => page.getByRole('group', { name: 'Game', exact: true });

export async function setGame(page: Page, level: Level): Promise<void> {
  await gameGroup(page).getByRole('button', { name: level, exact: true }).click();
}

export async function expectGame(page: Page, level: Level): Promise<void> {
  await expect(gameGroup(page).getByRole('button', { name: level, exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
}
