import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations, FIXED_NOW, readTable, seedSession } from './helpers';

// Delete habit, Recently deleted and Restore (P1-DeletedStates). A stand-in server, no Supabase.

test.use({ timezoneId: 'Africa/Accra' });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await seedSession(page);
});

const toast = (page: Page) => page.getByRole('status').filter({ hasText: /\S/ });
const idOf = async (page: Page, name: string) =>
  (await readTable<{ id: string; name: string }>(page, 'habit')).find((h) => h.name === name)!.id;

async function addHabit(page: Page, name: string) {
  await page.getByRole('link', { name: 'Add a habit' }).filter({ visible: true }).click();
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Save habit' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

async function archive(page: Page, name: string) {
  await page.goto(`/habits/${await idOf(page, name)}`);
  await page.getByRole('button', { name: 'Archive habit', exact: true }).click();
  await expect(toast(page)).toContainText(`${name} archived`);
}

test('Delete habit is only on an archived habit, and it is a tombstone with Undo', async ({
  page,
}) => {
  await page.goto('/');
  await addHabit(page, 'Meditate');
  await page.goto(`/habits/${await idOf(page, 'Meditate')}`);
  await expect(page.getByRole('button', { name: 'Delete habit' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Archive habit', exact: true }).click();
  await expect(toast(page)).toContainText('Meditate archived');
  await page.goto('/habits');
  await page.locator('.habit-link').filter({ hasText: 'Archived' }).click();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Delete habit' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Habits' })).toBeVisible();
  await expect(toast(page)).toContainText('Meditate deleted');
  await expect(toast(page)).toContainText('Restore it from Recently deleted within 30 days');
  await expect(page.locator('.habit-link')).toHaveCount(0);

  // A tombstone: the row, its check-ins and schedule are still there.
  const [habit] = await readTable<{ deleted_at: string | null }>(page, 'habit');
  expect(habit!.deleted_at).not.toBeNull();
  expect(await readTable(page, 'habit_schedule')).toHaveLength(1);

  await toast(page).getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.habit-link').filter({ hasText: 'Archived' })).toBeVisible();
  const [back] = await readTable<{ deleted_at: string | null }>(page, 'habit');
  expect(back!.deleted_at).toBeNull();
});

test('Recently deleted lists the habit with its days left and Restore brings it back', async ({
  page,
  isMobile,
}) => {
  await page.goto('/');
  await addHabit(page, 'Meditate');
  await page.getByRole('button', { name: /^Meditate,/ }).click();
  await addHabit(page, 'Run 5k');
  await archive(page, 'Meditate');
  await page.goto(`/habits/${await idOf(page, 'Meditate')}`);
  await page.getByRole('button', { name: 'Delete habit' }).click();
  await expect(toast(page)).toContainText('Meditate deleted');
  await page.goto('/settings');
  const row = page.getByRole('link', { name: /Recently deleted/ });
  await expect(row).toContainText('Kept for 30 days');
  await expect(row).toContainText('1');
  await row.click();

  await expect(page).toHaveTitle('Recently deleted · GritHouse');
  await expect(page.getByRole('heading', { level: 1, name: 'Recently deleted' })).toBeVisible();
  await expect(
    page.getByText(
      'Deleted items stay here for 30 days, on every device, then they’re gone for good.',
    ),
  ).toBeVisible();
  await expect(page.getByText('Habit · deleted Sun 6 Dec · 30 days left')).toBeVisible();
  await expect(
    page.getByText('Restoring brings it back exactly as it was, with its history and links.'),
  ).toBeVisible();
  await expect(
    page
      .getByRole('navigation', { name: 'Main' })
      .filter({ visible: true })
      .getByRole('link', { name: isMobile ? 'More' : 'Settings' }),
  ).toHaveAttribute('aria-current', 'page');
  await expectNoAxeViolations(page);

  await page.getByRole('button', { name: 'Restore' }).click();
  await expect(toast(page)).toContainText('Meditate restored');
  // Archived before it was deleted, so it comes back archived.
  await expect(toast(page)).toContainText('Back in All habits, archived');
  await expect(page.getByText('Nothing deleted.')).toBeVisible();
  await expect(
    page.getByText(
      'Deleted items stay here for 30 days, on every device, then they’re gone for good.',
    ),
  ).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Recently deleted' })).toBeFocused();
  await page.goto('/habits');
  await expect(page.locator('.habit-link').filter({ hasText: 'Meditate' })).toContainText(
    'Archived',
  );
});

test('restoring a habit that was not archived says it is back on Today', async ({ page }) => {
  await page.goto('/');
  await addHabit(page, 'Stretch');
  const id = await idOf(page, 'Stretch');
  // Deleted by another device, say: a tombstone on an active habit arrives by sync.
  await page.evaluate(
    ({ id, user }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open(`grithouse-${user}`);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(['habit', 'meta'], 'readwrite');
          const store = tx.objectStore('habit');
          const get = store.get(id);
          get.onsuccess = () => {
            store.put({ ...get.result, deleted_at: '2026-12-03T09:00:00.000Z' });
            tx.objectStore('meta').put({
              key: 'tombstone_seen',
              value: { [`habit:${id}`]: '2026-12-03T10:00:00.000000Z' },
            });
          };
          tx.oncomplete = () => (db.close(), resolve());
          tx.onerror = () => reject(tx.error);
        };
      }),
    { id, user: '0190aaaa-0000-7000-8000-0000000000aa' },
  );
  await page.goto('/settings/deleted');
  await expect(page.getByText('Habit · deleted Thu 3 Dec · 27 days left')).toBeVisible();
  await page.getByRole('button', { name: 'Restore' }).click();
  await expect(toast(page)).toContainText('Stretch restored');
  await expect(toast(page)).toContainText('Back on Today');
  await page.goto('/');
  await expect(page.getByRole('button', { name: /^Stretch,/ })).toBeVisible();
});

