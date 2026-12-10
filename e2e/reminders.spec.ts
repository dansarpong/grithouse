import { expect, test, type Page } from '@playwright/test';
import {
  expectNoAxeViolations,
  expectNoHorizontalOverflow,
  addRows,
  FIXED_NOW,
  openLow,
  patchRows,
  readTable,
  seedSession,
  splitWords,
} from './helpers';

// Reminders (M9, requests #134 to #144). The browser's push service is a fake: Notification and
// PushManager are replaced before the page loads, so nothing is ever sent to a real endpoint.

test.use({ timezoneId: 'Africa/Accra' });

type Perm = 'default' | 'granted' | 'denied';

/** A fake Notification permission and push service. `answer` is what the prompt returns. */
async function fakePush(
  page: Page,
  { permission = 'default', answer = 'granted' }: { permission?: Perm; answer?: Perm } = {},
) {
  await page.addInitScript(
    ({ permission, answer }) => {
      const w = window as unknown as Record<string, unknown>;
      const state = { permission: localStorage.getItem('fake.perm') ?? permission };
      class FakeNotification {
        static get permission() {
          return state.permission;
        }
        static async requestPermission() {
          state.permission = answer;
          localStorage.setItem('fake.perm', answer);
          return answer;
        }
      }
      Object.defineProperty(window, 'Notification', {
        value: FakeNotification,
        configurable: true,
      });
      w.__setPermission = (p: string) => {
        state.permission = p;
        localStorage.setItem('fake.perm', p);
      };
      const make = () => ({
        endpoint: 'https://push.fake.test/device-1',
        toJSON: () => ({
          endpoint: 'https://push.fake.test/device-1',
          keys: { p256dh: 'BFAKEKEY', auth: 'FAKEAUTH' },
        }),
        unsubscribe: async () => {
          localStorage.removeItem('fake.sub');
          return true;
        },
      });
      const proto = (window as unknown as { PushManager?: { prototype: Record<string, unknown> } })
        .PushManager?.prototype;
      if (proto) {
        proto.getSubscription = async () => (localStorage.getItem('fake.sub') ? make() : null);
        proto.subscribe = async () => {
          if (state.permission !== 'granted') throw new DOMException('denied', 'NotAllowedError');
          localStorage.setItem('fake.sub', '1');
          return make();
        };
      }
    },
    { permission, answer },
  );
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await seedSession(page);
});

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const toast = (page: Page) => page.getByRole('status').filter({ hasText: /\S/ });
const largeText = (page: Page) => page.addStyleTag({ content: 'html { font-size: 200%; }' });

async function addHabit(page: Page, name: string, cue = '') {
  await page.goto('/habits/new');
  await page.getByLabel('Name').fill(name);
  if (cue) await page.getByLabel('When will you do it?').fill(cue);
  await page.getByRole('button', { name: 'Save habit' }).click();
  await expect(h1(page, 'Today')).toBeVisible();
}

async function openReminders(page: Page) {
  await page.goto('/');
  await expect(h1(page, 'Today')).toBeVisible();
  await openLow(page, 'Reminders');
  await expect(h1(page, 'Reminders')).toBeVisible();
}

const habitRow = (page: Page, name: string) => page.locator('.rem-row').filter({ hasText: name });
const deviceSwitch = (page: Page) => page.getByRole('switch', { name: 'Reminders on this device' });

