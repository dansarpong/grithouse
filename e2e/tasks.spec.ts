import { expect, test, type Page } from '@playwright/test';
import {
  expectNoAxeViolations,
  expectNoHorizontalOverflow,
  FIXED_NOW,
  patchRows,
  readTable,
  seedSession,
  splitWords,
} from './helpers';

test.use({ timezoneId: 'Africa/Accra' });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await seedSession(page);
});

interface TaskRow {
  id: string;
  title: string;
  notes: string | null;
  due_on: string | null;
  priority: string;
  project_id: string | null;
  goal_id: string | null;
  in_inbox: boolean;
  status: string;
  completed_on: string | null;
  deleted_at: string | null;
}

const tasksOf = (page: Page) => readTable<TaskRow>(page, 'task');
const toast = (page: Page) => page.getByRole('status').filter({ hasText: /\S/ });
const capture = (page: Page) =>
  page.getByRole('button', { name: 'Capture to inbox' }).filter({ visible: true });
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Capture' });
const textBox = (page: Page) => dialog(page).getByLabel('Task');
const nav = (page: Page) =>
  page.getByRole('navigation', { name: 'Main' }).filter({ visible: true });
const circle = (page: Page, title: string) =>
  page.getByRole('button', { name: new RegExp(`^${title}(,|$)`) }).filter({ visible: true });
const tab = (page: Page, name: RegExp | string) =>
  page.getByRole('group', { name: 'Tasks' }).getByRole('button', { name });