test('"1 day left" and "Last day" near the end of the 30 days', async ({ page }) => {
  await page.goto('/');
  await addHabit(page, 'Old');
  await addHabit(page, 'Older');
  await addHabit(page, 'Recent');
  const stamp = async (name: string, iso: string) => {
    const id = await idOf(page, name);
    await page.evaluate(
      ({ id, iso, user }) =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open(`grithouse-${user}`);
          open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction(['habit', 'meta'], 'readwrite');
            const store = tx.objectStore('habit');
            const meta = tx.objectStore('meta');
            const get = store.get(id);
            get.onsuccess = () => {
              store.put({ ...get.result, deleted_at: iso });
              // The server saw the delete when it arrived: days left count from there.
              const seen = meta.get('tombstone_seen');
              seen.onsuccess = () =>
                meta.put({
                  key: 'tombstone_seen',
                  value: { ...(seen.result?.value ?? {}), [`habit:${id}`]: iso },
                });
            };
            tx.oncomplete = () => (db.close(), resolve());
            tx.onerror = () => reject(tx.error);
          };
        }),
      { id, iso, user: '0190aaaa-0000-7000-8000-0000000000aa' },
    );
  };
  // Days count down to the purge, 30 days after the server saw the delete. Now is 6 Dec 10:00: seen 6 Nov 22:00 purges in 12 hours (last day), seen 7 Nov 22:00 in 36 (1 day left), seen 3 Dec 23:30 in 27 days 13 hours.
  await stamp('Old', '2026-11-06T22:00:00.000Z');
  await stamp('Older', '2026-11-07T22:00:00.000Z');
  await stamp('Recent', '2026-12-03T23:30:00.000Z');
  await page.goto('/settings/deleted');
  await expect(page.getByText('Habit · deleted Fri 6 Nov · Last day')).toBeVisible();
  await expect(page.getByText('Habit · deleted Sat 7 Nov · 1 day left')).toBeVisible();
  await expect(page.getByText('Habit · deleted Thu 3 Dec · 27 days left')).toBeVisible();
});

test('a delete that cannot be saved shows the banner above Delete habit', async ({ page }) => {
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const w = window as unknown as { failPut?: string };
      if (this.name === 'habit' && w.failPut) throw new DOMException('no', w.failPut);
      return put.apply(this, args);
    };
  });
  await page.goto('/');
  await addHabit(page, 'Meditate');
  await archive(page, 'Meditate');
  await page.goto('/habits');
  await page.locator('.habit-link').filter({ hasText: 'Archived' }).click();
  await page.evaluate(() => {
    (window as unknown as { failPut?: string }).failPut = 'QuotaExceededError';
  });
  await page.getByRole('button', { name: 'Delete habit' }).click();
  const alert = page.getByRole('alert');
  await expect(alert).toContainText(
    'This habit wasn’t deleted: this device is out of storage. Free up some space, then try again.',
  );
  await page.evaluate(() => {
    (window as unknown as { failPut?: string }).failPut = 'DataError';
  });
  await page.getByRole('button', { name: 'Delete habit' }).click();
  await expect(alert).toContainText(
    'This habit couldn’t be deleted on this device. Tap Delete habit to try again.',
  );
  await page.evaluate(() => {
    (window as unknown as { failPut?: string }).failPut = '';
  });
  await page.getByRole('button', { name: 'Delete habit' }).click();
  await expect(toast(page)).toContainText('Meditate deleted');
});