test.describe('the screen', () => {
  test('lives under More, lists the habits with their days and cues, and says nothing about misses @laptop', async ({
    page,
  }) => {
    await fakePush(page);
    await addHabit(page, 'Workout', 'After work, 6 pm');
    await addHabit(page, 'Stretch');
    await openReminders(page);
    await expect(page).toHaveURL(/\/reminders$/);
    await expect(page).toHaveTitle('Reminders · GritHouse');
    await expect(habitRow(page, 'Workout')).toContainText('Daily · After work, 6 pm');
    await expect(habitRow(page, 'Stretch')).toContainText('Daily');
    await expect(
      habitRow(page, 'Stretch').getByRole('button', { name: 'Set time for Stretch' }),
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Set a reminder time for Stretch' }),
    ).toBeVisible();
    await expect(page.getByText('Sunday review')).toBeVisible();
    await expect(page.getByText('Sundays · “Your week is ready to review.”')).toBeVisible();
    await expect(
      page.locator('.rem-time[aria-label="Reminder time for Sunday review"]'),
    ).toHaveValue('19:00');
    await expect(
      page.getByText(
        'Reminders never say you missed something. Each habit gets one a day, only when it’s due and not yet done.',
      ),
    ).toBeVisible();
    await expect(deviceSwitch(page)).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByText('Your switches still work on your other devices.')).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expectNoAxeViolations(page);
    expect(await splitWords(page)).toEqual([]);
  });

  test('More says how many are on, and Back returns to More on a phone', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'phone only');
    await fakePush(page);
    await addHabit(page, 'Workout');
    await page.goto('/more');
    await expect(page.getByRole('link', { name: /^Reminders/ })).toContainText('Off');
    await page.getByRole('link', { name: /^Reminders/ }).click();
    await habitRow(page, 'Workout').getByRole('switch').click();
    await page.getByRole('link', { name: 'Back' }).click();
    await expect(h1(page, 'More')).toBeVisible();
    await expect(page.getByRole('link', { name: /^Reminders/ })).toContainText('1 on');
  });

  test('the laptop has no Back and one column up to 640px @laptop', async ({ page, isMobile }) => {
    test.skip(isMobile, 'laptop only');
    await fakePush(page);
    await addHabit(page, 'Workout');
    await openReminders(page);
    await expect(page.getByRole('link', { name: 'More', exact: true })).toHaveCount(0);
    const w = (await page.locator('.rem-box').first().boundingBox())!.width;
    expect(w).toBeLessThanOrEqual(641);
    await expect(
      page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Reminders' }),
    ).toHaveAttribute('aria-current', 'page');
  });

  test('help explains reminders', async ({ page }) => {
    await fakePush(page);
    await openReminders(page);
    await page.getByRole('button', { name: 'Help' }).filter({ visible: true }).first().click();
    const sheet = page.getByRole('dialog', { name: 'Help · Reminders' });
    await expect(sheet).toContainText('What does a reminder say?');
    await expect(sheet).toContainText('Why does iPhone need the Home Screen?');
    await expect(sheet).toContainText('I said no to notifications. Can I change my mind?');
    await expect(sheet).toContainText('Which devices get them?');
  });

  test('with no habits it says so and offers Add a habit', async ({ page }) => {
    await fakePush(page);
    await openReminders(page);
    await expect(
      page.getByText('No habits yet. Each habit you add can remind you on its due days.'),
    ).toBeVisible();
    await page.getByRole('button', { name: '+ Add a habit' }).click();
    await expect(h1(page, 'New habit')).toBeVisible();
  });
});