async function addHabit(page: Page, name = 'Stretch') {
  await page.goto('/habits/new');
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Save habit' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

async function add(page: Page, text: string, chips: string[] = []) {
  await capture(page).click();
  await textBox(page).fill(text);
  for (const chip of chips) await dialog(page).getByRole('button', { name: chip }).click();
  await textBox(page).press('Enter');
  await expect(dialog(page)).toBeHidden();
}

async function addProject(page: Page, name: string, goal?: string) {
  await page.goto('/projects/new');
  await page.getByLabel('Name').fill(name);
  if (goal) {
    await page.getByRole('button', { name: /^Goal/ }).click();
    await page.getByRole('radio', { name: goal }).click();
  }
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
}

async function addGoal(page: Page, name: string) {
  await page.goto('/goals/new');
  await page.getByLabel('Goal', { exact: true }).fill(name);
  await page.getByLabel('Target').fill('10');
  await page.getByRole('button', { name: 'Create goal' }).click();
  await expect(page.getByRole('heading', { name }).first()).toBeVisible();
}

test('the nav has Tasks third and the five tabs fit', async ({ page }) => {
  await page.goto('/');
  await expect(nav(page).getByRole('link')).toHaveText([
    'Today',
    'Goals',
    'Tasks',
    'Journal',
    'More',
  ]);
  await nav(page).getByRole('link', { name: 'Tasks' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Tasks' })).toBeVisible();
  await expect(nav(page).getByRole('link', { name: 'Tasks' })).toHaveAttribute(
    'aria-current',
    'page',
  );
});

test('capture is two taps: + then Add; it lands in the Inbox with a toast and Undo', async ({
  page,
}) => {
  await addHabit(page);
  await capture(page).click();
  await expect(textBox(page)).toBeFocused();
  await expect(textBox(page)).toHaveAttribute('placeholder', 'What needs doing?');
  const addBtn = dialog(page).getByRole('button', { name: 'Add to Inbox' });
  await expect(addBtn).toHaveAttribute('aria-disabled', 'true');
  await addBtn.click({ force: true });
  await expect(dialog(page)).toBeVisible();
  expect(await tasksOf(page)).toHaveLength(0);
  await textBox(page).fill('  Book a physio session ');
  await dialog(page).getByRole('button', { name: 'Today' }).click();
  await addBtn.click();
  await expect(dialog(page)).toBeHidden();
  await expect(capture(page)).toBeFocused();
  await expect(toast(page)).toContainText('Added to Inbox');
  await expect(toast(page)).toContainText('Book a physio session');
  const [task] = await tasksOf(page);
  expect(task).toMatchObject({
    title: 'Book a physio session',
    due_on: '2026-12-06',
    priority: 'normal',
    in_inbox: true,
    status: 'open',
  });
  await expect(page.getByText('Inbox', { exact: true })).toBeVisible();
  await expect(page.locator('.task-list .section-head .num')).toHaveText('1');
  await toast(page).getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.task-list')).toBeHidden();
  expect((await tasksOf(page))[0]!.deleted_at).not.toBeNull();
});

test('Today and Tomorrow are one due day; a pressed chip clears; Enter adds; line breaks become spaces', async ({
  page,
}) => {
  await addHabit(page);
  await capture(page).click();
  const today = dialog(page).getByRole('button', { name: 'Today' });
  const tomorrow = dialog(page).getByRole('button', { name: 'Tomorrow' });
  await today.click();
  await tomorrow.click();
  await expect(today).toHaveAttribute('aria-pressed', 'false');
  await expect(tomorrow).toHaveAttribute('aria-pressed', 'true');
  await tomorrow.click();
  await expect(tomorrow).toHaveAttribute('aria-pressed', 'false');
  await tomorrow.click();
  await textBox(page).fill('Renew\npassport');
  await expect(textBox(page)).toHaveValue('Renew passport');
  await textBox(page).press('Shift+Enter');
  await expect(textBox(page)).toHaveValue('Renew passport');
  await textBox(page).press('Enter');
  await expect(dialog(page)).toBeHidden();
  await expect.poll(async () => (await tasksOf(page)).length).toBe(1);
  expect((await tasksOf(page))[0]!.due_on).toBe('2026-12-07');
  await expect(page.locator('.task-list')).toBeHidden();
});

test('a counter shows from 450 characters and the box stops at 500', async ({ page }) => {
  await addHabit(page);
  await capture(page).click();
  await textBox(page).fill('x'.repeat(449));
  await expect(dialog(page).locator('.capture-count')).toHaveCount(0);
  await textBox(page).fill('x'.repeat(482));
  await expect(dialog(page).locator('.capture-count')).toHaveText('482 / 500');
  await textBox(page).fill('x'.repeat(520));
  await expect(textBox(page)).toHaveValue('x'.repeat(500));
});

test('Escape closes capture and returns focus to the +', async ({ page }) => {
  await addHabit(page);
  await capture(page).click();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(capture(page)).toBeFocused();
});

test('ticking a task saves it, pays 5 XP (10 for High) once, and shows the designed toast', async ({
  page,
}) => {
  await addHabit(page);
  await add(page, 'Write the tests', ['Today', 'High priority']);
  await add(page, 'Book a physio session', ['Today']);
  await expect(page.locator('.task-high')).toHaveCount(1);
  await circle(page, 'Write the tests').click();
  await expect(circle(page, 'Write the tests')).toHaveAttribute('aria-pressed', 'true');
  await expect(toast(page)).toContainText('Write the tests done');
  await expect(toast(page)).toContainText('+10 XP');
  await circle(page, 'Book a physio session').click();
  await expect(toast(page)).toContainText('+5 XP');
  await expect
    .poll(async () => (await readTable<{ ref_id: string }>(page, 'activity_event')).length)
    .toBe(2);
  const events = await readTable<{ kind: string; ref_id: string }>(page, 'activity_event');
  expect(events.filter((e) => e.ref_id.endsWith(':h'))).toHaveLength(1);
  // Untick (no toast) and tick again: no second event and no chip.
  await circle(page, 'Book a physio session').click();
  await expect(circle(page, 'Book a physio session')).toHaveAttribute('aria-pressed', 'false');
  await circle(page, 'Book a physio session').click();
  await expect(toast(page)).toContainText('Book a physio session done');
  await expect(toast(page)).not.toContainText('XP');
  expect(await readTable(page, 'activity_event')).toHaveLength(2);
  await page.reload();
  await expect(circle(page, 'Write the tests')).toHaveAttribute('aria-pressed', 'true');
});

test('Tasks due: earlier days first, at most 5, then a link to the Today tab', async ({ page }) => {
  await addHabit(page);
  for (let n = 1; n <= 6; n++) await add(page, `Task ${n}`, ['Today']);
  await expect(page.locator('.task-list .task-row')).toHaveCount(5);
  await expect(page.locator('.task-list .section-head .num')).toHaveText('6');
  await page.getByRole('button', { name: 'All 6 in Tasks › Today' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Tasks' })).toBeVisible();
  await expect(tab(page, /^Today · 6/)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.task-row')).toHaveCount(6);
});

test('the Tasks tabs: Inbox, Today, Upcoming, Projects and their empty lines', async ({ page }) => {
  await addHabit(page);
  await page.goto('/tasks');
  await expect(page.getByText('Inbox is clear.')).toBeVisible();
  await tab(page, /^Today/).click();
  await expect(page.getByText('Nothing due today.')).toBeVisible();
  await tab(page, 'Upcoming').click();
  await expect(page.getByText('Nothing coming up.')).toBeVisible();
  await tab(page, 'Projects').click();
  await expect(page.getByText('No projects yet.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'New project' })).toBeVisible();

  await page.goto('/');
  await add(page, 'Inbox only');
  await add(page, 'Due tomorrow', ['Tomorrow']);
  await add(page, 'Due today', ['Today']);
  await page.goto('/tasks');
  await expect(tab(page, /^Inbox · 3/)).toBeVisible();
  await expect(page.getByText('Captured today · Due tomorrow')).toBeVisible();
  await tab(page, /^Today · 1/).click();
  await expect(circle(page, 'Due today')).toBeVisible();
  await tab(page, 'Upcoming').click();
  await expect(page.getByText('Tomorrow', { exact: true })).toBeVisible();
  await expect(circle(page, 'Due tomorrow')).toBeVisible();
});

test('a project page names its tab after the project', async ({ page }) => {
  await addHabit(page);
  await addProject(page, 'Sync engine');
  await expect(page).toHaveTitle('Sync engine · GritHouse');
});

test('the editor: fields, Save, the Inbox rule, done circle, delete with Undo', async ({
  page,
}) => {
  await addHabit(page);
  await addProject(page, 'Sync engine');
  await add(page, 'Write the sync tests', ['Today']);
  await page.goto('/tasks');
  await page.getByRole('link', { name: 'Write the sync tests' }).click();
  await expect(page).toHaveURL(/\/tasks\/[^/]+$/);
  await expect(page.getByLabel('Title')).toHaveValue('Write the sync tests');
  // An empty title is a field error with focus.
  await page.getByLabel('Title').fill('');
  await page.getByRole('button', { name: 'Save task' }).click();
  await expect(page.getByText('Give the task a title.')).toBeVisible();
  await expect(page.getByLabel('Title')).toBeFocused();
  await page.getByLabel('Title').fill('Write the sync conflict tests');
  await page.getByRole('switch', { name: 'High priority' }).click();
  await page.getByRole('button', { name: 'Pick a day' }).click();
  await expect(page.getByLabel('Due date')).toBeFocused();
  await page.getByLabel('Due date').fill('2026-12-10');
  await page.getByRole('button', { name: /^Project/ }).click();
  await page.getByRole('radio', { name: 'Sync engine' }).click();
  await expect(page.getByText('From its project')).toBeVisible();
  await page.getByLabel('Notes').fill('Two devices, one offline.');
  await page.getByRole('button', { name: 'Save task' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Tasks' })).toBeVisible();
  const [t] = await tasksOf(page);
  expect(t).toMatchObject({
    title: 'Write the sync conflict tests',
    priority: 'high',
    due_on: '2026-12-10',
    in_inbox: false,
    notes: 'Two devices, one offline.',
  });
  expect(t!.project_id).not.toBeNull();

  await tab(page, 'Upcoming').click();
  await page.getByRole('link', { name: 'Write the sync conflict tests' }).first().click();
  await page.getByRole('button', { name: 'Delete task' }).click();
  await expect(toast(page)).toContainText('Write the sync conflict tests deleted');
  await expect(toast(page)).toContainText('Find it in Recently deleted');
  await toast(page).getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => (await tasksOf(page))[0]!.deleted_at).toBeNull();
});

test('leaving the editor with changed notes asks first; other changes leave silently', async ({
  page,
}) => {
  await addHabit(page);
  await add(page, 'A task');
  await page.goto('/tasks');
  await page.getByRole('link', { name: 'A task' }).click();
  await page.getByRole('switch', { name: 'High priority' }).click();
  await page.getByRole('link', { name: 'Back' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Tasks' })).toBeVisible();
  await page.getByRole('link', { name: 'A task' }).click();
  await page.getByLabel('Notes').fill('hello');
  await page.getByRole('link', { name: 'Back' }).click();
  const ask = page.getByRole('dialog', { name: 'Leave without saving?' });
  await expect(ask).toContainText('Your changes to this task’s notes will be lost.');
  await ask.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page.getByLabel('Notes')).toHaveValue('hello');
  await page.getByRole('link', { name: 'Back' }).click();
  await page
    .getByRole('dialog', { name: 'Leave without saving?' })
    .getByRole('button', { name: 'Leave' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Tasks' })).toBeVisible();
});

test('a project: progress from its tasks, Add task opens capture with it chosen, done banner', async ({
  page,
}) => {
  await addHabit(page);
  await addGoal(page, 'Ship it');
  await addProject(page, 'Sync engine', 'Ship it');
  await expect(page.getByText('0', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('tasks yet')).toBeVisible();
  await page.getByRole('button', { name: 'Add task' }).click();
  await expect(
    dialog(page).getByRole('button', { name: 'Sync engine', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await textBox(page).fill('Write the sync tests');
  await dialog(page).getByRole('button', { name: 'Add to Sync engine' }).click();
  await expect(toast(page)).toContainText('Added to Sync engine');
  await expect(page.getByText('/ 1 tasks done')).toBeVisible();
  const [t] = await tasksOf(page);
  expect(t!.in_inbox).toBe(false);
  expect(t!.goal_id).not.toBeNull();
  await circle(page, 'Write the sync tests').click();
  await expect(toast(page)).toContainText('Sync engine · 1 of 1 done');
  await expect(page.getByText('Every task here is done.')).toBeVisible();
  await page.getByRole('button', { name: 'Mark project done' }).click();
  await expect(page.getByText('Every task here is done.')).toBeHidden();
  await page.goto('/tasks');
  await tab(page, 'Projects').click();
  await expect(page.getByRole('button', { name: /^Done and archived · 1/ })).toBeVisible();
});

test('deleting a project asks, hides its tasks, and Recently deleted restores both', async ({
  page,
}) => {
  await addHabit(page);
  await addProject(page, 'Sync engine');
  await page.getByRole('button', { name: 'Add task' }).click();
  await textBox(page).fill('Write the sync tests');
  await dialog(page).getByRole('button', { name: 'Add to Sync engine' }).click();
  await expect(toast(page)).toContainText('Added to Sync engine');
  await page.getByRole('link', { name: 'Edit project' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Delete project' }).click();
  const ask = page.getByRole('dialog', { name: 'Delete Sync engine?' });
  await expect(ask).toContainText(
    'Its 1 task goes with it. You can restore the project and its task from Recently deleted for 30 days.',
  );
  await ask.getByRole('button', { name: 'Delete project' }).click();
  await expect(toast(page)).toContainText('Sync engine deleted');
  await expect(page.getByText('No projects yet.')).toBeVisible();
  await page.goto('/settings/deleted');
  await expect(
    page.getByText(/Project · 1 task · \d+ days? left|Project · 1 task · 30 days left/),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Restore' }).click();
  await expect(toast(page)).toContainText('Sync engine restored');
  await page.goto('/tasks');
  await tab(page, 'Projects').click();
  await expect(page.getByText('0 of 1 done')).toBeVisible();
});

const reread = (page: Page) =>
  page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

test('a task or project that is not here says so and offers Tasks', async ({ page }) => {
  await addHabit(page);
  await page.goto('/tasks/0190aaaa-0000-7000-8000-00000000dead');
  await expect(page.getByRole('heading', { name: 'This task isn’t here.' })).toBeVisible();
  await expect(
    page.getByText('It may have been deleted for good, or it belongs to another account.'),
  ).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('link', { name: 'Go to Tasks' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Tasks' })).toBeVisible();
  await page.goto('/projects/0190aaaa-0000-7000-8000-00000000dead');
  await expect(page.getByRole('heading', { name: 'This project isn’t here.' })).toBeVisible();
  await page.goto('/projects/0190aaaa-0000-7000-8000-00000000dead/edit');
  await expect(page.getByRole('heading', { name: 'This project isn’t here.' })).toBeVisible();
});

test('a task deleted from the editor right after capture is in Recently deleted; an undone capture is not', async ({
  page,
}) => {
  await addHabit(page);
  await add(page, 'Undone');
  await toast(page).getByRole('button', { name: 'Undo' }).click();
  await add(page, 'Kept');
  await page.goto('/tasks');
  await page.getByRole('link', { name: 'Kept' }).click();
  await page.getByRole('button', { name: 'Delete task' }).click();
  await expect(toast(page)).toContainText('Kept deleted');
  await page.goto('/settings/deleted');
  await expect(page.getByText('Kept', { exact: true })).toBeVisible();
  await expect(page.getByText('Undone', { exact: true })).toHaveCount(0);
});

test('a deleted task says so and Open Recently deleted focuses its row', async ({ page }) => {
  await addHabit(page);
  await add(page, 'Book a physio session');
  const [t] = await tasksOf(page);
  await patchRows(page, 'task', { deleted_at: '2026-12-06T10:30:00.000Z' });
  await page.reload();
  await page.goto(`/tasks/${t!.id}`);
  await expect(page.getByRole('heading', { name: 'This task was deleted.' })).toBeVisible();
  await expect(
    page.getByText(/^“Book a physio session” is in Recently deleted for \d+ more days?\./),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Open Recently deleted' }).click();
  await expect(page.getByRole('button', { name: 'Restore' })).toBeFocused();
  await page.getByRole('button', { name: 'Restore' }).click();
  await expect(toast(page)).toContainText('Book a physio session restored');
  await expect(toast(page)).toContainText('Back in the Inbox');
});

test('a task deleted on another device keeps its editor open and Save brings it back', async ({
  page,
}) => {
  await addHabit(page);
  await add(page, 'Book a physio session');
  await page.goto('/tasks');
  await page.getByRole('link', { name: 'Book a physio session' }).click();
  // The editor must have seen the task before another device deletes it, or this is a link to a deleted task.
  await expect(page.getByLabel('Title')).toHaveValue('Book a physio session');
  await patchRows(page, 'task', { deleted_at: '2026-12-06T10:30:00.000Z' });
  // The page re-reads when it is shown again; ask again until the stored tombstone has been read.
  await expect(async () => {
    await reread(page);
    await expect(
      page.getByText('This task was deleted on another device. Saving brings it back.'),
    ).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await expect(page.getByLabel('Title')).toHaveValue('Book a physio session');
  await page.getByRole('button', { name: 'Save task' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Tasks' })).toBeVisible();
  expect((await tasksOf(page))[0]!.deleted_at).toBeNull();
});

test('the delete sentence has a form for no tasks, one task and many, and a restore says what came back', async ({
  page,
}) => {
  await addHabit(page);
  await addProject(page, 'Garden');
  await page.getByRole('link', { name: 'Edit project' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Delete project' }).click();
  await expect(page.getByRole('dialog', { name: 'Delete Garden?' })).toContainText(
    'It has no tasks. You can restore it from Recently deleted for 30 days.',
  );
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.goto('/projects/new');
  await page.getByLabel('Name').fill('Sync engine');
  await page.getByRole('button', { name: 'Create project' }).click();
  await page.getByRole('button', { name: 'Add task' }).click();
  await textBox(page).fill('One');
  await dialog(page).getByRole('button', { name: 'Add to Sync engine' }).click();
  await expect(toast(page)).toContainText('Added to Sync engine');
  await page.getByRole('link', { name: 'Edit project' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Delete project' }).click();
  await expect(page.getByRole('dialog', { name: 'Delete Sync engine?' })).toContainText(
    'Its 1 task goes with it. You can restore the project and its task from Recently deleted for 30 days.',
  );
  await page.getByRole('dialog').getByRole('button', { name: 'Delete project' }).click();
  await expect(toast(page)).toContainText('Sync engine deleted');
  await page.goto('/settings/deleted');
  await page.getByRole('button', { name: 'Restore' }).first().click();
  await expect(toast(page)).toContainText('Sync engine restored');
  await expect(toast(page)).toContainText('Back in Projects with its 1 task');
});

test('a project that fails to save shows the banner above Save and keeps the form', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const w = window as unknown as { failPut?: string };
      if (this.name === 'project' && w.failPut) throw new DOMException('no', w.failPut);
      return put.apply(this, args);
    };
  });
  const fail = (name: string | null) =>
    page.evaluate((n) => ((window as unknown as { failPut?: string | null }).failPut = n), name);
  await addHabit(page);
  await page.goto('/projects/new');
  await page.getByLabel('Name').fill('Sync engine');
  await fail('QuotaExceededError');
  await page.getByRole('button', { name: 'Create project' }).click();
  const banner = page.getByRole('alert');
  await expect(banner).toHaveText(
    'This project wasn’t saved: this device is out of storage. Free up some space, then tap Create project again.',
  );
  await expect(page.getByLabel('Name')).toHaveValue('Sync engine');
  await expectNoAxeViolations(page);
  await fail('InvalidStateError');
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(banner).toHaveText(
    'This project couldn’t be saved on this device. Tap Create project to try again.',
  );
  await fail(null);
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sync engine' })).toBeVisible();
});

test('Today with no habits still lists the tasks due', async ({ page }) => {
  await page.goto('/');
  await add(page, 'Write the tests', ['Today']);
  await expect(page.getByRole('link', { name: 'Add a habit' })).toBeVisible();
  await expect(page.locator('.task-list .section-head .num')).toHaveText('1');
  await expect(circle(page, 'Write the tests')).toBeVisible();
  await expectNoAxeViolations(page);
});

test('@laptop a task opens in the right panel over a project page and over Today', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await addHabit(page);
  await add(page, 'Water the beds', ['Today']);
  await page.getByRole('link', { name: 'Water the beds' }).click();
  const panel = page.getByRole('complementary', { name: 'Task' });
  await expect(panel).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(page.getByRole('link', { name: 'Water the beds' })).toBeFocused();
  await addProject(page, 'Garden');
  await page.getByRole('button', { name: 'Add task' }).first().click();
  await textBox(page).fill('Dig the bed');
  await dialog(page).getByRole('button', { name: 'Add to Garden' }).click();
  await expect(toast(page)).toContainText('Added to Garden');
  await page.getByRole('link', { name: 'Dig the bed' }).click();
  await expect(panel).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Garden' })).toBeVisible();
  await expect(panel.getByLabel('Title')).toHaveValue('Dig the bed');
  await expectNoAxeViolations(page);
  await panel.getByRole('button', { name: 'Close' }).click();
  await expect(panel).toBeHidden();
  await expect(page.getByRole('link', { name: 'Dig the bed' })).toBeFocused();
});

test('Help for Tasks answers the Inbox and XP questions', async ({ page }) => {
  await page.goto('/tasks');
  await page.getByRole('button', { name: 'Help' }).filter({ visible: true }).click();
  await expect(page.getByText('What goes in the Inbox?')).toBeVisible();
  await expect(page.getByText('Do tasks earn XP?')).toBeVisible();
});

test('axe: Today with tasks, capture, Tasks, the editor and a project', async ({ page }) => {
  await addHabit(page);
  await add(page, 'Write the tests', ['Today', 'High priority']);
  await expectNoAxeViolations(page);
  await capture(page).click();
  await expectNoAxeViolations(page);
  await page.keyboard.press('Escape');
  await page.goto('/tasks');
  await expectNoAxeViolations(page);
  await page.getByRole('link', { name: 'Write the tests' }).click();
  await expectNoAxeViolations(page);
  await addProject(page, 'Sync engine');
  await expectNoAxeViolations(page);
});

test('@laptop the + is a dropdown under it, Tasks due sits in the aside, the task opens in a right panel', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await addHabit(page);
  await capture(page).click();
  const box = (await dialog(page).boundingBox())!;
  const plus = (await capture(page).boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(480);
  expect(box.y).toBeGreaterThanOrEqual(plus.y + plus.height);
  await expectNoAxeViolations(page);
  await textBox(page).fill('Write the tests');
  await dialog(page).getByRole('button', { name: 'Today' }).click();
  await textBox(page).press('Enter');
  await expect(toast(page)).toContainText('Added to Inbox');
  await expect(capture(page)).toBeFocused();
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
  const section = page.locator('.col-aside .task-list');
  await expect(section).toBeVisible();
  await expect(section.locator('.task-sub')).toHaveText('Inbox');
  await expectNoAxeViolations(page);
  await page.goto('/tasks');
  await page.getByRole('link', { name: 'Write the tests' }).click();
  const panel = page.getByRole('complementary', { name: 'Task' });
  await expect(panel).toBeVisible();
  const pbox = (await panel.boundingBox())!;
  expect(pbox.width).toBeLessThanOrEqual(400);
  await expect(panel.getByLabel('Title')).toHaveValue('Write the tests');
  await expectNoAxeViolations(page);
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(page.getByRole('heading', { level: 1, name: 'Tasks' })).toBeVisible();
});

test.describe('at 320px with 200% text', () => {
  test.use({ viewport: { width: 320, height: 700 } });
  test('capture, Tasks, the editor and a project reflow with no clipping or split words', async ({
    page,
  }) => {
    await addHabit(page);
    await add(page, 'Write the sync conflict tests for the engine', ['Today', 'High priority']);
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });
    await expectNoHorizontalOverflow(page, 'Today');
    expect(await splitWords(page)).toEqual([]);
    await capture(page).click();
    await expectNoHorizontalOverflow(page, 'capture');
    expect(await splitWords(page, '.capture')).toEqual([]);
    const box = (await dialog(page).boundingBox())!;
    const addBtn = (await dialog(page)
      .getByRole('button', { name: 'Add to Inbox' })
      .boundingBox())!;
    expect(addBtn.y + addBtn.height).toBeLessThanOrEqual(box.y + box.height + 1);
    const close = (await dialog(page).getByRole('button', { name: 'Close' }).boundingBox())!;
    expect(close.width).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Escape');
    await page.goto('/tasks');
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });
    await expectNoHorizontalOverflow(page, 'Tasks');
    expect(await splitWords(page)).toEqual([]);
    const tabs = await page.getByRole('group', { name: 'Tasks' }).getByRole('button').all();
    const tops = new Set(
      await Promise.all(tabs.map(async (b) => Math.round((await b.boundingBox())!.y))),
    );
    expect(tops.size, 'the four tabs stack').toBe(4);
    await page.getByRole('link', { name: /Write the sync conflict tests/ }).click();
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });
    await expectNoHorizontalOverflow(page, 'editor');
    expect(await splitWords(page)).toEqual([]);
  });
});