test('Undo on the delete toast that cannot be saved says the habit is still deleted', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const w = window as unknown as { failPut?: string };
      if (this.name === 'habit' && w.failPut) throw new DOMException('no', w.failPut);
      return put.apply(this, args);
    };
  });
  await page.goto('/');
  await addHabit(page, 'Meditate');
  await archive(page, 'Meditate');
  await page.goto('/habits');
  await page.locator('.habit-link').filter({ hasText: 'Archived' }).click();
  await page.getByRole('button', { name: 'Delete habit' }).click();
  await expect(toast(page)).toContainText('Meditate deleted');
  await page.evaluate(() => {
    (window as unknown as { failPut?: string }).failPut = 'QuotaExceededError';
  });
  await toast(page).getByRole('button', { name: 'Undo' }).click();
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Meditate is still deleted');
  await expect(alert).toContainText(
    'This device is out of storage. Free up some space, then restore it.',
  );
  await alert.getByRole('link', { name: 'Recently deleted' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Recently deleted' })).toBeVisible();
});

test('a Restore that cannot be saved says the habit is still deleted and Restore stays the retry', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const w = window as unknown as { failPut?: string };
      if (this.name === 'habit' && w.failPut) throw new DOMException('no', w.failPut);
      return put.apply(this, args);
    };
  });
  await page.goto('/');
  await addHabit(page, 'Meditate');
  await archive(page, 'Meditate');
  await page.goto('/habits');
  await page.locator('.habit-link').filter({ hasText: 'Archived' }).click();
  await page.getByRole('button', { name: 'Delete habit' }).click();
  await expect(toast(page)).toContainText('Meditate deleted');
  await page.goto('/settings/deleted');
  await page.evaluate(() => {
    (window as unknown as { failPut?: string }).failPut = 'DataError';
  });
  await page.getByRole('button', { name: 'Restore' }).click();
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Meditate is still deleted');
  await expect(alert).toContainText(
    'That change wasn’t saved on this device. Tap Restore to try again.',
  );
  await expect(alert.getByRole('link')).toHaveCount(0);
  await page.evaluate(() => {
    (window as unknown as { failPut?: string }).failPut = '';
  });
  await page.getByRole('button', { name: 'Restore' }).click();
  await expect(toast(page)).toContainText('Meditate restored');
});

test('Restore on a habit that was purged meanwhile says its 30 days ran out and drops the row', async ({
  page,
}) => {
  await page.goto('/');
  await addHabit(page, 'Meditate');
  await archive(page, 'Meditate');
  const id = await idOf(page, 'Meditate');
  await page.goto(`/habits/${id}`);
  await page.getByRole('button', { name: 'Delete habit' }).click();
  await expect(toast(page)).toContainText('Meditate deleted');
  await page.goto('/settings/deleted');
  await expect(page.getByRole('button', { name: 'Restore' })).toBeVisible();
  // The purge ran in another tab, say.
  await page.evaluate(
    ({ id, user }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open(`grithouse-${user}`);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('habit', 'readwrite');
          tx.objectStore('habit').delete(id);
          tx.oncomplete = () => (db.close(), resolve());
          tx.onerror = () => reject(tx.error);
        };
      }),
    { id, user: '0190aaaa-0000-7000-8000-0000000000aa' },
  );
  await page.getByRole('button', { name: 'Restore' }).click();
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Meditate can’t be restored');
  await expect(alert).toContainText('Its 30 days ran out, so it’s gone for good.');
  await expect(alert.getByRole('link')).toHaveCount(0);
  await expect(page.getByText('Nothing deleted.')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Recently deleted' })).toBeFocused();
});

test('Settings shows None when nothing is deleted', async ({ page }) => {
  await page.goto('/settings');
  const row = page.getByRole('link', { name: /Recently deleted/ });
  await expect(row).toContainText('Kept for 30 days');
  await expect(row).toContainText('None');
  await row.click();
  await expect(page.getByText('Nothing deleted.')).toBeVisible();
  await expectNoAxeViolations(page);
});