test.describe('turning reminders on', () => {
  test('a habit switch asks the browser, sets 09:00, focuses the time and registers this device', async ({
    page,
  }) => {
    await fakePush(page, { answer: 'granted' });
    await addHabit(page, 'Workout');
    await openReminders(page);
    await habitRow(page, 'Workout').getByRole('switch').click();
    const time = page.getByLabel('Reminder time for Workout');
    await expect(time).toHaveValue('09:00');
    await expect(time).toBeFocused();
    await expect(deviceSwitch(page)).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByText('Reminders for every switch below come here too.')).toBeVisible();
    await expect.poll(async () => (await readTable(page, 'push_subscription')).length).toBe(1);
    const [sub] = await readTable<Record<string, unknown>>(page, 'push_subscription');
    expect(sub).toMatchObject({
      endpoint: 'https://push.fake.test/device-1',
      p256dh: 'BFAKEKEY',
      auth: 'FAKEAUTH',
      timezone: 'Africa/Accra',
      last_seen_on: '2026-12-06',
      deleted_at: null,
    });
    const [habit] = await readTable<Record<string, unknown>>(page, 'habit');
    expect(habit).toMatchObject({ reminder_enabled: true, reminder_time: '09:00' });
    await expect(page.locator('.banner')).toHaveCount(0);
  });

  test('Set time turns the switch on with 09:00, and a changed time is saved at once', async ({
    page,
  }) => {
    await fakePush(page, { permission: 'granted' });
    await addHabit(page, 'Workout');
    await openReminders(page);
    await page.getByRole('button', { name: 'Set a reminder time for Workout' }).click();
    const time = page.getByLabel('Reminder time for Workout');
    await expect(time).toHaveValue('09:00');
    await expect(habitRow(page, 'Workout').getByRole('switch')).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await time.fill('07:15');
    await expect
      .poll(
        async () => (await readTable<{ reminder_time: string }>(page, 'habit'))[0]!.reminder_time,
      )
      .toBe('07:15');
    await habitRow(page, 'Workout').getByRole('switch').click();
    await expect
      .poll(
        async () =>
          (await readTable<{ reminder_enabled: boolean }>(page, 'habit'))[0]!.reminder_enabled,
      )
      .toBe(false);
    expect((await readTable<{ reminder_time: string }>(page, 'habit'))[0]!.reminder_time).toBe(
      '07:15',
    );
  });

  test('a failed write puts the switch back and says it wasn’t saved', async ({ page }) => {
    await fakePush(page, { permission: 'granted' });
    await addHabit(page, 'Workout');
    await openReminders(page);
    await page.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...a: Parameters<typeof put>) {
        if (this.name === 'habit') throw new DOMException('full', 'QuotaExceededError');
        return put.apply(this, a);
      };
    });
    await habitRow(page, 'Workout').getByRole('switch').click();
    await expect(
      page.getByRole('alert').filter({ hasText: 'Workout’s reminder wasn’t saved' }),
    ).toContainText('This device is out of storage. Free up some space, then try again.');
    await expect(habitRow(page, 'Workout').getByRole('switch')).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  test('the Sunday review switch and time are saved on the account’s settings', async ({
    page,
  }) => {
    await fakePush(page, { permission: 'granted' });
    await openReminders(page);
    const row = page.locator('.rem-row').filter({ hasText: 'Sunday review' });
    await row.getByRole('switch').click();
    await page.getByLabel('Reminder time for Sunday review').fill('08:30');
    await expect
      .poll(async () => (await readTable<Record<string, unknown>>(page, 'user_settings'))[0])
      .toMatchObject({ sunday_nudge: true, sunday_nudge_time: '08:30' });
  });

  test('the device switch off removes this device and leaves every habit switch', async ({
    page,
  }) => {
    await fakePush(page, { answer: 'granted' });
    await addHabit(page, 'Workout');
    await openReminders(page);
    await habitRow(page, 'Workout').getByRole('switch').click();
    await expect.poll(async () => (await readTable(page, 'push_subscription')).length).toBe(1);
    await deviceSwitch(page).click();
    await expect(deviceSwitch(page)).toHaveAttribute('aria-checked', 'false');
    await expect
      .poll(
        async () =>
          (await readTable<{ deleted_at: string | null }>(page, 'push_subscription'))[0]!
            .deleted_at,
      )
      .not.toBeNull();
    await expect(habitRow(page, 'Workout').getByRole('switch')).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(page.getByText('Your switches still work on your other devices.')).toBeVisible();
    // Off stays off: a habit switch turned on later doesn't bring this device back.
    await page.reload();
    await expect(deviceSwitch(page)).toHaveAttribute('aria-checked', 'false');
    expect(
      (await readTable<{ deleted_at: string | null }>(page, 'push_subscription')).filter(
        (s) => !s.deleted_at,
      ),
    ).toHaveLength(0);
  });

  test('turning the device switch on again subscribes under a new row', async ({ page }) => {
    await fakePush(page, { answer: 'granted' });
    await openReminders(page);
    await deviceSwitch(page).click();
    await expect.poll(async () => (await readTable(page, 'push_subscription')).length).toBe(1);
    await deviceSwitch(page).click();
    await expect
      .poll(
        async () =>
          (await readTable<{ deleted_at: string | null }>(page, 'push_subscription'))[0]!
            .deleted_at,
      )
      .not.toBeNull();
    await deviceSwitch(page).click();
    await expect
      .poll(
        async () =>
          (await readTable<{ deleted_at: string | null }>(page, 'push_subscription')).filter(
            (s) => !s.deleted_at,
          ).length,
      )
      .toBe(1);
  });
});

test.describe('this device’s notes', () => {
  test('not answered: one note with Allow, which asks again', async ({ page }) => {
    await fakePush(page, { permission: 'default', answer: 'default' });
    await addHabit(page, 'Workout');
    await openReminders(page);
    await habitRow(page, 'Workout').getByRole('switch').click();
    const note = page
      .getByRole('status')
      .filter({ hasText: 'This device can’t show reminders until you allow notifications.' });
    await expect(note).toBeVisible();
    await expect(page.locator('.banner')).toHaveCount(1);
    await expectNoAxeViolations(page);
    await page.evaluate(() => {
      (Notification as unknown as { requestPermission: () => Promise<string> }).requestPermission =
        async () => {
          (window as unknown as { __setPermission: (p: string) => void }).__setPermission(
            'granted',
          );
          return 'granted';
        };
    });
    await note.getByRole('button', { name: 'Allow' }).click();
    await expect(note).toHaveCount(0);
    await expect.poll(async () => (await readTable(page, 'push_subscription')).length).toBe(1);
  });

  test('blocked: How opens the steps for this browser, and the note goes when the block is lifted', async ({
    page,
  }) => {
    await fakePush(page, { permission: 'denied' });
    await addHabit(page, 'Workout');
    await openReminders(page);
    await habitRow(page, 'Workout').getByRole('switch').click();
    const note = page
      .getByRole('status')
      .filter({ hasText: 'Notifications are blocked for GritHouse in this browser.' });
    await expect(note).toBeVisible();
    await note.getByRole('button', { name: 'How' }).click();
    const sheet = page.getByRole('dialog', { name: 'Allow notifications' });
    await expect(sheet).toContainText(
      'Tap the icon left of the address, then Permissions or Site settings › Notifications › Allow.',
    );
    await expect(sheet).not.toContainText('Firefox');
    await expect(sheet).toContainText('Come back here: reminders start by themselves.');
    await expectNoAxeViolations(page);
    await sheet.getByRole('button', { name: 'Close' }).click();
    await page.evaluate(() => {
      (window as unknown as { __setPermission: (p: string) => void }).__setPermission('granted');
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(note).toHaveCount(0);
    await expect.poll(async () => (await readTable(page, 'push_subscription')).length).toBe(1);
  });

  test('couldn’t set up: Try again subscribes once the push service answers', async ({ page }) => {
    await fakePush(page, { permission: 'granted' });
    await page.addInitScript(() => {
      const proto = (window as unknown as { PushManager: { prototype: Record<string, unknown> } })
        .PushManager.prototype;
      const ok = proto.subscribe as () => Promise<unknown>;
      let n = 0;
      proto.subscribe = async () => {
        if (n++ === 0) throw new Error('push service unreachable');
        return ok();
      };
    });
    await addHabit(page, 'Workout');
    await openReminders(page);
    await habitRow(page, 'Workout').getByRole('switch').click();
    const note = page
      .getByRole('alert')
      .filter({ hasText: 'Reminders couldn’t be set up on this device.' });
    await expect(note).toBeVisible();
    await note.getByRole('button', { name: 'Try again' }).click();
    await expect(note).toHaveCount(0);
    await expect.poll(async () => (await readTable(page, 'push_subscription')).length).toBe(1);
  });

  test('offline: says setup waits for a connection, then runs when back online', async ({
    page,
    context,
  }) => {
    await fakePush(page, { permission: 'granted' });
    await openReminders(page);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await context.setOffline(true);
    await deviceSwitch(page).click();
    await expect(page.getByText('Reminders start on this device once it’s online.')).toBeVisible();
    await context.setOffline(false);
    await expect(page.getByText('Reminders start on this device once it’s online.')).toHaveCount(0);
    await expect.poll(async () => (await readTable(page, 'push_subscription')).length).toBe(1);
  });

  test('a browser without push says so, hides the device switch and keeps the habit switches', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      delete (window as unknown as { PushManager?: unknown }).PushManager;
    });
    await addHabit(page, 'Workout');
    await openReminders(page);
    await expect(
      page.getByText(
        'This browser can’t show reminders. Your switches still work on your other devices.',
      ),
    ).toBeVisible();
    await expect(deviceSwitch(page)).toHaveCount(0);
    await habitRow(page, 'Workout').getByRole('switch').click();
    await expect(habitRow(page, 'Workout').getByRole('switch')).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(page.locator('.banner')).toHaveCount(1);
  });
});

test.describe('iPhone', () => {
  const SAFARI =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1';
  const OLD = SAFARI.replace('17_2', '16_3');
  const asIphone = (page: Page, ua: string) =>
    page.addInitScript((ua) => {
      Object.defineProperty(navigator, 'userAgent', { get: () => ua });
      delete (window as unknown as { PushManager?: unknown }).PushManager;
    }, ua);

  test('outside the Home Screen app: the banner, the How steps, and usable switches', async ({
    page,
  }) => {
    await asIphone(page, SAFARI);
    await addHabit(page, 'Workout');
    await openReminders(page);
    const banner = page.getByRole('status').filter({
      hasText: 'On iPhone, reminders only work after you add GritHouse to your Home Screen.',
    });
    await expect(banner).toBeVisible();
    await expect(page.locator('.banner')).toHaveCount(1);
    await expect(banner.getByRole('button', { name: 'Dismiss' })).toHaveCount(0);
    await banner.getByRole('button', { name: 'How' }).click();
    const sheet = page.getByRole('dialog', { name: 'Add GritHouse to your Home Screen' });
    await expect(sheet.getByRole('listitem')).toHaveText([
      'Tap Share in Safari’s toolbar (the square with an arrow).',
      'Scroll and tap Add to Home Screen, then Add.',
      'Open GritHouse from its new icon, and turn on a reminder there.',
    ]);
    await expect(sheet).toContainText('You stay signed in. Everything you’ve logged is there.');
    await expectNoAxeViolations(page);
    await sheet.getByRole('button', { name: 'Close' }).click();
    await habitRow(page, 'Workout').getByRole('switch').click();
    await expect(habitRow(page, 'Workout').getByRole('switch')).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  test('too old an iOS says so with no action', async ({ page }) => {
    await asIphone(page, OLD);
    await openReminders(page);
    const note = page
      .getByRole('status')
      .filter({ hasText: 'This iPhone needs iOS 16.4 or later for reminders.' });
    await expect(note).toBeVisible();
    await expect(note.getByRole('button')).toHaveCount(0);
  });

  test('the habit editor shows the banner under its switch instead of the device line', async ({
    page,
  }) => {
    await asIphone(page, SAFARI);
    await page.goto('/habits/new');
    await page.getByRole('switch', { name: 'Remind me' }).click();
    await expect(
      page.getByText('On iPhone, reminders only work after you add GritHouse to your Home Screen.'),
    ).toBeVisible();
    await expect(
      page.getByText('This device can’t show reminders. Fix it in Reminders.'),
    ).toHaveCount(0);
  });
});

test.describe('in the habit editor', () => {
  test('Remind me and Time are saved with the habit, 09:00 until changed @laptop', async ({
    page,
  }) => {
    await fakePush(page, { permission: 'granted' });
    await page.goto('/habits/new');
    await page.getByLabel('Name').fill('Workout');
    const sw = page.getByRole('switch', { name: 'Remind me' });
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByText('On its due days, at a time you pick.')).toBeVisible();
    await expect(page.getByLabel('Time', { exact: true })).toHaveCount(0);
    await sw.click();
    await expect(page.getByLabel('Time', { exact: true })).toHaveValue('09:00');
    await page.getByLabel('Time', { exact: true }).fill('18:00');
    await expectNoAxeViolations(page);
    await page.getByRole('button', { name: 'Save habit' }).click();
    await expect(h1(page, 'Today')).toBeVisible();
    const [habit] = await readTable<Record<string, unknown>>(page, 'habit');
    expect(habit).toMatchObject({ reminder_enabled: true, reminder_time: '18:00' });
    await page.goto(`/habits/${habit!.id}`);
    await expect(page.getByRole('switch', { name: 'Remind me' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(page.getByLabel('Time', { exact: true })).toHaveValue('18:00');
  });

  test('a device that can’t show reminders gets one line with a link to Reminders', async ({
    page,
  }) => {
    await fakePush(page, { permission: 'denied' });
    await page.goto('/habits/new');
    await page.getByRole('switch', { name: 'Remind me' }).click();
    const line = page.getByText('This device can’t show reminders. Fix it in Reminders.');
    await expect(line).toBeVisible();
    await line.getByRole('link', { name: 'Reminders' }).click();
    await expect(h1(page, 'Reminders')).toBeVisible();
  });
});

test.describe('devices that get reminders', () => {
  async function addOtherDevice(page: Page) {
    const [mine] = await readTable<Record<string, unknown>>(page, 'push_subscription');
    await page.evaluate(
      ({ name, row }) =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open(name);
          open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction('push_subscription', 'readwrite');
            tx.objectStore('push_subscription').put(row);
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onerror = () => reject(tx.error);
          };
        }),
      {
        name: 'grithouse-0190aaaa-0000-7000-8000-0000000000aa',
        row: {
          ...mine,
          id: '0190bbbb-0000-7000-8000-0000000000bb',
          endpoint: 'https://push.fake.test/mac',
          label: 'Laptop · Chrome',
          last_seen_on: '2026-12-04',
          device_id: '0190bbbb-0000-7000-8000-0000000000cc',
        },
      },
    );
  }

  test('lists this device first, hides when alone, removes another with Undo @laptop', async ({
    page,
  }) => {
    await fakePush(page, { answer: 'granted' });
    await openReminders(page);
    await deviceSwitch(page).click();
    await expect.poll(async () => (await readTable(page, 'push_subscription')).length).toBe(1);
    await expect(page.getByText('Devices that get reminders')).toHaveCount(0);
    await addOtherDevice(page);
    await page.reload();
    await expect(page.getByText('Devices that get reminders')).toBeVisible();
    const rows = page.locator('.dev-row');
    await expect(rows.nth(0)).toContainText('This device');
    await expect(rows.nth(1)).toContainText('Laptop · Chrome');
    await expect(rows.nth(1)).toContainText('Last seen 2 days ago');
    await expectNoAxeViolations(page);
    await rows
      .nth(1)
      .getByRole('button', { name: /Remove/ })
      .click();
    await expect(toast(page)).toContainText('Laptop · Chrome won’t get reminders');
    await expect(page.getByText('Devices that get reminders')).toHaveCount(0);
    await toast(page).getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByText('Devices that get reminders')).toBeVisible();
  });

  test('a device removed from another one’s list turns itself off on its next open', async ({
    page,
  }) => {
    await fakePush(page, { answer: 'granted' });
    await openReminders(page);
    await deviceSwitch(page).click();
    await expect.poll(async () => (await readTable(page, 'push_subscription')).length).toBe(1);
    await patchRows(page, 'push_subscription', {
      deleted_at: '2026-12-06T10:00:00.000Z',
      device_id: '0190bbbb-0000-7000-8000-0000000000cc',
    });
    await page.reload();
    await expect(deviceSwitch(page)).toHaveAttribute('aria-checked', 'false');
  });

  test('a subscription the server dropped is made again quietly on the next open', async ({
    page,
  }) => {
    await fakePush(page, { answer: 'granted' });
    await openReminders(page);
    await deviceSwitch(page).click();
    await expect.poll(async () => (await readTable(page, 'push_subscription')).length).toBe(1);
    await patchRows(page, 'push_subscription', {
      deleted_at: '2026-12-06T10:00:00.000Z',
      device_id: '00000000-0000-0000-0000-000000000000',
    });
    await page.reload();
    await expect(deviceSwitch(page)).toHaveAttribute('aria-checked', 'true');
    await expect
      .poll(
        async () =>
          (await readTable<{ deleted_at: string | null }>(page, 'push_subscription')).filter(
            (s) => !s.deleted_at,
          ).length,
      )
      .toBe(1);
    await expect(page.locator('.banner')).toHaveCount(0);
  });
});

test.describe('ten devices already get reminders', () => {
  const others = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      id: `0190dddd-0000-7000-8000-00000000000${i}`,
      user_id: '0190aaaa-0000-7000-8000-0000000000aa',
      endpoint: `https://push.fake.test/other-${i}`,
      p256dh: 'BFAKEKEY',
      auth: 'FAKEAUTH',
      label: `Device ${i}`,
      timezone: 'UTC',
      last_seen_on: '2026-12-05',
      created_hlc: '018f00000000-0000-e2e',
      updated_hlc: '018f00000000-0000-e2e',
      field_hlc: {},
      device_id: '0190bbbb-0000-7000-8000-0000000000cc',
      deleted_at: null,
    }));
  const refuse = (page: Page) =>
    page.evaluate(async () => {
      const dbs = await indexedDB.databases();
      const name = dbs.find((d) => d.name?.startsWith('grithouse-'))!.name!;
      await new Promise<void>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(['push_subscription', 'quarantine'], 'readonly');
          const all = tx.objectStore('push_subscription').getAll();
          tx.oncomplete = () => {
            const mine = all.result.find((r: { endpoint: string }) =>
              r.endpoint.endsWith('device-1'),
            );
            const w = db.transaction('quarantine', 'readwrite');
            w.objectStore('quarantine').add({
              table: 'push_subscription',
              record_id: mine.id,
              code: '23514',
              message: 'too many push subscriptions',
              at: new Date().toISOString(),
            });
            w.oncomplete = () => {
              db.close();
              resolve();
            };
            w.onerror = () => reject(w.error);
          };
        };
        open.onerror = () => reject(open.error);
      });
    });

  test('a refused device says so, is not listed, and joins by itself once there is room', async ({
    page,
  }) => {
    await fakePush(page, { answer: 'granted' });
    await openReminders(page);
    await deviceSwitch(page).click();
    await expect.poll(async () => (await readTable(page, 'push_subscription')).length).toBe(1);
    await expect.poll(async () => (await readTable(page, 'outbox')).length).toBe(0);
    await addRows(page, 'push_subscription', others(10));
    await refuse(page);
    await page.reload();
    const note = page.locator('.banner').filter({
      hasText:
        '10 devices already get reminders. Remove one under Devices that get reminders to add this one.',
    });
    await expect(note).toBeVisible();
    await expect(deviceSwitch(page)).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByText('Device 0')).toBeVisible();
    await patchRows(
      page,
      'push_subscription',
      { deleted_at: '2026-12-06T10:00:00.000Z' },
      { id: others(1)[0]!.id },
    );
    await page.reload();
    await expect(note).toHaveCount(0);
    await expect.poll(async () => (await readTable(page, 'quarantine')).length).toBe(0);
  });
});

test.describe('a tapped reminder', () => {
  test('opens Today on the habit’s tick box', async ({ page }) => {
    await fakePush(page);
    await addHabit(page, 'Workout');
    const [habit] = await readTable<{ id: string }>(page, 'habit');
    await page.goto(`/?habit=${habit!.id}`);
    await expect(page.getByRole('button', { name: /^Workout, not done/ })).toBeFocused();
    await expect(page).toHaveURL(/\/$/);
  });

  test('brings an open tab to it when the service worker says so', async ({ page }) => {
    await fakePush(page);
    await addHabit(page, 'Workout');
    const [habit] = await readTable<{ id: string }>(page, 'habit');
    await page.goto('/goals');
    await expect(h1(page, 'Goals')).toBeVisible();
    await page.evaluate((id) => {
      navigator.serviceWorker.dispatchEvent(
        new MessageEvent('message', { data: { type: 'gh-open', url: `/?habit=${id}` } }),
      );
    }, habit!.id);
    await expect(h1(page, 'Today')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Workout, not done/ })).toBeFocused();
  });

  test('a Sunday reminder opens Results', async ({ page }) => {
    await fakePush(page);
    await addHabit(page, 'Workout');
    await page.evaluate(() => {
      navigator.serviceWorker.dispatchEvent(
        new MessageEvent('message', { data: { type: 'gh-open', url: '/results' } }),
      );
    });
    await expect(page).toHaveURL(/\/results$/);
  });
});

// CI's Linux fallback font is wider than the Mac's: a wide face keeps the layout honest on both.
const wideFont = (page: Page) =>
  page.addStyleTag({ content: '*{font-family:Verdana,"DejaVu Sans",sans-serif !important}' });

test.describe('at 320px with 200% text', () => {
  test.use({ viewport: { width: 320, height: 700 } });
  test('rows drop the time and switch under the text, and no word is split', async ({ page }) => {
    await fakePush(page, { answer: 'granted' });
    await addHabit(page, 'Walk the dog round the long way past the park', 'After the 7 am alarm');
    await openReminders(page);
    await habitRow(page, 'Walk the dog').getByRole('switch').click();
    await page.setViewportSize({ width: 320, height: 1600 });
    await largeText(page);
    await wideFont(page);
    await page.waitForTimeout(300);
    const row = habitRow(page, 'Walk the dog');
    const text = (await row.locator('.rem-text').boundingBox())!;
    const ctl = (await row.locator('.rem-ctl').boundingBox())!;
    expect(ctl.y).toBeGreaterThanOrEqual(text.y + text.height - 1);
    for (const target of [row.locator('.rem-time')]) {
      expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await expectNoHorizontalOverflow(page);
    expect(await splitWords(page)).toEqual([]);
    await expectNoAxeViolations(page);
  });

  test('the notes keep their action under the text', async ({ page }) => {
    await fakePush(page, { permission: 'denied' });
    await addHabit(page, 'Workout');
    await openReminders(page);
    await habitRow(page, 'Workout').getByRole('switch').click();
    await largeText(page);
    await wideFont(page);
    await page.waitForTimeout(300);
    await expectNoHorizontalOverflow(page);
    expect(await splitWords(page)).toEqual([]);
    await expectNoAxeViolations(page);
  });
});
